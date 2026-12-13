import { useSyncExternalStore } from 'react'
import type { DB } from '@/data/db'
import { useDb } from '@/data/db'
import { useUser } from '@/data/session'
import { EXAM_META, SUBJECT_NAME, type ActivityEvent, type ClassLevel, type ExamId, type StudyGroup, type SubjectId, type WeeklyScore } from '@/data/types'
import { currentPlan, lastScores, scoreSeries, subjectsOfStudent, subscriptionOf } from '@/data/services/students'
import { bandLabel } from '@/lib/mastery'
import { formatMinutes } from '@/lib/format'

/* ------------------------------------------------------------------ which child */

const CHILD_KEY = 'gk.parent.child'
const listeners = new Set<() => void>()
const readChild = () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(CHILD_KEY))

export function setSelectedChild(id: string) {
  localStorage.setItem(CHILD_KEY, id)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export interface ChildInfo {
  id: string
  name: string
  first: string
  classLevel: ClassLevel
  exam: ExamId
  examName: string
  group: StudyGroup
}

export function childrenOf(d: DB, parentId: string): ChildInfo[] {
  const p = d.parents.find((x) => x.userId === parentId)
  if (!p) return []
  return p.childIds
    .map((id) => {
      const u = d.users.find((x) => x.id === id)
      const s = d.students.find((x) => x.userId === id)
      if (!u || !s) return null
      return { id, name: u.name, first: u.name.split(' ')[0], classLevel: s.classLevel, exam: s.exam, examName: EXAM_META[s.exam].name, group: s.group }
    })
    .filter((x): x is ChildInfo => !!x)
}

/** The parent's linked children and the one being looked at (remembered across pages). */
export function useChild() {
  const parent = useUser()
  const children = useDb((d) => childrenOf(d, parent.id), [parent.id])
  const stored = useSyncExternalStore(subscribe, readChild, () => null)
  const child = children.find((c) => c.id === stored) ?? children[0] ?? null
  return { parent, children, child, setChild: setSelectedChild }
}

/* ------------------------------------------------------------------ weeks (Monday to Sunday) */

const DAY = 86400000

export function startOfDay(d: Date | string) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function mondayOf(d: Date | string = new Date()) {
  const x = startOfDay(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

export function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** "2026-12-07" for the Monday a week starts on (local date). */
export function weekKey(monday: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${monday.getFullYear()}-${p(monday.getMonth() + 1)}-${p(monday.getDate())}`
}

export function parseWeekKey(key: string | undefined): Date | null {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return Number.isNaN(date.getTime()) ? null : mondayOf(date)
}

/** "7 – 13 Dec" or "30 Nov – 6 Dec" */
export function weekLabel(monday: Date) {
  const sun = addDays(monday, 6)
  const sameMonth = sun.getMonth() === monday.getMonth()
  const m = (d: Date) => d.toLocaleDateString('en-IN', { month: 'short' })
  return sameMonth ? `${monday.getDate()} – ${sun.getDate()} ${m(sun)}` : `${monday.getDate()} ${m(monday)} – ${sun.getDate()} ${m(sun)}`
}

export function isThisWeek(monday: Date) {
  return mondayOf().getTime() === monday.getTime()
}

/** Compact time for small chart labels: "1h 20m", "45m", "2h". */
export function shortMinutes(min: number) {
  const m = Math.round(min)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
}

/* ------------------------------------------------------------------ week summary */

export interface DayMinutes {
  date: Date
  minutes: number
  future: boolean
}

export interface WeekTest {
  subject: SubjectId | 'combined'
  name: string
  date: string
  score: number
  max: number
  change: number | null
  missed: boolean
  attemptId?: string
}

function subjectLabel(s: SubjectId | 'combined') {
  return s === 'combined' ? 'Combined' : SUBJECT_NAME[s]
}

/** Weekly test rows for a student, newest first, with change from the previous score of the same subject. */
export function testRows(d: DB, childId: string): WeekTest[] {
  const subjects: (SubjectId | 'combined')[] = [...subjectsOfStudent(d, childId), 'combined']
  const rows: WeekTest[] = []
  for (const s of subjects) {
    const series = scoreSeries(d, childId, s)
    let prev: WeeklyScore | undefined
    for (const x of series) {
      rows.push({ subject: s, name: subjectLabel(s), date: x.date, score: x.score, max: x.max, change: !x.missed && prev ? x.score - prev.score : null, missed: !!x.missed, attemptId: x.attemptId })
      if (!x.missed) prev = x
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
}

export function weekSummary(d: DB, childId: string, monday: Date) {
  const end = addDays(monday, 7)
  const today = startOfDay(new Date())
  const events = d.activity.filter((a) => a.studentId === childId && new Date(a.at) >= monday && new Date(a.at) < end && a.type !== 'login')
  const days: DayMinutes[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    const next = addDays(date, 1)
    return { date, minutes: events.filter((e) => new Date(e.at) >= date && new Date(e.at) < next).reduce((s, e) => s + e.minutes, 0), future: date > today }
  })
  const minutes = days.reduce((s, x) => s + x.minutes, 0)
  const daysSoFar = days.filter((x) => !x.future).length
  const activeDays = days.filter((x) => x.minutes > 0).length
  const tests = testRows(d, childId).filter((t) => new Date(t.date) >= monday && new Date(t.date) < end)
  const counts = {
    notes: events.filter((e) => e.type === 'notes' || e.type === 'textbook').length,
    videos: events.filter((e) => e.type === 'video').length,
    practice: events.filter((e) => e.type === 'practice').length,
    tests: events.filter((e) => e.type === 'test').length,
  }
  const prevMinutes = d.activity
    .filter((a) => a.studentId === childId && new Date(a.at) >= addDays(monday, -7) && new Date(a.at) < monday)
    .reduce((s, e) => s + e.minutes, 0)
  return { monday, end, events, days, minutes, prevMinutes, daysSoFar, activeDays, tests, counts }
}

export type WeekSummary = ReturnType<typeof weekSummary>

/* ------------------------------------------------------------------ plan */

export function planProgress(d: DB, childId: string) {
  const { active, review, history } = currentPlan(d, childId)
  const plan = active
  const tasks = plan?.tasks ?? []
  const done = tasks.filter((t) => t.done).length
  const subject = plan?.subject
  const last = subject ? scoreSeries(d, childId, subject).filter((s) => !s.missed).pop() : undefined
  return { plan, review, history, tasks, done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, lastScore: last?.score ?? null }
}

/* ------------------------------------------------------------------ alerts */

export type AlertKind = 'inactive' | 'missed' | 'dropped' | 'expiring' | 'expired' | 'review' | 'tests_today'

export interface ParentAlert {
  kind: AlertKind
  tone: 'danger' | 'warning' | 'info'
  title: string
  body: string
  to: string
  cta: string
}

export function alertsFor(d: DB, child: ChildInfo): ParentAlert[] {
  const out: ParentAlert[] = []
  const id = child.id
  const sub = subscriptionOf(d, id)
  if (sub.status === 'expired') out.push({ kind: 'expired', tone: 'danger', title: 'Subscription has ended', body: `${child.first} cannot open lessons or take tests until it is renewed. Scores and progress are saved.`, to: '/parent/subscription', cta: 'Renew' })
  else if (sub.status === 'expiring') out.push({ kind: 'expiring', tone: 'warning', title: `Subscription ends in ${sub.daysLeft} ${sub.daysLeft === 1 ? 'day' : 'days'}`, body: 'Renew now so the study plan and weekly tests carry on without a break.', to: '/parent/subscription', cta: 'Renew' })

  const last = d.activity.filter((a) => a.studentId === id && a.type !== 'login').sort((a, b) => b.at.localeCompare(a.at))[0]
  const idle = last ? Math.floor((startOfDay(new Date()).getTime() - startOfDay(last.at).getTime()) / DAY) : null
  if (idle == null || idle >= 3) out.push({ kind: 'inactive', tone: 'warning', title: idle == null ? `${child.first} has not started studying yet` : `No study for ${idle} days`, body: idle == null ? 'Once lessons begin, daily study time shows here.' : `${child.first} last studied on ${new Date(last!.at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}. A short chat often helps.`, to: '/parent/activity', cta: 'See activity' })

  const rows = testRows(d, id)
  const latestDate = rows[0]?.date.slice(0, 10)
  const latest = rows.filter((r) => r.date.slice(0, 10) === latestDate)
  const missed = latest.filter((r) => r.missed)
  if (missed.length) out.push({ kind: 'missed', tone: 'warning', title: `Weekly test missed: ${missed.map((m) => m.name).join(', ')}`, body: 'The study plan stays the same this week. The next test opens on the usual day.', to: '/parent/results', cta: 'See results' })
  const drops = latest.filter((r) => (r.change ?? 0) < 0)
  for (const r of drops) out.push({ kind: 'dropped', tone: 'warning', title: `${r.name} score dropped by ${Math.abs(r.change!)} marks`, body: `${r.score} / ${r.max} this week. The next plan focuses on the topics that slipped.`, to: r.attemptId ? `/parent/results/${r.attemptId}` : '/parent/results', cta: 'See summary' })

  const { review } = currentPlan(d, id)
  if (review) out.push({ kind: 'review', tone: 'info', title: 'A new plan is being checked', body: `A mentor is reviewing ${child.first}'s next study plan. It usually takes less than a day.`, to: '/parent/plan', cta: 'See plan' })

  const todayTests = d.tests.filter((t) => t.studentId === id && t.scheduledFor && startOfDay(t.scheduledFor).getTime() === startOfDay(new Date()).getTime())
  const taken = new Set(d.attempts.filter((a) => a.studentId === id && a.status === 'submitted').map((a) => a.testId))
  const open = todayTests.filter((t) => !taken.has(t.id))
  if (open.length) out.push({ kind: 'tests_today', tone: 'info', title: `Weekly tests are open today`, body: `${child.first} has ${open.length} ${open.length === 1 ? 'test' : 'tests'} today. Results show here as soon as each is submitted.`, to: '/parent/results', cta: 'See results' })
  return out
}

/* ------------------------------------------------------------------ plain words */

/** "Physics went up by 9 marks", "Maths stayed the same". */
export function changeWords(name: string, change: number | null) {
  if (change == null) return `${name}: first test`
  if (change > 0) return `${name} went up by ${change} ${change === 1 ? 'mark' : 'marks'}`
  if (change < 0) return `${name} went down by ${-change} ${change === -1 ? 'mark' : 'marks'}`
  return `${name} stayed the same`
}

/** The overview summary sentence, e.g. "Riya studied 9 h 20 m this week, on all 7 days. Physics went up by 9 marks." */
export function summarySentence(d: DB, child: ChildInfo, w: WeekSummary) {
  const parts: string[] = []
  if (w.minutes === 0) parts.push(`${child.first} has not studied yet this week.`)
  else {
    const days = w.activeDays === w.daysSoFar ? (w.daysSoFar === 1 ? 'today' : `on all ${w.daysSoFar} days`) : `on ${w.activeDays} of ${w.daysSoFar} days`
    parts.push(`${child.first} studied ${formatMinutes(w.minutes)} this week, ${days}.`)
  }
  const ls = lastScores(d, child.id).sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0]
  if (ls && ls.change !== 0) parts.push(`${changeWords(SUBJECT_NAME[ls.subject], ls.change)} in the last weekly test.`)
  return parts.join(' ')
}

/** Topic change in words for parents: never a raw mastery number. */
export function topicChange(before: number | null, after: number | null) {
  const b = bandLabel(before)
  const a = bandLabel(after)
  if (before == null) return { text: `New: ${a}`, dir: 'up' as const }
  if (after == null) return { text: b, dir: 'same' as const }
  const diff = after - before
  if (a !== b) return { text: `${b} → ${a}`, dir: diff > 0 ? ('up' as const) : ('down' as const) }
  if (diff > 0.005) return { text: `Better, still ${a}`, dir: 'up' as const }
  if (diff < -0.005) return { text: `Slipped, still ${a}`, dir: 'down' as const }
  return { text: `No change, ${a}`, dir: 'same' as const }
}

export const ACTIVITY_LABEL: Record<ActivityEvent['type'], string> = {
  textbook: 'Read textbook',
  notes: 'Read notes',
  video: 'Watched a video',
  practice: 'Practised questions',
  test: 'Took a test',
  login: 'Logged in',
}

/** The value of an activity in words: "70% watched", "75% correct", "41 / 100". */
export function activityValue(e: ActivityEvent) {
  switch (e.type) {
    case 'video':
      return e.value != null ? `${Math.round(e.value)}% watched` : undefined
    case 'textbook':
      return e.value != null ? `${Math.round(e.value)}% read` : undefined
    case 'practice':
      return [e.detail, e.value != null ? `${Math.round(e.value * 100)}% correct` : undefined].filter(Boolean).join(' · ') || undefined
    case 'test':
      return e.detail ?? (e.value != null ? `${e.value} / 100` : undefined)
    default:
      return e.detail
  }
}

/** One line of advice for the weekly report, from the week's numbers. */
export function adviceFor(child: ChildInfo, w: WeekSummary, weakTopic?: string) {
  if (w.minutes === 0) return `${child.first} did not study this week. Agree on a short daily slot, even 30 minutes, to get back on track.`
  if (w.activeDays <= 3) return `${child.first} studied on ${w.activeDays} days. Short sessions every day work better than long ones on a few days.`
  const drop = w.tests.find((t) => (t.change ?? 0) < 0)
  if (drop) return `${drop.name} slipped this week. The new plan focuses on the topics that dropped; ask ${child.first} to finish its practice sets.`
  if (weakTopic) return `Good, steady week. ${weakTopic} is the topic to watch: it carries marks and is still weak.`
  return `Good, steady week. Keep the same routine going into the next weekly test.`
}
