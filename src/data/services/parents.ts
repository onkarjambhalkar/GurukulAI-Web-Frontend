import type { DB } from '../db'
import type { ParentInvite } from '../types'
import { WEEKDAY_LONG } from '../types'
import { uid } from '@/lib/utils'
import { notify } from './loop'

/** How long the SMS link a student sends their parent keeps working. */
export const PARENT_INVITE_DAYS = 7

const last10 = (v: string) => v.replace(/\D/g, '').slice(-10)

export function parentInviteExpiry(inv: Pick<ParentInvite, 'sentAt'>) {
  return new Date(new Date(inv.sentAt).getTime() + PARENT_INVITE_DAYS * 86400000)
}

export function parentInviteState(inv: ParentInvite): ParentInvite['status'] {
  if (inv.status !== 'pending') return inv.status
  return parentInviteExpiry(inv) > new Date() ? 'pending' : 'expired'
}

/** Students who invited this mobile number as their parent and have no parent linked yet. */
export function invitesForMobile(d: DB, mobile: string) {
  const m = last10(mobile)
  return d.students
    .filter((s) => !s.parentId && s.parentInvite && s.parentInvite.status !== 'accepted' && last10(s.parentInvite.mobile) === m)
    .map((s) => ({
      studentId: s.userId,
      childName: d.users.find((u) => u.id === s.userId)?.name ?? 'Your child',
      parentName: s.parentInvite!.name,
      state: parentInviteState(s.parentInvite!),
    }))
}

/**
 * Accept a student's parent invite: create the parent account (or reuse the one with this
 * mobile), link the child and tell both. Returns the parent's user id.
 */
export function acceptParentInvite(d: DB, studentId: string): string | null {
  const st = d.students.find((x) => x.userId === studentId)
  const invite = st?.parentInvite
  if (!st || !invite) return null
  const child = d.users.find((u) => u.id === studentId)
  const first = child?.name.split(' ')[0] ?? 'your child'
  const now = new Date().toISOString()
  let parent = d.users.find((u) => u.role === 'parent' && u.mobile && last10(u.mobile) === last10(invite.mobile))
  if (!parent) {
    parent = { id: uid('u'), role: 'parent', name: invite.name, mobile: last10(invite.mobile), email: invite.email, status: 'active', createdAt: now }
    d.users.push(parent)
  }
  const parentId = parent.id
  const profile = d.parents.find((p) => p.userId === parentId)
  if (!profile) d.parents.push({ userId: parentId, childIds: [studentId], notify: { email: !!invite.email, sms: true } })
  else if (!profile.childIds.includes(studentId)) profile.childIds.push(studentId)
  invite.status = 'accepted'
  st.parentId = parentId
  notify(d, studentId, { type: 'parent_alert', title: `${invite.name} accepted your invite`, body: 'They can now see your scores, study time and plan. They cannot change anything.', to: '/settings' })
  notify(d, parentId, { type: 'system', title: `You now follow ${first}'s progress`, body: `Weekly results arrive every ${WEEKDAY_LONG[st.testDay]} after ${first}'s tests.`, to: '/parent' })
  return parentId
}
