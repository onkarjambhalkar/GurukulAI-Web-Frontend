import { db, type DB } from '../db'
import type { AppNotification, Attempt, AttemptResult, Plan, Question, SubjectId, TestDef, TestStatus, TopicResult } from '../types'
import { SUBJECT_NAME } from '../types'
import { buildTasks, focusFor } from '../seed/core'
import { updateMastery } from '@/lib/mastery'
import { uid } from '@/lib/utils'
import { chaptersOfStudent, findTopic, studentOf, subjectsOfStudent, userName } from './students'
import { weekdayOf } from '../time'

/**
 * The weekly loop from the spec, run entirely in the browser:
 * weekly test → score → mastery update → AI plan "under review" → mentor approves → student sees it.
 */

/* ------------------------------------------------------------------ notifications */

export function notify(d: DB, userId: string | undefined, n: Omit<AppNotification, 'id' | 'userId' | 'at' | 'read'>) {
  if (!userId) return
  d.notifications.unshift({ ...n, id: uid('n'), userId, at: new Date().toISOString(), read: false })
}

/* ------------------------------------------------------------------ grading */

export function isCorrect(q: Question, value: number | null) {
  if (value == null) return false
  if (q.type === 'mcq') return value === q.answer
  const tol = q.tolerance ?? Math.max(0.01, Math.abs(q.answer) * 0.01)
  return Math.abs(value - q.answer) <= tol
}

const DIFF: Record<Question['difficulty'], number> = { easy: 0.8, medium: 1, hard: 1.2 }

/* ------------------------------------------------------------------ tests */

/** Chapters the student has started (any mastery or progress). Weekly tests draw from these. */
export function coveredChapters(d: DB, studentId: string) {
  const started = new Set(d.progress.filter((p) => p.studentId === studentId).map((p) => p.chapterId))
  const chapterOf = new Map<string, string>()
  for (const c of d.chapters) for (const t of c.topics) chapterOf.set(t.id, c.id)
  for (const m of d.mastery) if (m.studentId === studentId) started.add(chapterOf.get(m.topicId) ?? '')
  return started
}

export function pickQuestions(d: DB, studentId: string, opts: { subject?: SubjectId; chapterId?: string; topicId?: string; count: number; seed?: number }) {
  const covered = coveredChapters(d, studentId)
  const exam = studentOf(d, studentId).exam
  let pool = d.questions.filter((q) => q.status === 'active' && q.verification !== 'unverified' && q.verification !== 'failed' && q.exams.includes(exam))
  if (opts.topicId) pool = pool.filter((q) => q.topicId === opts.topicId)
  else if (opts.chapterId) pool = pool.filter((q) => q.chapterId === opts.chapterId)
  else if (opts.subject) {
    const inSubject = pool.filter((q) => q.subject === opts.subject)
    const inCovered = inSubject.filter((q) => covered.has(q.chapterId))
    pool = inCovered.length >= Math.min(10, opts.count) ? inCovered : inSubject
  }
  // stable shuffle
  let s = opts.seed ?? Date.now()
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  return [...pool].sort(() => rand() - 0.5).slice(0, opts.count).map((q) => q.id)
}

export function testStatus(d: DB, t: TestDef): TestStatus {
  const att = d.attempts.filter((a) => a.testId === t.id)
  if (att.some((a) => a.status === 'submitted')) return 'done'
  if (att.some((a) => a.status === 'in_progress')) return 'in_progress'
  if (!t.scheduledFor) return 'available'
  const day = new Date(t.scheduledFor)
  day.setHours(0, 0, 0, 0)
  const end = new Date(day)
  end.setDate(end.getDate() + 1)
  const now = new Date()
  if (now < day) return 'upcoming'
  if (now >= end) return 'missed'
  return 'available'
}

/** Create a chapter test (ST-08 option E) and return its id. */
export function createChapterTest(studentId: string, chapterId: string) {
  return db.update((d) => {
    const c = d.chapters.find((x) => x.id === chapterId)!
    const qids = pickQuestions(d, studentId, { chapterId, count: 10 })
    const t: TestDef = { id: uid('ct'), kind: 'chapter', studentId, subject: c.subject, chapterId, title: `Chapter test: ${c.name}`, durationMin: Math.max(10, qids.length * 2), questionIds: qids, marking: { correct: 4, wrong: -1 }, createdAt: new Date().toISOString() }
    d.tests.push(t)
    return t.id
  })
}

/** Start (or resume) an attempt. Fills a weekly test's paper on the test day, from the topics the student covered. */
export function startAttempt(testId: string, studentId: string): string {
  return db.update((d) => {
    const existing = d.attempts.find((a) => a.testId === testId && a.studentId === studentId && a.status === 'in_progress')
    if (existing) return existing.id
    const t = d.tests.find((x) => x.id === testId)!
    if (!t.questionIds.length) {
      const pattern = d.examPatterns.find((p) => p.exam === studentOf(d, studentId).exam)!
      if (t.kind === 'combined') {
        const per = Math.min(pattern.combined.questionsPerSubject, 10)
        t.questionIds = subjectsOfStudent(d, studentId).flatMap((s) => pickQuestions(d, studentId, { subject: s, count: per }))
      } else {
        t.questionIds = pickQuestions(d, studentId, { subject: t.subject, count: pattern.perSubject.questions })
      }
      t.marking = { correct: pattern.marking.correct, wrong: pattern.marking.wrong }
    }
    const a: Attempt = { id: uid('att'), testId, studentId, status: 'in_progress', startedAt: new Date().toISOString(), answers: {} }
    for (const q of t.questionIds) a.answers[q] = { value: null, marked: false, visited: false, timeSec: 0 }
    d.attempts.push(a)
    return a.id
  })
}

/** Autosave one answer (ST-16). */
export function saveAnswer(attemptId: string, questionId: string, patch: Partial<Attempt['answers'][string]>) {
  db.update((d) => {
    const a = d.attempts.find((x) => x.id === attemptId)
    if (!a || a.status !== 'in_progress') return
    a.answers[questionId] = { ...(a.answers[questionId] ?? { value: null, marked: false, visited: true, timeSec: 0 }), ...patch }
  })
}

/** Score the attempt, update mastery, record the score and draft the next plan for mentor review. */
export function submitAttempt(attemptId: string): AttemptResult {
  return db.update((d) => {
    const a = d.attempts.find((x) => x.id === attemptId)!
    if (a.result) return a.result
    const t = d.tests.find((x) => x.id === a.testId)!
    const student = studentOf(d, a.studentId)
    const qs = t.questionIds.map((id) => d.questions.find((q) => q.id === id)).filter(Boolean) as Question[]
    let correct = 0
    let wrong = 0
    let skipped = 0
    const bySubject = new Map<SubjectId, { score: number; max: number }>()
    const byTopic = new Map<string, TopicResult>()
    const before = new Map<string, number | null>()

    for (const q of qs) {
      const ans = a.answers[q.id]
      const val = ans?.value ?? null
      const ok = isCorrect(q, val)
      const s = bySubject.get(q.subject) ?? { score: 0, max: 0 }
      s.max += t.marking.correct
      if (val == null) skipped++
      else if (ok) {
        correct++
        s.score += t.marking.correct
      } else {
        wrong++
        s.score += t.marking.wrong
      }
      bySubject.set(q.subject, s)

      const rec = d.mastery.find((m) => m.studentId === a.studentId && m.topicId === q.topicId)
      if (!before.has(q.topicId)) before.set(q.topicId, rec?.value ?? null)
      const tr = byTopic.get(q.topicId) ?? { topicId: q.topicId, chapterId: q.chapterId, correct: 0, wrong: 0, skipped: 0, masteryBefore: rec?.value ?? null, masteryAfter: rec?.value ?? null }
      if (val == null) tr.skipped++
      else {
        if (ok) tr.correct++
        else tr.wrong++
        const next = updateMastery(rec?.value ?? null, ok, DIFF[q.difficulty])
        if (rec) {
          rec.value = next
          rec.attempts++
          rec.updatedAt = new Date().toISOString()
        } else d.mastery.push({ studentId: a.studentId, topicId: q.topicId, value: next, attempts: 1, updatedAt: new Date().toISOString() })
        tr.masteryAfter = next
      }
      byTopic.set(q.topicId, tr)
    }

    const max = qs.length * t.marking.correct
    const raw = [...bySubject.values()].reduce((x, s) => x + s.score, 0)
    // Weekly subject tests are reported out of 100, like the real paper.
    const score = Math.max(0, max ? Math.round((raw / max) * 100) : 0)
    const timeSec = Object.values(a.answers).reduce((x, s) => x + s.timeSec, 0)
    const subject = t.subject
    const prevScores = d.weeklyScores.filter((w) => w.studentId === a.studentId && w.subject === (t.kind === 'combined' ? 'combined' : subject) && !w.missed).sort((x, y) => y.date.localeCompare(x.date))

    const result: AttemptResult = {
      score,
      maxScore: 100,
      correct,
      wrong,
      skipped,
      accuracy: correct + wrong ? correct / (correct + wrong) : 0,
      timeSec,
      bySubject: [...bySubject.entries()].map(([s, v]) => ({ subject: s, score: Math.max(0, Math.round((v.score / Math.max(1, v.max)) * 100)), max: 100 })),
      byTopic: [...byTopic.values()],
      previousScore: t.kind === 'chapter' ? undefined : prevScores[0]?.score,
      planUpdate: 'unchanged',
    }

    a.status = 'submitted'
    a.submittedAt = new Date().toISOString()

    if (t.kind === 'weekly' && subject) {
      d.weeklyScores.push({ studentId: a.studentId, subject, date: a.submittedAt, score, max: 100, testId: t.id, attemptId: a.id })
      const active = d.plans.filter((p) => p.studentId === a.studentId && p.subject === subject && ['active', 'reinforcing', 'advanced'].includes(p.status)).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0]
      if (active) {
        const met = score >= active.to
        result.milestone = { subject, from: active.from, to: active.to, met }
        active.resultScore = score
        const plan = draftPlan(d, a.studentId, subject, met ? active.to : active.from, met ? active.to + 10 : active.to, active.id)
        result.planUpdate = 'pending_review'
        result.newPlanId = plan.id
        notify(d, student.mentorId, { type: 'plan_review', title: `New plan to review: ${userName(d, a.studentId)}`, body: `${SUBJECT_NAME[subject]} ${plan.from} → ${plan.to}, after a score of ${score}.`, to: `/admin/plans/${plan.id}` })
      }
    } else if (t.kind === 'combined') {
      d.weeklyScores.push({ studentId: a.studentId, subject: 'combined', date: a.submittedAt, score, max: 100, testId: t.id, attemptId: a.id })
    } else if (t.kind === 'chapter' && t.chapterId) {
      const p = d.progress.find((x) => x.studentId === a.studentId && x.chapterId === t.chapterId)
      if (p) p.chapterTestScore = score
      else d.progress.push({ studentId: a.studentId, chapterId: t.chapterId, textbookRead: 0, notesRead: false, videoWatched: 0, videoPosition: 0, practiceDone: 0, chapterTestScore: score })
    }

    a.result = result
    d.activity.unshift({ id: uid('act'), studentId: a.studentId, type: 'test', at: a.submittedAt, minutes: Math.max(1, Math.round(timeSec / 60)), chapterId: t.chapterId, title: t.title, value: score, detail: `${score} / 100` })
    const change = result.previousScore != null ? score - result.previousScore : null
    const changeText = change == null ? '' : change > 0 ? ` Up ${change} marks from last week.` : change < 0 ? ` Down ${-change} marks from last week.` : ' Same as last week.'
    notify(d, a.studentId, { type: 'result_out', title: `${t.title.replace('Weekly test: ', '')} result: ${score} / 100`, body: `${changeText.trim() || 'See what went well and what to fix next.'}`, to: `/tests/${t.id}/result` })
    if (t.kind !== 'chapter') notify(d, student.parentId, { type: 'result_out', title: `${userName(d, a.studentId).split(' ')[0]}'s ${t.title.replace('Weekly test: ', '')} result: ${score} / 100`, body: changeText.trim() || 'Open to see the summary.', to: '/parent/results' })
    return result
  })
}

/* ------------------------------------------------------------------ plans */

/** The mock "AI planner": focus on the highest-priority weak topics; status Under review. */
export function draftPlan(d: DB, studentId: string, subject: SubjectId, from: number, to: number, previousPlanId?: string, note?: string): Plan {
  const s = studentOf(d, studentId)
  let focus = focusFor(studentId, subject)
  if (note) focus = [...focus.slice(1), ...focus.slice(0, 1)]
  const plan: Plan = {
    id: uid('plan'),
    studentId,
    subject,
    from,
    to,
    status: 'under_review',
    source: 'ai',
    createdAt: new Date().toISOString(),
    weekStart: new Date().toISOString(),
    focus: focus.map(({ topicId, chapterId, subject, reason, expectedGain, mastery, priority }) => ({ topicId, chapterId, subject, reason, expectedGain, mastery, priority })),
    tasks: buildTasks(focus, s.testDay),
    assignedTo: s.mentorId,
    previousPlanId,
    reviewNote: note ? `Revised after mentor note: "${note}"` : undefined,
  }
  d.plans.push(plan)
  return plan
}

export function approvePlan(planId: string, adminId: string, edits?: Partial<Pick<Plan, 'to' | 'focus' | 'tasks'>>) {
  db.update((d) => {
    const p = d.plans.find((x) => x.id === planId)!
    Object.assign(p, edits ?? {})
    const prev = d.plans.find((x) => x.id === p.previousPlanId)
    for (const o of d.plans) {
      if (o.id !== p.id && o.studentId === p.studentId && o.subject === p.subject && ['active', 'reinforcing', 'advanced'].includes(o.status)) {
        o.status = o.resultScore != null && o.resultScore >= o.to ? 'completed' : 'superseded'
      }
    }
    p.status = prev && p.to > prev.to ? 'advanced' : prev && p.to === prev.to ? 'reinforcing' : 'active'
    p.approvedBy = adminId
    p.approvedByName = userName(d, adminId)
    p.approvedAt = new Date().toISOString()
    p.weekStart = new Date().toISOString()
    const first = p.focus[0] ? findTopic(d, p.focus[0].topicId)?.topic.name : undefined
    notify(d, p.studentId, { type: 'plan_ready', title: `Your new plan is ready: ${SUBJECT_NAME[p.subject]} ${p.from} → ${p.to}`, body: `${p.approvedByName} approved it.${first ? ` Start with ${first}.` : ''}`, to: '/plan' })
    notify(d, studentOf(d, p.studentId).parentId, { type: 'plan_ready', title: `${userName(d, p.studentId).split(' ')[0]}'s new plan: ${SUBJECT_NAME[p.subject]} ${p.from} → ${p.to}`, body: `Approved by mentor ${p.approvedByName}.`, to: '/parent/plan' })
  })
}

/** "No, correct it": the plan goes back to the planner, which drafts a revised plan for review. */
export function sendBackPlan(planId: string, adminId: string, note: string) {
  return db.update((d) => {
    const p = d.plans.find((x) => x.id === planId)!
    p.status = 'sent_back'
    p.reviewNote = note
    p.approvedBy = adminId
    p.approvedByName = userName(d, adminId)
    const next = draftPlan(d, p.studentId, p.subject, p.from, p.to, p.previousPlanId, note)
    return next.id
  })
}

export function toggleTask(planId: string, taskId: string) {
  db.update((d) => {
    const t = d.plans.find((p) => p.id === planId)?.tasks.find((x) => x.id === taskId)
    if (t) t.done = !t.done
  })
}

/* ------------------------------------------------------------------ demo helpers */

/** Demo toolbar: make today the student's test day so the weekly test can be taken now. */
export function makeTodayTestDay(studentId: string) {
  db.update((d) => {
    const s = studentOf(d, studentId)
    s.testDay = weekdayOf()
    const today = new Date()
    today.setHours(9, 0, 0, 0)
    const subjects = subjectsOfStudent(d, studentId)
    for (const subject of subjects) {
      const open = d.tests.find((t) => t.studentId === studentId && t.kind === 'weekly' && t.subject === subject && testStatusRaw(d, t) !== 'done' && !!t.scheduledFor && new Date(t.scheduledFor) >= new Date(Date.now() - 86400000 * 6))
      if (open) open.scheduledFor = today.toISOString()
      else d.tests.push({ id: uid('wt'), kind: 'weekly', studentId, subject, title: `Weekly test: ${SUBJECT_NAME[subject]}`, durationMin: 60, questionIds: [], marking: { correct: 4, wrong: -1 }, scheduledFor: today.toISOString(), createdAt: new Date().toISOString() })
    }
    const comb = d.tests.find((t) => t.studentId === studentId && t.kind === 'combined' && testStatusRaw(d, t) !== 'done')
    if (comb) comb.scheduledFor = today.toISOString()
  })
}

function testStatusRaw(d: DB, t: TestDef) {
  return d.attempts.some((a) => a.testId === t.id && a.status === 'submitted') ? 'done' : 'open'
}

export function setSubscriptionState(studentId: string, state: 'active' | 'expiring' | 'expired') {
  db.update((d) => {
    const sub = d.subscriptions.find((s) => s.studentId === studentId)
    if (!sub) return
    const days = state === 'active' ? 109 : state === 'expiring' ? 6 : -3
    const end = new Date()
    end.setDate(end.getDate() + days)
    end.setHours(23, 59, 0, 0)
    sub.expiresAt = end.toISOString()
  })
}

export { chaptersOfStudent }
