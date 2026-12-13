import type { DB } from '@/data/db'
import { db } from '@/data/db'
import type { AdminRole } from '@/data/types'
import type { TeamInvite } from '@/data/seed/admin-people'
import { notify } from '@/data/services/loop'
import { audit } from '@/data/services/reports'
import { uid } from '@/lib/utils'
import { ADMIN_NAV, ADMIN_ROLE_LABEL } from '@/app/nav'
import { addDays } from '../data'

/** AD-20 Team and roles: who can use the admin console and what each role can open. */

export const TEAM_INVITE_DAYS = 7

export const ROLE_INFO: Record<AdminRole, { label: string; short: string; body: string }> = {
  super_admin: {
    label: 'Super admin',
    short: 'Everything',
    body: 'Every screen: curriculum, content, students, parents, pricing, payments, reports, team and settings.',
  },
  content_manager: {
    label: 'Content manager',
    short: 'Curriculum and content',
    body: 'Syllabus, exam patterns, content library, question bank, AI studio and flagged items.',
  },
  mentor: {
    label: 'Mentor',
    short: 'Plan review and their students',
    body: 'Reviews new study plans and sees only the students assigned to them.',
  },
}

export const ROLES: AdminRole[] = ['super_admin', 'content_manager', 'mentor']

export function teamInviteExpiry(inv: TeamInvite) {
  return addDays(new Date(inv.sentAt), TEAM_INVITE_DAYS)
}

export function teamInviteState(inv: TeamInvite): 'pending' | 'expired' {
  return inv.status === 'pending' && teamInviteExpiry(inv) > new Date() ? 'pending' : 'expired'
}

/** People on the team (not removed), newest role-holders first within each role. */
export function teamMembers(d: DB) {
  return d.users.filter((u) => u.role === 'admin' && !u.removedAt)
}

export function activeSupers(d: DB) {
  return teamMembers(d).filter((u) => u.adminRole === 'super_admin' && u.status === 'active')
}

/** Where a mentor's students and waiting plans go when the mentor leaves the role. */
function moveStudents(d: DB, fromId: string, toId: string | null) {
  let moved = 0
  for (const s of d.students) {
    if (s.mentorId !== fromId) continue
    s.mentorId = toId ?? undefined
    moved++
  }
  for (const p of d.plans) if (p.assignedTo === fromId && p.status === 'under_review') p.assignedTo = toId ?? undefined
  if (toId && moved) notify(d, toId, { type: 'system', title: 'New students assigned', body: `${moved} ${moved === 1 ? 'student' : 'students'} moved to you from ${d.users.find((u) => u.id === fromId)?.name}. Their plans come to your review queue.`, to: '/admin/students' })
  return moved
}

const nameOf = (d: DB, id: string | null | undefined) => (id ? d.users.find((u) => u.id === id)?.name ?? '' : '')

export function inviteMember(input: { name: string; email: string; role: AdminRole }, adminId: string) {
  db.update((d) => {
    d.teamInvites.unshift({ id: uid('inv'), name: input.name, email: input.email, role: input.role, sentAt: new Date().toISOString(), sentBy: adminId, status: 'pending' })
    audit(d, adminId, 'team', 'Invited team member', `${input.name} · ${ADMIN_ROLE_LABEL[input.role]}`, '/admin/team?tab=invites')
  })
}

export function resendTeamInvite(id: string, adminId: string) {
  db.update((d) => {
    const inv = d.teamInvites.find((x) => x.id === id)
    if (!inv) return
    inv.sentAt = new Date().toISOString()
    inv.sentBy = adminId
    inv.status = 'pending'
    audit(d, adminId, 'team', 'Resent team invite', inv.name, '/admin/team?tab=invites')
  })
}

export function cancelTeamInvite(id: string, adminId: string) {
  db.update((d) => {
    const inv = d.teamInvites.find((x) => x.id === id)
    if (!inv) return
    d.teamInvites = d.teamInvites.filter((x) => x.id !== id)
    audit(d, adminId, 'team', 'Cancelled team invite', inv.name, '/admin/team?tab=invites')
  })
}

export function changeRole(userId: string, role: AdminRole, moveTo: string | null, adminId: string) {
  db.update((d) => {
    const u = d.users.find((x) => x.id === userId)
    if (!u || u.adminRole === role) return
    const from = u.adminRole ?? 'mentor'
    const moved = from === 'mentor' ? moveStudents(d, userId, moveTo) : 0
    u.adminRole = role
    notify(d, userId, { type: 'system', title: 'Your role changed', body: `You are now a ${ADMIN_ROLE_LABEL[role].toLowerCase()}. ${ROLE_INFO[role].body}`, to: '/admin' })
    const detail = moved ? `${moved} ${moved === 1 ? 'student' : 'students'} moved to ${moveTo ? nameOf(d, moveTo) : 'no mentor'}` : undefined
    audit(d, adminId, 'team', 'Changed role', `${u.name}: ${ADMIN_ROLE_LABEL[from]} → ${ADMIN_ROLE_LABEL[role]}`, '/admin/team', detail)
  })
}

/** Deactivate (can come back) or remove (off the team) an admin. A mentor's students move first. */
export function offboardMember(userId: string, mode: 'deactivate' | 'remove', moveTo: string | null, adminId: string) {
  db.update((d) => {
    const u = d.users.find((x) => x.id === userId)
    if (!u) return
    const moved = u.adminRole === 'mentor' ? moveStudents(d, userId, moveTo) : 0
    u.status = 'inactive'
    if (mode === 'remove') u.removedAt = new Date().toISOString()
    const detail = moved ? `${moved} ${moved === 1 ? 'student' : 'students'} moved to ${moveTo ? nameOf(d, moveTo) : 'no mentor'}` : undefined
    audit(d, adminId, 'team', mode === 'remove' ? 'Removed from team' : 'Deactivated account', u.name, '/admin/team', detail)
  })
}

export function reactivateMember(userId: string, adminId: string) {
  db.update((d) => {
    const u = d.users.find((x) => x.id === userId)
    if (!u) return
    u.status = 'active'
    audit(d, adminId, 'team', 'Reactivated account', u.name, '/admin/team')
  })
}

/** Rows of the access table, read from the same list the sidebar uses so the two never disagree. */
export function accessMatrix() {
  return ADMIN_NAV.map((g) => ({
    group: g.label,
    items: g.items.map((it) => ({
      label: it.label,
      to: it.to,
      icon: it.icon,
      access: Object.fromEntries(
        ROLES.map((r) => {
          const can = !it.roles || it.roles.includes(r)
          const note = !can ? null : r === 'mentor' && (it.to === '/admin/plans' || it.to === '/admin/students') ? 'Assigned students only' : r === 'mentor' && it.to === '/admin' ? 'Own queue' : null
          return [r, { can, note }]
        }),
      ) as Record<AdminRole, { can: boolean; note: string | null }>,
    })),
  }))
}
