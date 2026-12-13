import { chaptersFor, U } from '../seed/core'
import type { Chapter, ExamId, MasteryRecord, StudentProfile, SubjectId, SubscriptionInfo, Topic, WeeklyScore } from '../types'
import { EXAM_META, subjectsFor } from '../types'
import { bandOf, expectedGain, priority } from '@/lib/mastery'
import type { DB } from '../db'

/** Read helpers shared by student, parent and admin screens. All take the store `d` so they work inside useDb. */

export const DEMO = U

export function studentOf(d: DB, studentId: string): StudentProfile {
  const s = d.students.find((x) => x.userId === studentId)
  if (!s) throw new Error(`No student ${studentId}`)
  return s
}

export function userName(d: DB, id?: string) {
  return d.users.find((u) => u.id === id)?.name ?? '—'
}

export function subscriptionOf(d: DB, studentId: string): SubscriptionInfo {
  const sub = d.subscriptions.find((s) => s.studentId === studentId)
  if (!sub) return { status: 'none' }
  const plan = d.pricingPlans.find((p) => p.id === sub.planId)
  const daysLeft = Math.ceil((new Date(sub.expiresAt).getTime() - Date.now()) / 86400000)
  const status = daysLeft < 0 ? 'expired' : daysLeft <= 7 ? 'expiring' : 'active'
  return { status, planId: sub.planId, planName: plan?.name, startedAt: sub.startedAt, expiresAt: sub.expiresAt, daysLeft: Math.max(0, daysLeft) }
}

/** Study content is locked when the subscription has expired (spec: inactive subscription rule). */
export function isLocked(d: DB, studentId: string) {
  const s = subscriptionOf(d, studentId).status
  return s === 'expired' || s === 'none'
}

export function chaptersOfStudent(d: DB, studentId: string): Chapter[] {
  const s = studentOf(d, studentId)
  return chaptersFor(d.chapters, s.exam, s.group)
}

export function subjectsOfStudent(d: DB, studentId: string): SubjectId[] {
  const s = studentOf(d, studentId)
  return subjectsFor(s.exam, s.group)
}

export function boardOf(exam: ExamId) {
  return EXAM_META[exam].board
}

export function masteryMap(d: DB, studentId: string): Map<string, MasteryRecord> {
  return new Map(d.mastery.filter((m) => m.studentId === studentId).map((m) => [m.topicId, m]))
}

/** Average of the topic values the student has attempted; null if none. */
export function avgMastery(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

export function chapterMastery(chapter: Chapter, map: Map<string, MasteryRecord>) {
  return avgMastery(chapter.topics.map((t) => map.get(t.id)?.value))
}

export type ChapterStatus = 'not_started' | 'in_progress' | 'done'

export function chapterStatus(d: DB, studentId: string, chapter: Chapter, map = masteryMap(d, studentId)): ChapterStatus {
  const p = d.progress.find((x) => x.studentId === studentId && x.chapterId === chapter.id)
  const m = chapterMastery(chapter, map)
  if (!p && m == null) return 'not_started'
  if (p && p.textbookRead >= 100 && p.notesRead && (m ?? 0) >= 0.6) return 'done'
  return 'in_progress'
}

export interface WeakTopic {
  topic: Topic
  chapter: Chapter
  mastery: number
  priority: number
  expectedGain: number
}

/** Topics below Good, ranked by priority P = w·(1 − m) (spec: ST-05 weak topics). */
export function weakTopics(d: DB, studentId: string, opts: { subject?: SubjectId; limit?: number } = {}): WeakTopic[] {
  const map = masteryMap(d, studentId)
  const out: WeakTopic[] = []
  for (const c of chaptersOfStudent(d, studentId)) {
    if (opts.subject && c.subject !== opts.subject) continue
    for (const t of c.topics) {
      const m = map.get(t.id)?.value
      if (m == null || m >= 0.6) continue
      out.push({ topic: t, chapter: c, mastery: m, priority: priority(c.weightage, m), expectedGain: expectedGain(c.weightage, m) })
    }
  }
  return out.sort((a, b) => b.priority - a.priority).slice(0, opts.limit ?? 50)
}

export function strongTopics(d: DB, studentId: string, limit = 3) {
  const map = masteryMap(d, studentId)
  const out: { topic: Topic; chapter: Chapter; mastery: number }[] = []
  for (const c of chaptersOfStudent(d, studentId)) for (const t of c.topics) {
    const m = map.get(t.id)?.value
    if (m != null && m >= 0.6) out.push({ topic: t, chapter: c, mastery: m })
  }
  return out.sort((a, b) => b.mastery - a.mastery).slice(0, limit)
}

export function subjectMastery(d: DB, studentId: string, subject: SubjectId) {
  const map = masteryMap(d, studentId)
  const chs = chaptersOfStudent(d, studentId).filter((c) => c.subject === subject)
  return {
    chapters: chs.length,
    done: chs.filter((c) => chapterStatus(d, studentId, c, map) === 'done').length,
    started: chs.filter((c) => chapterMastery(c, map) != null).length,
    mastery: avgMastery(chs.flatMap((c) => c.topics.map((t) => map.get(t.id)?.value))),
  }
}

export function overallMastery(d: DB, studentId: string) {
  return avgMastery(d.mastery.filter((m) => m.studentId === studentId).map((m) => m.value))
}

export function findTopic(d: DB, topicId: string): { topic: Topic; chapter: Chapter } | null {
  for (const c of d.chapters) {
    const t = c.topics.find((x) => x.id === topicId)
    if (t) return { topic: t, chapter: c }
  }
  return null
}

export function findChapter(d: DB, chapterId: string) {
  return d.chapters.find((c) => c.id === chapterId) ?? null
}

/** Weekly score series for one subject, oldest first. */
export function scoreSeries(d: DB, studentId: string, subject: SubjectId | 'combined'): WeeklyScore[] {
  return d.weeklyScores.filter((s) => s.studentId === studentId && s.subject === subject).sort((a, b) => a.date.localeCompare(b.date))
}

export function lastScores(d: DB, studentId: string) {
  const subs = subjectsOfStudent(d, studentId)
  return subs
    .map((subject) => {
      const s = scoreSeries(d, studentId, subject).filter((x) => !x.missed)
      const last = s[s.length - 1]
      const prev = s[s.length - 2]
      return last ? { subject, last, change: prev ? last.score - prev.score : 0 } : null
    })
    .filter(Boolean) as { subject: SubjectId; last: WeeklyScore; change: number }[]
}

/** Minutes studied per day for the last `days` days (index 0 = oldest). */
export function minutesByDay(d: DB, studentId: string, days = 7) {
  const out: { date: Date; minutes: number }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date()
    day.setHours(0, 0, 0, 0)
    day.setDate(day.getDate() - i)
    const next = new Date(day)
    next.setDate(day.getDate() + 1)
    const minutes = d.activity
      .filter((a) => a.studentId === studentId && new Date(a.at) >= day && new Date(a.at) < next)
      .reduce((s, a) => s + a.minutes, 0)
    out.push({ date: day, minutes })
  }
  return out
}

export function currentPlan(d: DB, studentId: string) {
  const plans = d.plans.filter((p) => p.studentId === studentId)
  const active = plans.filter((p) => ['active', 'reinforcing', 'advanced'].includes(p.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const review = plans.filter((p) => p.status === 'under_review').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return { active: active ?? null, review: review ?? null, history: plans.filter((p) => p.status === 'completed' || p.status === 'superseded').sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }
}

export { bandOf }
