import type { DB } from '@/data/db'
import type { AnswerState, Attempt, AttemptResult, ExamPattern, Plan, Question, SubjectId, TestDef, TestStatus } from '@/data/types'
import { SUBJECT_NAME } from '@/data/types'
import { pickQuestions, testStatus } from '@/data/services/loop'
import { chaptersOfStudent, studentOf, subjectsOfStudent } from '@/data/services/students'
import { isSameDay, nextWeekday, weekdayOf } from '@/data/time'
import type { PaletteState } from '@/components/common/learning'

/**
 * Read helpers for the tests area (ST-14 to ST-20). All take the store `d`, so they work inside useDb.
 * They never write; writes go through data/services/loop.ts.
 */

/* ------------------------------------------------------------------ tests and attempts */

/** A test that belongs to this student, or null (unknown id or someone else's). */
export function findTest(d: DB, id: string, studentId: string): TestDef | null {
  const t = d.tests.find((x) => x.id === id)
  return t && t.studentId === studentId ? t : null
}

export function patternOf(d: DB, studentId: string): ExamPattern | undefined {
  const exam = studentOf(d, studentId).exam
  return d.examPatterns.find((p) => p.exam === exam)
}

export function inProgressAttempt(d: DB, testId: string, studentId: string): Attempt | null {
  return d.attempts.find((a) => a.testId === testId && a.studentId === studentId && a.status === 'in_progress') ?? null
}

/** The latest submitted attempt (the one ST-17 and ST-18 show). */
export function latestSubmitted(d: DB, testId: string, studentId: string): (Attempt & { result: AttemptResult }) | null {
  const list = d.attempts
    .filter((a): a is Attempt & { result: AttemptResult } => a.testId === testId && a.studentId === studentId && a.status === 'submitted' && !!a.result)
    .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''))
  return list[0] ?? null
}

/** Seconds left on an attempt, from its start time and the test length. */
export function secondsLeft(t: TestDef, a: Attempt, now = Date.now()) {
  const end = new Date(a.startedAt).getTime() + t.durationMin * 60_000
  return Math.max(0, Math.round((end - now) / 1000))
}

export const KIND_LABEL: Record<TestDef['kind'], string> = { weekly: 'Weekly test', combined: 'Combined test', chapter: 'Chapter test' }

/** "Physics", "Combined" or the chapter name. */
export function testSubjectLabel(d: DB, t: TestDef) {
  if (t.kind === 'combined') return 'Combined'
  if (t.kind === 'chapter') return d.chapters.find((c) => c.id === t.chapterId)?.name ?? t.title.replace('Chapter test: ', '')
  return t.subject ? SUBJECT_NAME[t.subject] : t.title
}

/** Short title without the "Weekly test:" prefix. */
export function shortTitle(t: TestDef) {
  return t.title.replace(/^Weekly test: /, '').replace(/^Chapter test: /, '')
}

/**
 * How many questions the paper will have. A weekly paper is filled on the test day (startAttempt),
 * so before that we count what the same picker would find for this student.
 */
export function plannedQuestionCount(d: DB, t: TestDef, studentId: string): number {
  if (t.questionIds.length) return t.questionIds.length
  const p = patternOf(d, studentId)
  if (!p) return 0
  if (t.kind === 'combined') {
    const per = Math.min(p.combined.questionsPerSubject, 10)
    return subjectsOfStudent(d, studentId).reduce((n, s) => n + pickQuestions(d, studentId, { subject: s, count: per, seed: 1 }).length, 0)
  }
  if (t.kind === 'weekly') return pickQuestions(d, studentId, { subject: t.subject, count: p.perSubject.questions, seed: 1 }).length
  return 0
}

/** Marks for one question type. Weekly and combined papers follow the exam pattern. */
export function markingOf(d: DB, t: TestDef, studentId: string) {
  const p = patternOf(d, studentId)
  if (t.kind !== 'chapter' && p) return { correct: p.marking.correct, wrong: p.marking.wrong, numericalWrong: p.marking.numericalWrong }
  return { correct: t.marking.correct, wrong: t.marking.wrong, numericalWrong: t.marking.wrong }
}

/* ------------------------------------------------------------------ the paper */

export interface Section {
  key: string
  label: string
  subject?: SubjectId
  questions: Question[]
  /** Index of the first question of this section in the whole paper. */
  start: number
}

export interface Paper {
  questions: Question[]
  sections: Section[]
}

/**
 * Questions in the order the student sees them (like the real exam):
 * a combined paper is grouped by subject; inside each group, MCQs come before numericals.
 */
export function paperOf(d: DB, t: TestDef): Paper {
  const byId = new Map(d.questions.map((q) => [q.id, q]))
  const qs = t.questionIds.map((id) => byId.get(id)).filter((q): q is Question => !!q)
  const typeOrder = (list: Question[]) => [...list.filter((q) => q.type === 'mcq'), ...list.filter((q) => q.type !== 'mcq')]

  const sections: Section[] = []
  let ordered: Question[] = []
  if (t.kind === 'combined') {
    const subjects: SubjectId[] = []
    for (const q of qs) if (!subjects.includes(q.subject)) subjects.push(q.subject)
    for (const s of subjects) {
      const list = typeOrder(qs.filter((q) => q.subject === s))
      sections.push({ key: s, label: SUBJECT_NAME[s], subject: s, questions: list, start: ordered.length })
      ordered = ordered.concat(list)
    }
  } else {
    const mcq = qs.filter((q) => q.type === 'mcq')
    const num = qs.filter((q) => q.type !== 'mcq')
    ordered = typeOrder(qs)
    if (mcq.length && num.length) {
      sections.push({ key: 'mcq', label: 'Section A · MCQ', subject: t.subject, questions: mcq, start: 0 })
      sections.push({ key: 'num', label: 'Section B · Numerical', subject: t.subject, questions: num, start: mcq.length })
    } else if (ordered.length) {
      sections.push({ key: 'all', label: t.subject ? SUBJECT_NAME[t.subject] : 'Questions', subject: t.subject, questions: ordered, start: 0 })
    }
  }
  return { questions: ordered, sections }
}

export function sectionIndexOf(paper: Paper, idx: number) {
  let s = 0
  paper.sections.forEach((sec, i) => {
    if (idx >= sec.start) s = i
  })
  return s
}

/* ------------------------------------------------------------------ palette */

export function paletteState(a: AnswerState | undefined): PaletteState {
  if (!a) return 'not_visited'
  if (a.marked) return a.value != null ? 'answered_marked' : 'marked'
  if (a.value != null) return 'answered'
  return a.visited ? 'not_answered' : 'not_visited'
}

export function paletteCounts(paper: Paper, answers: Record<string, AnswerState>, qs: Question[] = paper.questions) {
  const c: Record<PaletteState, number> = { not_visited: 0, not_answered: 0, answered: 0, marked: 0, answered_marked: 0 }
  for (const q of qs) c[paletteState(answers[q.id])]++
  return c
}

/* ------------------------------------------------------------------ weekly slots (ST-14) */

export type SlotKey = SubjectId | 'combined'

export interface WeeklySlot {
  key: SlotKey
  label: string
  /** The test to show this week, or null when none is scheduled yet. */
  test: TestDef | null
  status: TestStatus | null
  /** A test missed in the last 8 days that is not the one shown. */
  recentMissed: TestDef | null
  /** Latest score before the shown test (for "Last week: 41"). */
  lastScore: { score: number; testId: string } | null
}

/** The next test day after today (today's tests are this cycle). */
export function nextCycleDate(d: DB, studentId: string) {
  const day = studentOf(d, studentId).testDay
  const next = new Date(nextWeekday(day))
  if (weekdayOf() === day) next.setDate(next.getDate() + 7)
  return next.toISOString()
}

export function weeklySlots(d: DB, studentId: string): WeeklySlot[] {
  const keys: SlotKey[] = [...subjectsOfStudent(d, studentId), 'combined']
  const tests = d.tests.filter((t) => t.studentId === studentId && t.kind !== 'chapter' && !!t.scheduledFor)
  const now = Date.now()
  return keys.map((key) => {
    const list = tests
      .filter((t) => (key === 'combined' ? t.kind === 'combined' : t.kind === 'weekly' && t.subject === key))
      .map((t) => ({ t, status: testStatus(d, t) }))
      .sort((a, b) => b.t.scheduledFor!.localeCompare(a.t.scheduledFor!))
    const open = list.find((x) => x.status === 'available' || x.status === 'in_progress')
    const upcoming = [...list].reverse().find((x) => x.status === 'upcoming')
    const latest = list.find((x) => x.status === 'done' || x.status === 'missed')
    const cur = open ?? (latest && isSameDay(latest.t.scheduledFor!, new Date()) ? latest : (upcoming ?? latest))
    const recent = latest && latest !== cur && latest.status === 'missed' && now - new Date(latest.t.scheduledFor!).getTime() < 8 * 86400000 ? latest.t : null
    const last = list.find((x) => x !== cur && x.status === 'done')
    const lastAttempt = last ? latestSubmitted(d, last.t.id, studentId) : null
    return {
      key,
      label: key === 'combined' ? 'Combined' : SUBJECT_NAME[key],
      test: cur?.t ?? null,
      status: cur?.status ?? null,
      recentMissed: recent,
      lastScore: lastAttempt ? { score: lastAttempt.result.score, testId: last!.t.id } : null,
    }
  })
}

/* ------------------------------------------------------------------ chapter tests (ST-14) */

/** Chapters of this student's syllabus that have enough checked questions for a chapter test. */
export function chaptersWithQuestions(d: DB, studentId: string, min = 3) {
  const exam = studentOf(d, studentId).exam
  const count = new Map<string, number>()
  for (const q of d.questions) {
    if (q.status !== 'active' || q.verification === 'unverified' || q.verification === 'failed' || !q.exams.includes(exam)) continue
    count.set(q.chapterId, (count.get(q.chapterId) ?? 0) + 1)
  }
  return chaptersOfStudent(d, studentId)
    .filter((c) => (count.get(c.id) ?? 0) >= min)
    .map((c) => ({ chapter: c, questions: count.get(c.id)! }))
}

/* ------------------------------------------------------------------ plan and milestone (ST-17, ST-20) */

/** The plan whose target a weekly result was measured against. */
export function milestonePlanFor(d: DB, studentId: string, a: Attempt & { result: AttemptResult }): Plan | null {
  const m = a.result.milestone
  if (!m) return null
  if (a.result.newPlanId) {
    const np = d.plans.find((p) => p.id === a.result.newPlanId)
    const prev = np?.previousPlanId ? d.plans.find((p) => p.id === np.previousPlanId) : undefined
    if (prev) return prev
  }
  const cands = d.plans
    .filter((p) => p.studentId === studentId && p.subject === m.subject && p.from === m.from && p.to === m.to)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
  return cands.find((p) => p.resultScore === a.result.score) ?? cands.find((p) => p.createdAt <= (a.submittedAt ?? a.startedAt)) ?? cands[0] ?? null
}

/** The plan that follows `plan` (drafted after its weekly test), if any. Sent-back drafts are skipped. */
export function nextPlanAfter(d: DB, plan: Plan): Plan | null {
  const direct = d.plans
    .filter((p) => p.previousPlanId === plan.id && p.status !== 'sent_back')
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0]
  return direct ?? null
}

export type PlanOutcome =
  | { kind: 'pending'; plan: Plan; reviewer?: string }
  | { kind: 'ready'; plan: Plan }
  | { kind: 'unchanged'; plan: Plan | null }

/** What happened to the student's plan after this result (ST-17 "Your plan" card), read live. */
export function planOutcome(d: DB, studentId: string, t: TestDef, a: Attempt & { result: AttemptResult }): PlanOutcome {
  const r = a.result
  const subject = r.milestone?.subject ?? t.subject
  const reviewerOf = (p: Plan) => d.users.find((u) => u.id === (p.assignedTo ?? studentOf(d, studentId).mentorId))?.name
  if (r.planUpdate === 'pending_review' && r.newPlanId) {
    let p = d.plans.find((x) => x.id === r.newPlanId) ?? null
    if (p && p.status === 'sent_back') {
      // The mentor asked for changes; the revised draft is the one to follow.
      p = d.plans.filter((x) => x.studentId === studentId && x.subject === p!.subject && x.createdAt >= p!.createdAt && x.status !== 'sent_back').sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0] ?? p
    }
    if (p && p.status === 'under_review') return { kind: 'pending', plan: p, reviewer: reviewerOf(p) }
    if (p && p.status !== 'sent_back') return { kind: 'ready', plan: p }
  }
  if (r.planUpdate === 'updated' && r.milestone) {
    const tested = milestonePlanFor(d, studentId, a)
    const next = tested ? nextPlanAfter(d, tested) : null
    if (next) return next.status === 'under_review' ? { kind: 'pending', plan: next, reviewer: reviewerOf(next) } : { kind: 'ready', plan: next }
  }
  const current = d.plans
    .filter((p) => p.studentId === studentId && ['active', 'reinforcing', 'advanced'].includes(p.status) && (!subject || p.subject === subject))
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0]
  const anyCurrent = current ?? d.plans.filter((p) => p.studentId === studentId && ['active', 'reinforcing', 'advanced'].includes(p.status)).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0]
  return { kind: 'unchanged', plan: anyCurrent ?? null }
}

/* ------------------------------------------------------------------ formatting */

/** 75 -> "1 m 15 s", 40 -> "40 s" */
export function formatSeconds(sec: number) {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  const r = s % 60
  if (m < 60) return r ? `${m} m ${r} s` : `${m} min`
  const h = Math.floor(m / 60)
  return `${h} h ${m % 60} m`
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** Plain-text preview of a stem (for reports and screen readers). */
export function plainStem(stem: string) {
  return stem.replace(/\$\$?([^$]+)\$\$?/g, '$1').replace(/\\[a-z]+\s?/gi, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()
}
