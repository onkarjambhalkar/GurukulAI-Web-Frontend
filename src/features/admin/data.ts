import type { DB } from '@/data/db'
import type { AdminRole, ClassLevel, ExamId, StudyGroup, SubscriptionInfo, Weekday } from '@/data/types'
import { EXAM_META } from '@/data/types'
import { overallMastery, subscriptionOf } from '@/data/services/students'

/** Read helpers shared by the admin console screens. */

export function startOfDay(d: Date | string = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function mondayOf(d: Date | string = new Date()) {
  const x = startOfDay(d)
  const dow = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - dow)
  return x
}

export function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** Mondays of the last `n` weeks, oldest first (the last one is this week). */
export function lastWeeks(n: number) {
  const m = mondayOf()
  return Array.from({ length: n }, (_, i) => addDays(m, -7 * (n - 1 - i)))
}

export const weekLabel = (monday: Date) => monday.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export interface StudentRow {
  id: string
  name: string
  email?: string
  mobile?: string
  classLevel: ClassLevel
  exam: ExamId
  examName: string
  group: StudyGroup
  testDay: Weekday
  city?: string
  status: 'active' | 'inactive' | 'locked'
  sub: SubscriptionInfo
  lastActiveAt?: string
  createdAt: string
  mastery: number | null
  mentorId?: string
  mentorName?: string
  parentId?: string
  parentName?: string
  invite?: 'pending' | 'accepted' | 'expired'
}

export function studentRows(d: DB, opts: { mentorId?: string } = {}): StudentRow[] {
  const users = new Map(d.users.map((u) => [u.id, u]))
  return d.students
    .filter((s) => !opts.mentorId || s.mentorId === opts.mentorId)
    .map((s) => {
      const u = users.get(s.userId)!
      return {
        id: s.userId,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        classLevel: s.classLevel,
        exam: s.exam,
        examName: EXAM_META[s.exam].name,
        group: s.group,
        testDay: s.testDay,
        city: s.city,
        status: u.status,
        sub: subscriptionOf(d, s.userId),
        lastActiveAt: u.lastActiveAt,
        createdAt: u.createdAt,
        mastery: overallMastery(d, s.userId),
        mentorId: s.mentorId,
        mentorName: s.mentorId ? users.get(s.mentorId)?.name : undefined,
        parentId: s.parentId,
        parentName: s.parentId ? users.get(s.parentId)?.name : undefined,
        invite: s.parentInvite?.status,
      }
    })
}

export function mentors(d: DB) {
  return d.users.filter((u) => u.role === 'admin' && u.adminRole === 'mentor' && u.status !== 'inactive')
}

export function admins(d: DB) {
  return d.users.filter((u) => u.role === 'admin')
}

export const ROLE_TONE: Record<AdminRole, 'primary' | 'accent' | 'info'> = { super_admin: 'primary', content_manager: 'accent', mentor: 'info' }

/** Students active between two dates: any study event or a weekly test taken. */
export function activeStudentIds(d: DB, from: Date, to: Date) {
  const ids = new Set<string>()
  for (const a of d.activity) {
    const t = new Date(a.at)
    if (t >= from && t < to) ids.add(a.studentId)
  }
  for (const s of d.weeklyScores) {
    if (s.missed) continue
    const t = new Date(s.date)
    if (t >= from && t < to) ids.add(s.studentId)
  }
  return ids
}

/** Weekly test average per exam (percent of max), one value per week. */
export function testAverageByExam(d: DB, weeks: Date[]) {
  const examOf = new Map(d.students.map((s) => [s.userId, s.exam]))
  return weeks.map((w) => {
    const end = addDays(w, 7)
    const row: Record<string, string | number | null> = { week: weekLabel(w) }
    for (const exam of ['JEE', 'NEET', 'CET'] as ExamId[]) {
      const s = d.weeklyScores.filter((x) => !x.missed && x.subject !== 'combined' && examOf.get(x.studentId) === exam && new Date(x.date) >= w && new Date(x.date) < end)
      row[exam] = s.length ? Math.round((s.reduce((a, b) => a + b.score / b.max, 0) / s.length) * 100) : null
    }
    return row
  })
}

export function pct(n: number | null | undefined) {
  return n == null ? '—' : `${Math.round(n * 100)}%`
}
