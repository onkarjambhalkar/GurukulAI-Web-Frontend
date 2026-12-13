import type { DB } from '@/data/db'
import { db } from '@/data/db'
import { EXAM_META } from '@/data/types'
import { notify } from '@/data/services/loop'
import { audit } from '@/data/services/reports'
import { PARENT_INVITE_DAYS, parentInviteExpiry } from '@/data/services/parents'
import { subscriptionOf } from '@/data/services/students'
import { maskEmail, maskMobile } from '@/lib/format'
import { addDays, mondayOf } from '../data'

const nameOf = (d: DB, id: string) => d.users.find((u) => u.id === id)?.name ?? ''

/** Idle days, missed test this week or last: the "needs attention" rule used across the console. */
export function attentionOf(d: DB, studentId: string) {
  const u = d.users.find((x) => x.id === studentId)
  const idle = u?.lastActiveAt ? Math.floor((Date.now() - new Date(u.lastActiveAt).getTime()) / 86400000) : 99
  const missed = d.weeklyScores.some((s) => s.studentId === studentId && s.missed && new Date(s.date) >= addDays(mondayOf(), -7))
  return { idle, missed, needs: idle >= (d.settings?.inactiveAfterDays ?? 3) || missed }
}

export function assignMentor(studentIds: string[], mentorId: string | null, adminId: string) {
  db.update((d) => {
    for (const id of studentIds) {
      const s = d.students.find((x) => x.userId === id)
      if (!s) continue
      s.mentorId = mentorId ?? undefined
      // Plans already waiting for review follow the student to the new mentor.
      for (const p of d.plans) if (p.studentId === id && p.status === 'under_review') p.assignedTo = mentorId ?? undefined
    }
    const who = studentIds.length === 1 ? nameOf(d, studentIds[0]) : `${studentIds.length} students`
    audit(d, adminId, 'students', mentorId ? 'Assigned mentor' : 'Removed mentor', mentorId ? `${who} → ${nameOf(d, mentorId)}` : who, studentIds.length === 1 ? `/admin/students/${studentIds[0]}` : '/admin/students')
    if (mentorId) notify(d, mentorId, { type: 'system', title: 'New students assigned', body: `${who} ${studentIds.length === 1 ? 'is' : 'are'} now with you. Their plans come to your review queue.`, to: '/admin/students' })
  })
}

export function setActive(userIds: string[], active: boolean, adminId: string, reason?: string) {
  db.update((d) => {
    for (const id of userIds) {
      const u = d.users.find((x) => x.id === id)
      if (u) u.status = active ? 'active' : 'inactive'
    }
    const first = d.users.find((u) => u.id === userIds[0])
    const area = first?.role === 'admin' ? 'team' : first?.role === 'parent' ? 'parents' : 'students'
    audit(d, adminId, area, active ? 'Reactivated account' : 'Deactivated account', userIds.length === 1 ? nameOf(d, userIds[0]) : `${userIds.length} accounts`, first?.role === 'student' && userIds.length === 1 ? `/admin/students/${userIds[0]}` : undefined, reason)
  })
}

/** Send a password reset link. Returns where it went (masked). */
export function resetPassword(userId: string, adminId: string) {
  let to = ''
  db.update((d) => {
    const u = d.users.find((x) => x.id === userId)
    if (!u) return
    to = u.email ? maskEmail(u.email) : u.mobile ? maskMobile(u.mobile) : ''
    audit(d, adminId, u.role === 'admin' ? 'team' : 'students', 'Sent password reset link', u.name, u.role === 'student' ? `/admin/students/${u.id}` : undefined)
  })
  return to
}

/** Extend a subscription by a number of days (manual extension, AD-17). */
export function extendSubscription(studentId: string, days: number, reason: string, adminId: string) {
  db.update((d) => {
    const sub = d.subscriptions.find((x) => x.studentId === studentId)
    if (!sub) return
    const from = Math.max(Date.now(), new Date(sub.expiresAt).getTime())
    sub.expiresAt = new Date(from + days * 86400000).toISOString()
    audit(d, adminId, 'payments', 'Extended subscription', `${nameOf(d, studentId)} · ${days} days`, `/admin/students/${studentId}?tab=subscription`, reason)
    const info = subscriptionOf(d, studentId)
    notify(d, studentId, { type: 'payment', title: 'Subscription extended', body: `Your access now runs until ${new Date(info.expiresAt!).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.`, to: '/billing' })
  })
}

export function resendInvite(studentId: string, adminId: string) {
  db.update((d) => {
    const s = d.students.find((x) => x.userId === studentId)
    if (!s?.parentInvite) return
    s.parentInvite.status = 'pending'
    s.parentInvite.sentAt = new Date().toISOString()
    audit(d, adminId, 'parents', 'Sent parent invite again', `${s.parentInvite.name} for ${nameOf(d, studentId)}`, `/admin/students/${studentId}?tab=parent`)
  })
}

export function unlinkParent(studentId: string, adminId: string) {
  db.update((d) => {
    const s = d.students.find((x) => x.userId === studentId)
    if (!s?.parentId) return
    const parentId = s.parentId
    const p = d.parents.find((x) => x.userId === parentId)
    if (p) p.childIds = p.childIds.filter((c) => c !== studentId)
    s.parentId = undefined
    if (s.parentInvite) s.parentInvite.status = 'expired'
    audit(d, adminId, 'parents', 'Unlinked parent', `${nameOf(d, parentId)} from ${nameOf(d, studentId)}`, `/admin/students/${studentId}?tab=parent`)
    notify(d, parentId, { type: 'system', title: 'Account unlinked', body: `You are no longer linked to ${nameOf(d, studentId)} on GurukulAI.` })
  })
}

export const examLabel = (exam: keyof typeof EXAM_META) => EXAM_META[exam].name

/** Pending parent invites stop working after this many days. */
export const INVITE_DAYS = PARENT_INVITE_DAYS

export function inviteExpiry(sentAt: string) {
  return parentInviteExpiry({ sentAt })
}

export function cancelInvite(studentId: string, adminId: string) {
  db.update((d) => {
    const s = d.students.find((x) => x.userId === studentId)
    if (!s?.parentInvite || s.parentInvite.status === 'accepted') return
    const who = s.parentInvite.name
    s.parentInvite = undefined
    audit(d, adminId, 'parents', 'Cancelled parent invite', `${who} for ${nameOf(d, studentId)}`, `/admin/students/${studentId}?tab=parent`)
    notify(d, studentId, { type: 'parent_alert', title: 'Parent invite cancelled', body: `The invite to ${who} was cancelled by GurukulAI support. You can add a parent again from Settings.`, to: '/settings' })
  })
}

/** Ask students to add a parent (they do it from Settings). */
export function nudgeAddParent(studentIds: string[], adminId: string) {
  db.update((d) => {
    for (const id of studentIds)
      notify(d, id, { type: 'parent_alert', title: 'Add a parent', body: 'Parents who follow your plan and results help you stay on track. Add one from Settings with their mobile number.', to: '/settings' })
    audit(d, adminId, 'parents', 'Asked students to add a parent', studentIds.length === 1 ? nameOf(d, studentIds[0]) : `${studentIds.length} students`, '/admin/parents?tab=none')
  })
}
