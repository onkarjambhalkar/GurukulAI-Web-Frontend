import type { DB } from '@/data/db'
import { db } from '@/data/db'
import type { ClassLevel, ExamId, ExamPattern, Question, SubjectId, Weekday } from '@/data/types'
import { SUBJECT_NAME, WEEKDAYS, WEEKDAY_LONG, subjectsFor } from '@/data/types'
import type { TestRule } from '@/data/seed/admin-people'
import { coveredChapters, notify } from '@/data/services/loop'
import { audit } from '@/data/services/reports'
import { formatDate } from '@/lib/format'
import { addDays, mondayOf, startOfDay } from '../data'

/** AD-12 read and write helpers: the week's schedule, sample papers and reminders. */

export type PaperStatus = 'upcoming' | 'live' | 'done' | 'partial' | 'missed'
export type PaperSubject = SubjectId | 'combined'

export interface PaperScore {
  subject: PaperSubject
  /** Percent, when taken. */
  pct?: number
  missed?: boolean
}

export interface PaperRow {
  studentId: string
  name: string
  exam: ExamId
  classLevel: ClassLevel
  testDay: Weekday
  date: Date
  status: PaperStatus
  scores: PaperScore[]
  combined: boolean
  avg: number | null
  parentId?: string
  remindedAt?: string
  closeHour: number
  openHour: number
}

export const SUBJECT_SHORT: Record<PaperSubject, string> = { physics: 'Phy', chemistry: 'Chem', maths: 'Maths', biology: 'Bio', combined: 'All' }
export const paperName = (s: PaperSubject) => (s === 'combined' ? 'Combined' : SUBJECT_NAME[s])

export function ruleOf(d: DB, exam: ExamId): TestRule {
  return d.testRules.find((r) => r.exam === exam)!
}

export function patternOf(d: DB, exam: ExamId): ExamPattern {
  return d.examPatterns.find((p) => p.exam === exam)!
}

const WEEK = 7 * 86400000

/** Combined weeks repeat every N weeks from the rule's anchor week. */
export function isCombinedWeek(rule: TestRule, monday: Date) {
  const weeks = Math.round((monday.getTime() - mondayOf(rule.combinedFrom).getTime()) / WEEK)
  const n = Math.max(1, rule.combinedEveryWeeks)
  return ((weeks % n) + n) % n === 0
}

/** The Monday of the next combined week, this week included. */
export function nextCombinedWeek(rule: TestRule, from = mondayOf()) {
  for (let i = 0; i < 12; i++) {
    const m = addDays(from, i * 7)
    if (isCombinedWeek(rule, m)) return m
  }
  return from
}

export function formatHour(h: number) {
  if (h === 0 || h === 24) return '12 midnight'
  if (h === 12) return '12 noon'
  return h < 12 ? `${h} am` : `${h - 12} pm`
}

/** Every student's paper for the week starting `monday`. Students whose plan has ended are counted as paused. */
export function weekPapers(d: DB, monday: Date) {
  const now = new Date()
  const today = startOfDay(now)
  const rows: PaperRow[] = []
  const paused: string[] = []
  for (const s of d.students) {
    const u = d.users.find((x) => x.id === s.userId)
    if (!u || u.status !== 'active' || s.onboarding !== 'done') continue
    const date = addDays(monday, WEEKDAYS.indexOf(s.testDay))
    if (startOfDay(u.createdAt) > date) continue
    const rule = ruleOf(d, s.exam)
    const combined = isCombinedWeek(rule, monday)
    const taken = d.weeklyScores.filter((w) => w.studentId === s.userId && startOfDay(w.date).getTime() === date.getTime())
    let status: PaperStatus
    let scores: PaperScore[]
    if (taken.length) {
      scores = taken.map((w) => ({ subject: w.subject, pct: w.missed ? undefined : Math.round((w.score / w.max) * 100), missed: w.missed }))
      const missed = taken.filter((w) => w.missed).length
      status = missed === taken.length ? 'missed' : missed ? 'partial' : 'done'
    } else {
      const sub = d.subscriptions.find((x) => x.studentId === s.userId)
      if (!sub || new Date(sub.expiresAt) < date) {
        paused.push(s.userId)
        continue
      }
      const subjects: PaperSubject[] = [...subjectsFor(s.exam, s.group), ...(combined ? (['combined'] as const) : [])]
      if (date > today) status = 'upcoming'
      else if (date.getTime() === today.getTime()) status = now.getHours() < rule.openHour ? 'upcoming' : now.getHours() >= rule.closeHour ? 'missed' : 'live'
      else status = 'missed'
      scores = subjects.map((subject) => ({ subject, missed: status === 'missed' || undefined }))
    }
    const pcts = scores.filter((x) => x.pct != null).map((x) => x.pct!)
    const reminded = d.notifications.find((n) => n.userId === s.userId && n.type === 'test_due' && new Date(n.at) >= today)
    rows.push({
      studentId: s.userId,
      name: u.name,
      exam: s.exam,
      classLevel: s.classLevel,
      testDay: s.testDay,
      date,
      status,
      scores,
      combined,
      avg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
      parentId: s.parentId,
      remindedAt: reminded?.at,
      openHour: rule.openHour,
      closeHour: rule.closeHour,
    })
  }
  rows.sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name))
  return { rows, paused }
}

/* ------------------------------------------------------------------ sample paper */

export interface PaperItem {
  q: Question
  thisWeek: boolean
}

export interface PaperSection {
  subject: SubjectId
  want: number
  items: PaperItem[]
}

export interface SamplePaper {
  exam: ExamId
  durationMin: number
  marking: ExamPattern['marking']
  sections: PaperSection[]
  weekTopics: number
  minTopics: number
}

/**
 * Builds a paper the way the test day does: questions from the topics the student studied that week first;
 * if they covered fewer than the rule's minimum, earlier covered topics fill the rest. Only checked, active questions.
 */
export function buildPaper(d: DB, studentId: string, which: PaperSubject, monday: Date, seed: number): SamplePaper {
  const st = d.students.find((s) => s.userId === studentId)!
  const pat = patternOf(d, st.exam)
  const rule = ruleOf(d, st.exam)
  const end = addDays(monday, 7)
  const weekTopics = new Set<string>()
  for (const a of d.activity) {
    if (a.studentId !== studentId || !a.topicId) continue
    const at = new Date(a.at)
    if (at >= monday && at < end) weekTopics.add(a.topicId)
  }
  const covered = coveredChapters(d, studentId)
  let s = seed % 233280
  const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280
  const shuffle = <T,>(arr: T[]) =>
    arr
      .map((x) => [rand(), x] as const)
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1])

  const subjects = which === 'combined' ? subjectsFor(st.exam, st.group) : [which]
  const per = which === 'combined' ? pat.combined.questionsPerSubject : pat.perSubject.questions
  const share = per / pat.perSubject.questions
  const wantMcq = Math.round(pat.perSubject.mcq * share)
  const wantNum = per - wantMcq

  const sections = subjects.map((subject) => {
    const pool = d.questions.filter((q) => q.status === 'active' && q.verification !== 'unverified' && q.verification !== 'failed' && q.exams.includes(st.exam) && q.subject === subject)
    const week = shuffle(pool.filter((q) => weekTopics.has(q.topicId)))
    const earlier = shuffle(pool.filter((q) => !weekTopics.has(q.topicId) && covered.has(q.chapterId)))
    const rest = shuffle(pool.filter((q) => !weekTopics.has(q.topicId) && !covered.has(q.chapterId)))
    const topicsThisWeek = new Set(week.map((q) => q.topicId)).size
    const cap = topicsThisWeek >= rule.minTopics ? per : Math.round((per * topicsThisWeek) / Math.max(1, rule.minTopics))
    const order = [...week.slice(0, cap), ...earlier, ...rest, ...week.slice(cap)]
    const picked: Question[] = []
    let m = 0
    let n = 0
    for (const q of order) {
      if (picked.length >= per) break
      if (q.type === 'mcq' ? m < wantMcq : n < wantNum) {
        picked.push(q)
        if (q.type === 'mcq') m++
        else n++
      }
    }
    for (const q of order) {
      if (picked.length >= per) break
      if (!picked.includes(q)) picked.push(q)
    }
    picked.sort((a, b) => (a.type === b.type ? 0 : a.type === 'mcq' ? -1 : 1))
    return { subject, want: per, items: picked.map((q) => ({ q, thisWeek: weekTopics.has(q.topicId) })) }
  })

  const weekTopicsInPaper = new Set(sections.flatMap((x) => x.items.filter((i) => i.thisWeek).map((i) => i.q.topicId))).size
  return {
    exam: st.exam,
    durationMin: which === 'combined' ? pat.combined.durationMin : pat.perSubject.durationMin,
    marking: pat.marking,
    sections,
    weekTopics: weekTopicsInPaper,
    minTopics: rule.minTopics,
  }
}

/* ------------------------------------------------------------------ writes */

export function saveRule(exam: ExamId, next: TestRule, adminId: string, changes: string[]) {
  db.update((d) => {
    const i = d.testRules.findIndex((r) => r.exam === exam)
    if (i >= 0) d.testRules[i] = next
    audit(d, adminId, 'exams', 'Changed weekly test rules', `${exam} weekly tests`, '/admin/weekly-tests', changes.join('; '))
  })
}

/** Remind students whose test is open, or message those who missed it (and their parents when the rule says so). */
export function sendReminders(rows: PaperRow[], adminId: string) {
  db.update((d) => {
    for (const r of rows) {
      const rule = ruleOf(d, r.exam)
      if (r.status === 'live' || r.status === 'upcoming') {
        notify(d, r.studentId, {
          type: 'test_due',
          title: r.status === 'live' ? 'Your weekly test is open' : 'Weekly test coming up',
          body:
            r.status === 'live'
              ? `Today's weekly test closes at ${formatHour(rule.closeHour)}. Find a quiet hour and start when you are ready.`
              : `Your weekly test opens on ${WEEKDAY_LONG[r.testDay]} at ${formatHour(rule.openHour)}.`,
          to: '/tests',
        })
      } else {
        const next = addDays(r.date, 7)
        const missed = r.scores.filter((x) => x.missed).map((x) => paperName(x.subject))
        notify(d, r.studentId, {
          type: 'test_due',
          title: 'You missed a weekly test',
          body: `${missed.join(', ')} on ${formatDate(r.date.toISOString())}. Your plan stays the same this week. The next test is on ${formatDate(next.toISOString())}.`,
          to: '/tests',
        })
        if (rule.tellParentOnMiss && r.parentId) {
          notify(d, r.parentId, {
            type: 'parent_alert',
            title: `${r.name.split(' ')[0]} missed a weekly test`,
            body: `${missed.join(', ')} on ${formatDate(r.date.toISOString())}. The next test is on ${formatDate(next.toISOString())}.`,
            to: '/parent/results',
          })
        }
      }
    }
    const who = rows.length === 1 ? rows[0].name : `${rows.length} students`
    const missedOnly = rows.every((r) => r.status === 'missed' || r.status === 'partial')
    audit(d, adminId, 'exams', missedOnly ? 'Sent missed-test message' : 'Sent test reminder', who, rows.length === 1 ? `/admin/students/${rows[0].studentId}` : '/admin/weekly-tests')
  })
}
