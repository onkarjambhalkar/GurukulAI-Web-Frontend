import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, ClipboardList, Copy, GraduationCap, KeyRound, Minus, RotateCw, Send, ShieldCheck, UserCheck, UserCog, UserMinus, UserPlus, UserX, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { ADMIN_ROLE_LABEL } from '@/app/nav'
import { useDb } from '@/data/db'
import type { AdminRole, ClassLevel, ExamId } from '@/data/types'
import { EXAM_META } from '@/data/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Checkbox, Field, Input, RadioCard, SearchInput, Select } from '@/components/ui/field'
import { Avatar, ChipGroup, StatTile } from '@/components/ui/misc'
import { Drawer, Modal, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, initialsOf } from '@/lib/utils'
import { ROLE_TONE, addDays } from '../data'
import { AdminHeader, ConfirmDialog, ExportButton, Fact, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import { assignMentor, resetPassword } from './actions'
import { ROLES, ROLE_INFO, TEAM_INVITE_DAYS, accessMatrix, activeSupers, cancelTeamInvite, changeRole, inviteMember, offboardMember, reactivateMember, resendTeamInvite, teamInviteExpiry, teamInviteState, teamMembers } from './team'

interface MemberRow {
  id: string
  name: string
  email?: string
  mobile?: string
  role: AdminRole
  status: 'active' | 'inactive' | 'locked'
  createdAt: string
  lastActiveAt?: string
  students: number
  waiting: number
  /** Mentor: plans reviewed. Others: changes made. Last 30 days. */
  done30: number
}

interface InviteRow {
  id: string
  name: string
  email: string
  role: AdminRole
  sentAt: string
  sentBy: string
  state: 'pending' | 'expired'
  expiresAt: Date
}

type Tab = 'members' | 'invites' | 'roles'
const phone = (m?: string) => (m ? `+91 ${m.slice(0, 5)} ${m.slice(5)}` : '—')
const first = (name: string) => name.split(' ')[0]
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** AD-20 Team and roles: admins, their roles, mentor assignments and invites. Super admins only. */
export default function TeamPage() {
  usePageMeta({ title: 'Team and roles', hideDesktopTitle: true })
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'members'
  const setTab = (v: string) =>
    setParams(
      (p) => {
        p.set('tab', v)
        return p
      },
      { replace: true },
    )
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [roleFor, setRoleFor] = useState<MemberRow | null>(null)
  const [offboard, setOffboard] = useState<{ member: MemberRow; mode: 'deactivate' | 'remove' } | null>(null)
  const [assignFor, setAssignFor] = useState<MemberRow | null>(null)
  const [reset, setReset] = useState<MemberRow | null>(null)
  const [cancel, setCancel] = useState<InviteRow | null>(null)

  const data = useDb((d) => {
    const since = addDays(new Date(), -30).toISOString()
    const members: MemberRow[] = teamMembers(d).map((u) => {
      const role = u.adminRole ?? 'mentor'
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        role,
        status: u.status,
        createdAt: u.createdAt,
        lastActiveAt: u.lastActiveAt,
        students: d.students.filter((s) => s.mentorId === u.id).length,
        waiting: d.plans.filter((p) => p.status === 'under_review' && (p.assignedTo === u.id || (!p.assignedTo && d.students.find((s) => s.userId === p.studentId)?.mentorId === u.id))).length,
        done30: role === 'mentor' ? d.plans.filter((p) => p.approvedBy === u.id && (p.approvedAt ?? '') >= since).length : d.auditLog.filter((a) => a.actorId === u.id && a.at >= since).length,
      }
    })
    const invites: InviteRow[] = d.teamInvites
      .map((i) => ({ id: i.id, name: i.name, email: i.email, role: i.role, sentAt: i.sentAt, sentBy: d.users.find((u) => u.id === i.sentBy)?.name ?? 'Admin', state: teamInviteState(i), expiresAt: teamInviteExpiry(i) }))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    const activeStudents = d.students.filter((s) => d.users.find((u) => u.id === s.userId)?.status === 'active')
    return {
      members,
      invites,
      noMentor: activeStudents.filter((s) => !s.mentorId).length,
      supers: activeSupers(d).length,
      emails: [...teamMembers(d).map((u) => (u.email ?? '').toLowerCase())],
      inviteEmails: d.teamInvites.filter((i) => teamInviteState(i) === 'pending').map((i) => i.email.toLowerCase()),
    }
  })

  const ROLE_ORDER: Record<AdminRole, number> = { super_admin: 0, content_manager: 1, mentor: 2 }
  const members = useMemo(() => {
    const s = q.trim().toLowerCase()
    return data.members
      .filter((m) => roleFilter === 'all' || m.role === roleFilter)
      .filter((m) => statusFilter === 'all' || (statusFilter === 'active' ? m.status === 'active' : m.status !== 'active'))
      .filter((m) => !s || m.name.toLowerCase().includes(s) || m.email?.toLowerCase().includes(s))
      .sort((a, b) => Number(a.status !== 'active') - Number(b.status !== 'active') || ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name))
  }, [data.members, q, roleFilter, statusFilter])

  const active = data.members.filter((m) => m.status === 'active')
  const mentorRows = active.filter((m) => m.role === 'mentor')
  const pending = data.invites.filter((i) => i.state === 'pending')
  const studentsWithMentor = mentorRows.reduce((t, m) => t + m.students, 0)
  const openMember = data.members.find((m) => m.id === open) ?? null

  /** Why an action is blocked for this person, if it is. */
  const blockReason = (m: MemberRow, kind: 'role' | 'off') => {
    if (m.id === user.id) return kind === 'role' ? 'You cannot change your own role.' : 'You cannot remove yourself.'
    if (m.role === 'super_admin' && m.status === 'active' && data.supers <= 1) return 'This is the only super admin. Make someone else a super admin first.'
    return null
  }

  const memberActions = (m: MemberRow) => [
    { label: 'Open details', icon: <Users />, onSelect: () => setOpen(m.id) },
    { label: 'Change role', icon: <UserCog />, onSelect: () => setRoleFor(m), disabled: !!blockReason(m, 'role') },
    ...(m.role === 'mentor' && m.status === 'active' ? [{ label: 'Assign students', icon: <GraduationCap />, onSelect: () => setAssignFor(m) }] : []),
    { label: 'Send password reset', icon: <KeyRound />, onSelect: () => setReset(m), disabled: m.status !== 'active' },
    m.status === 'active'
      ? { label: 'Deactivate', icon: <UserMinus />, onSelect: () => setOffboard({ member: m, mode: 'deactivate' }), disabled: !!blockReason(m, 'off'), separatorBefore: true }
      : { label: 'Reactivate', icon: <UserCheck />, onSelect: () => reactivate(m), separatorBefore: true },
    { label: 'Remove from team', icon: <UserX />, danger: true, onSelect: () => setOffboard({ member: m, mode: 'remove' }), disabled: !!blockReason(m, 'off') },
  ]

  const reactivate = (m: MemberRow) => {
    reactivateMember(m.id, user.id)
    toast.success(`${m.name} can sign in again`)
  }

  const memberColumns: Column<MemberRow>[] = [
    {
      key: 'name',
      header: 'Member',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" className={cn(r.status !== 'active' && 'opacity-60')} />
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold">
              <span className="truncate">{r.name}</span>
              {r.id === user.id && <Badge tone="neutral">You</Badge>}
            </p>
            <p className="truncate text-caption text-ink-3">{r.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', sortValue: (r) => ROLE_ORDER[r.role], cell: (r) => <Badge tone={ROLE_TONE[r.role]}>{ADMIN_ROLE_LABEL[r.role]}</Badge> },
    {
      key: 'scope',
      header: 'Looks after',
      sortValue: (r) => (r.role === 'mentor' ? r.students : -1),
      cell: (r) =>
        r.role === 'mentor' ? (
          <div className="whitespace-nowrap text-sm">
            <p className="tabular">{plural(r.students, 'student')}</p>
            {r.waiting > 0 ? <p className="text-caption text-warning-text">{plural(r.waiting, 'plan')} waiting</p> : <p className="text-caption text-ink-3">Review queue clear</p>}
          </div>
        ) : (
          <span className="text-sm text-ink-2">{ROLE_INFO[r.role].short}</span>
        ),
    },
    {
      key: 'done',
      header: 'Last 30 days',
      sortValue: (r) => r.done30,
      cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2 tabular">{r.role === 'mentor' ? `${plural(r.done30, 'plan')} reviewed` : plural(r.done30, 'change')}</span>,
    },
    { key: 'seen', header: 'Last active', sortValue: (r) => r.lastActiveAt ?? '', cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{r.lastActiveAt ? formatRelative(r.lastActiveAt) : 'Never'}</span> },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      cell: (r) =>
        r.status === 'active' ? (
          <Badge tone="success" dot>
            Active
          </Badge>
        ) : (
          <Badge tone="neutral" dot>
            Deactivated
          </Badge>
        ),
    },
    { key: 'joined', header: 'On the team since', optional: true, sortValue: (r) => r.createdAt, cell: (r) => <span className="whitespace-nowrap text-sm">{formatDate(r.createdAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => <RowMenu label={`Actions for ${r.name}`} actions={memberActions(r)} />,
    },
  ]

  const inviteColumns: Column<InviteRow>[] = [
    {
      key: 'name',
      header: 'Invited',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.name}</p>
            <p className="truncate text-caption text-ink-3">{r.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', sortValue: (r) => ROLE_ORDER[r.role], cell: (r) => <Badge tone={ROLE_TONE[r.role]}>{ADMIN_ROLE_LABEL[r.role]}</Badge> },
    {
      key: 'sent',
      header: 'Sent',
      sortValue: (r) => r.sentAt,
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className="text-ink-2">{formatRelative(r.sentAt)}</p>
          <p className="text-caption text-ink-3">By {r.sentBy}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.state,
      cell: (r) =>
        r.state === 'pending' ? (
          <div className="whitespace-nowrap">
            <Badge tone="info" dot>
              Waiting
            </Badge>
            <p className="mt-1 text-caption text-ink-3">Expires {formatRelative(r.expiresAt)}</p>
          </div>
        ) : (
          <div className="whitespace-nowrap">
            <Badge tone="danger" dot>
              Expired
            </Badge>
            <p className="mt-1 text-caption text-ink-3">On {formatDate(r.expiresAt, { day: 'numeric', month: 'short' })}</p>
          </div>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant={r.state === 'expired' ? 'primary' : 'secondary'}
            leftIcon={<RotateCw />}
            onClick={() => {
              resendTeamInvite(r.id, user.id)
              toast.success(`Invite sent again to ${r.email}`, { description: `The new link works for ${TEAM_INVITE_DAYS} days.` })
            }}
          >
            Resend
          </Button>
          <RowMenu
            label={`More for ${r.name}`}
            actions={[
              {
                label: 'Copy invite link',
                icon: <Copy />,
                disabled: r.state === 'expired',
                onSelect: () => {
                  void navigator.clipboard?.writeText(`${window.location.origin}/admin/login?invite=${r.id}`)
                  toast.success('Invite link copied')
                },
              },
              { label: 'Cancel invite', icon: <X />, danger: true, separatorBefore: true, onSelect: () => setCancel(r) },
            ]}
          />
        </div>
      ),
    },
  ]

  const exportRows = () => {
    if (tab === 'invites') exportCsv('team-invites', data.invites.map((i) => ({ Name: i.name, Email: i.email, Role: ADMIN_ROLE_LABEL[i.role], Sent: formatDate(i.sentAt), 'Sent by': i.sentBy, Status: i.state === 'pending' ? 'Waiting' : 'Expired' })))
    else exportCsv('team', data.members.map((m) => ({ Name: m.name, Email: m.email, Role: ADMIN_ROLE_LABEL[m.role], Students: m.role === 'mentor' ? m.students : '', Status: m.status === 'active' ? 'Active' : 'Deactivated', 'Last active': m.lastActiveAt ? formatDate(m.lastActiveAt) : '' })))
  }

  return (
    <div>
      <AdminHeader
        title="Team and roles"
        subtitle="Everyone who can sign in to the admin console. A person's role decides which screens they see."
        actions={
          <>
            {tab !== 'roles' && <ExportButton onClick={exportRows} />}
            <Button leftIcon={<UserPlus />} onClick={() => setInviting(true)}>
              Invite a team member
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Team members" value={active.length} icon={<ShieldCheck />} delta={data.members.length > active.length ? `${data.members.length - active.length} deactivated` : 'Everyone can sign in'} />
        <StatTile label="Mentors" value={mentorRows.length} icon={<UserCheck />} delta={mentorRows.length ? `About ${Math.round(studentsWithMentor / mentorRows.length)} students each` : 'No mentors yet'} />
        <StatTile label="Students without a mentor" value={data.noMentor} icon={<GraduationCap />} delta={data.noMentor ? 'Their plans go to super admins' : 'Every student has one'} to="/admin/students?mentor=none" />
        <StatTile label="Invites waiting" value={pending.length} icon={<Send />} delta={data.invites.length > pending.length ? `${data.invites.length - pending.length} expired` : `Each works for ${TEAM_INVITE_DAYS} days`} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="members" count={data.members.length}>
            Members
          </TabsTrigger>
          <TabsTrigger value="invites" count={data.invites.length}>
            Invites
          </TabsTrigger>
          <TabsTrigger value="roles">Roles and access</TabsTrigger>
        </TabsList>

        <TabsContent value="members">
          <DataTable
            caption="Team members"
            columns={memberColumns}
            rows={members}
            rowKey={(r) => r.id}
            onRowClick={(r) => setOpen(r.id)}
            toolbar={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput size="sm" className="w-64" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search team" />
                <FilterSelect label="Role" value={roleFilter} onChange={setRoleFilter} options={[{ value: 'all', label: 'All roles' }, ...ROLES.map((r) => ({ value: r, label: ADMIN_ROLE_LABEL[r] }))]} />
                <FilterSelect
                  label="Status"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: 'all', label: 'Active and deactivated' },
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Deactivated' },
                  ]}
                />
              </div>
            }
            empty={<EmptyState compact icon={<Users />} title="Nobody matches" body="Try a different name, role or status." />}
          />
        </TabsContent>

        <TabsContent value="invites">
          <DataTable
            caption="Team invites"
            columns={inviteColumns}
            rows={data.invites}
            rowKey={(r) => r.id}
            empty={
              <EmptyState
                compact
                icon={<Send />}
                title="No open invites"
                body="Invite someone to give them access to the admin console."
                action={
                  <Button size="sm" leftIcon={<UserPlus />} onClick={() => setInviting(true)}>
                    Invite a team member
                  </Button>
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="roles">
          <RolesAndAccess members={data.members} />
        </TabsContent>
      </Tabs>

      <MemberDrawer
        member={openMember}
        isSelf={openMember?.id === user.id}
        roleBlocked={openMember ? blockReason(openMember, 'role') : null}
        offBlocked={openMember ? blockReason(openMember, 'off') : null}
        onClose={() => setOpen(null)}
        onRole={() => openMember && setRoleFor(openMember)}
        onAssign={() => openMember && setAssignFor(openMember)}
        onReset={() => openMember && setReset(openMember)}
        onDeactivate={() => openMember && setOffboard({ member: openMember, mode: 'deactivate' })}
        onReactivate={() => openMember && reactivate(openMember)}
      />

      <InviteModal open={inviting} onClose={() => setInviting(false)} taken={data.emails} waiting={data.inviteEmails} onSent={() => setTab('invites')} />
      <RoleModal member={roleFor} mentors={mentorRows} onClose={() => setRoleFor(null)} />
      <OffboardModal
        value={offboard}
        mentors={mentorRows}
        onClose={() => setOffboard(null)}
        onDone={(id, mode) => {
          if (mode === 'remove' && open === id) setOpen(null)
        }}
      />
      <AssignStudentsModal mentor={assignFor} onClose={() => setAssignFor(null)} />

      <ConfirmDialog
        open={!!reset}
        onOpenChange={(o) => !o && setReset(null)}
        title={reset ? `Send ${first(reset.name)} a password reset link?` : ''}
        body="They get an email with a link to set a new password. Their current password keeps working until they change it."
        confirmLabel="Send link"
        onConfirm={() => {
          if (!reset) return
          const to = resetPassword(reset.id, user.id)
          toast.success('Reset link sent', { description: to ? `Sent to ${to}` : undefined })
          setReset(null)
        }}
      />
      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(o) => !o && setCancel(null)}
        title={cancel ? `Cancel the invite to ${cancel.name}?` : ''}
        body="The link in their email stops working. You can invite them again later."
        confirmLabel="Cancel invite"
        danger
        onConfirm={() => {
          if (!cancel) return
          cancelTeamInvite(cancel.id, user.id)
          toast.success('Invite cancelled')
          setCancel(null)
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ roles and access */

function RolesAndAccess({ members }: { members: MemberRow[] }) {
  const matrix = useMemo(() => accessMatrix(), [])
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {ROLES.map((r) => {
          const people = members.filter((m) => m.role === r && m.status === 'active')
          return (
            <Card key={r} className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={ROLE_TONE[r]}>{ADMIN_ROLE_LABEL[r]}</Badge>
                <span className="text-caption text-ink-3 tabular">{plural(people.length, 'person', 'people')}</span>
              </div>
              <p className="mt-3 text-sm text-ink-2">{ROLE_INFO[r].body}</p>
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                {people.slice(0, 6).map((p) => (
                  <span key={p.id} title={p.name}>
                    <Avatar initials={initialsOf(p.name)} size="sm" />
                  </span>
                ))}
                {people.length > 6 && <span className="text-caption text-ink-3">+{people.length - 6}</span>}
                {people.length === 0 && <span className="text-caption text-ink-3">Nobody has this role</span>}
              </div>
            </Card>
          )
        })}
      </div>

      <Card padded={false}>
        <div className="p-5 pb-3">
          <CardHeader title="What each role can open" subtitle="Access follows the role and matches the sidebar each person sees. To change what someone can do, change their role." />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Screens each role can open</caption>
            <thead>
              <tr className="border-y border-line bg-surface-2 text-left text-caption font-semibold text-ink-3">
                <th scope="col" className="px-5 py-2.5">
                  Screen
                </th>
                {ROLES.map((r) => (
                  <th key={r} scope="col" className="w-48 px-4 py-2.5 text-center">
                    {ADMIN_ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            {matrix.map((g) => (
              <tbody key={g.group}>
                <tr>
                  <th scope="rowgroup" colSpan={4} className="bg-surface-2/50 px-5 pb-1.5 pt-4 text-left text-overline font-semibold uppercase tracking-wide text-ink-3">
                    {g.group}
                  </th>
                </tr>
                {g.items.map((it) => {
                  const Icon = it.icon
                  return (
                    <tr key={it.to} className="border-b border-line last:border-0">
                      <th scope="row" className="px-5 py-2.5 text-left font-medium text-ink">
                        <span className="flex items-center gap-2.5">
                          <Icon className="size-4 text-ink-3" aria-hidden />
                          {it.label}
                        </span>
                      </th>
                      {ROLES.map((r) => {
                        const a = it.access[r]
                        return (
                          <td key={r} className="px-4 py-2.5 text-center">
                            {a.can ? (
                              <span className="inline-flex items-center gap-1.5 text-success-text">
                                <Check className="size-4" aria-hidden />
                                <span className={cn(a.note ? 'text-caption font-medium' : 'sr-only')}>{a.note ?? 'Can open'}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center text-ink-4">
                                <Minus className="size-4" aria-hidden />
                                <span className="sr-only">No access</span>
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            ))}
          </table>
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ member drawer */

function MemberDrawer({
  member,
  isSelf,
  roleBlocked,
  offBlocked,
  onClose,
  onRole,
  onAssign,
  onReset,
  onDeactivate,
  onReactivate,
}: {
  member: MemberRow | null
  isSelf: boolean
  roleBlocked: string | null
  offBlocked: string | null
  onClose: () => void
  onRole: () => void
  onAssign: () => void
  onReset: () => void
  onDeactivate: () => void
  onReactivate: () => void
}) {
  const id = member?.id
  const detail = useDb(
    (d) => {
      if (!id) return null
      const students = d.students
        .filter((s) => s.mentorId === id)
        .map((s) => ({ id: s.userId, name: d.users.find((u) => u.id === s.userId)?.name ?? '', exam: s.exam, classLevel: s.classLevel, waiting: d.plans.some((p) => p.studentId === s.userId && p.status === 'under_review') }))
        .sort((a, b) => Number(b.waiting) - Number(a.waiting) || a.name.localeCompare(b.name))
      const actions = d.auditLog.filter((a) => a.actorId === id).slice(0, 6)
      return { students, actions }
    },
    [id],
  )
  const matrix = useMemo(() => accessMatrix(), [])
  const screens = member ? matrix.flatMap((g) => g.items.filter((it) => it.access[member.role].can)) : []

  return (
    <Drawer
      open={!!member}
      onOpenChange={(o) => !o && onClose()}
      title={member ? `${member.name}${isSelf ? ' (you)' : ''}` : ''}
      description={member ? `${ADMIN_ROLE_LABEL[member.role]} · on the team since ${formatDate(member.createdAt, { month: 'long', year: 'numeric' })}` : undefined}
      width="lg"
      footer={
        member && (
          <>
            {member.status === 'active' ? (
              <Button variant="secondary" leftIcon={<UserMinus />} onClick={onDeactivate} disabled={!!offBlocked} title={offBlocked ?? undefined}>
                Deactivate
              </Button>
            ) : (
              <Button variant="secondary" leftIcon={<UserCheck />} onClick={onReactivate}>
                Reactivate
              </Button>
            )}
            <Button variant="secondary" leftIcon={<KeyRound />} onClick={onReset} disabled={member.status !== 'active'}>
              Send password reset
            </Button>
            <Button leftIcon={<UserCog />} onClick={onRole} disabled={!!roleBlocked} title={roleBlocked ?? undefined}>
              Change role
            </Button>
          </>
        )
      }
    >
      {member && detail && (
        <div className="space-y-6">
          {member.status !== 'active' && <Banner tone="warning" title="Deactivated">{first(member.name)} cannot sign in. Reactivate to give access back.</Banner>}
          {roleBlocked && !isSelf && <Banner tone="info">{roleBlocked}</Banner>}

          <dl className="grid grid-cols-2 gap-4 text-sm">
            <Fact label="Role" value={<Badge tone={ROLE_TONE[member.role]}>{ADMIN_ROLE_LABEL[member.role]}</Badge>} />
            <Fact label="Last active" value={member.lastActiveAt ? formatRelative(member.lastActiveAt) : 'Never'} />
            <Fact label="Email" value={<span className="break-all">{member.email ?? '—'}</span>} />
            <Fact label="Mobile" value={<span className="tabular">{phone(member.mobile)}</span>} />
          </dl>

          {member.role === 'mentor' && (
            <section aria-labelledby="ms-title">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 id="ms-title" className="text-sm font-semibold text-ink">
                  Assigned students <span className="font-normal text-ink-3">({detail.students.length})</span>
                </h3>
                {member.status === 'active' && (
                  <Button size="sm" variant="secondary" leftIcon={<GraduationCap />} onClick={onAssign}>
                    Assign students
                  </Button>
                )}
              </div>
              {detail.students.length ? (
                <>
                  <ul className="divide-y divide-line rounded-card border border-line">
                    {detail.students.slice(0, 8).map((s) => (
                      <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                        <Avatar initials={initialsOf(s.name)} size="sm" />
                        <div className="min-w-0 flex-1">
                          <Link to={`/admin/students/${s.id}`} className="truncate font-semibold text-ink hover:text-primary-700 hover:underline">
                            {s.name}
                          </Link>
                          <p className="text-caption text-ink-3">
                            Class {s.classLevel} · {EXAM_META[s.exam].name}
                          </p>
                        </div>
                        {s.waiting && (
                          <Badge tone="warning" icon={<ClipboardList />}>
                            Plan waiting
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                  {detail.students.length > 8 && (
                    <Link to={`/admin/students?mentor=${member.id}`} className="mt-2 inline-block text-sm font-semibold text-primary-700 hover:underline">
                      See all {detail.students.length} in Students
                    </Link>
                  )}
                </>
              ) : (
                <EmptyState compact icon={<GraduationCap />} title="No students yet" body="Assign students so their new plans come to this mentor for review." />
              )}
            </section>
          )}

          <section aria-labelledby="mc-title">
            <h3 id="mc-title" className="mb-2 text-sm font-semibold text-ink">
              Can open
            </h3>
            <ul className="flex flex-wrap gap-1.5">
              {screens.map((s) => {
                const Icon = s.icon
                const note = s.access[member.role].note
                return (
                  <li key={s.to} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-caption font-medium text-ink-2">
                    <Icon className="size-3.5 text-ink-3" aria-hidden />
                    {s.label}
                    {note && <span className="text-ink-3">· {note.toLowerCase()}</span>}
                  </li>
                )
              })}
            </ul>
          </section>

          <section aria-labelledby="ma-title">
            <h3 id="ma-title" className="mb-2 text-sm font-semibold text-ink">
              Recent actions
            </h3>
            {detail.actions.length ? (
              <ol className="space-y-2.5">
                {detail.actions.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 text-sm">
                    <p className="min-w-0 text-ink-2">
                      <span className="font-medium text-ink">{a.action}</span> · {a.to ? <Link to={a.to} className="hover:text-primary-700 hover:underline">{a.target}</Link> : a.target}
                    </p>
                    <span className="shrink-0 whitespace-nowrap text-caption text-ink-3">{formatRelative(a.at)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-3">Nothing in the activity log yet.</p>
            )}
            <Link to="/admin/activity?view=admin" className="mt-3 inline-block text-sm font-semibold text-primary-700 hover:underline">
              Open activity log
            </Link>
          </section>
        </div>
      )}
    </Drawer>
  )
}

/* ------------------------------------------------------------------ invite */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function InviteModal({ open, onClose, taken, waiting, onSent }: { open: boolean; onClose: () => void; taken: string[]; waiting: string[]; onSent: () => void }) {
  const { user } = useAdmin()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AdminRole>('mentor')
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setEmail('')
    setRole('mentor')
    setTried(false)
  }, [open])

  const e = email.trim().toLowerCase()
  const errors = {
    name: name.trim().length < 2 ? 'Enter their full name.' : undefined,
    email: !EMAIL_RE.test(e) ? 'Enter a valid email, like name@gurukulai.in.' : taken.includes(e) ? 'This person is already on the team.' : waiting.includes(e) ? 'An invite to this email is already waiting. Resend it from Invites.' : undefined,
  }
  const invalid = Object.values(errors).some(Boolean)

  const send = async () => {
    setTried(true)
    if (invalid) return
    setSending(true)
    await new Promise((r) => setTimeout(r, 600))
    inviteMember({ name: name.trim(), email: e, role }, user.id)
    setSending(false)
    toast.success(`Invite sent to ${e}`, { description: `${first(name.trim())} joins as ${ADMIN_ROLE_LABEL[role].toLowerCase()}. The link works for ${TEAM_INVITE_DAYS} days.` })
    onClose()
    onSent()
  }

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Invite a team member"
      description={`We email them a link to set a password and sign in. The link works for ${TEAM_INVITE_DAYS} days.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<Send />} onClick={send} loading={sending}>
            Send invite
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={tried ? errors.name : undefined}>
            {(id, desc, inv) => <Input id={id} aria-describedby={desc} invalid={inv} value={name} autoComplete="off" maxLength={60} onChange={(ev) => setName(ev.target.value)} placeholder="Neha Kulkarni" />}
          </Field>
          <Field label="Work email" required error={tried ? errors.email : undefined}>
            {(id, desc, inv) => <Input id={id} type="email" aria-describedby={desc} invalid={inv} value={email} autoComplete="off" onChange={(ev) => setEmail(ev.target.value)} placeholder="name@gurukulai.in" />}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Role</legend>
          <div className="space-y-2">
            {ROLES.map((r) => (
              <RadioCard key={r} name="invite-role" checked={role === r} onChange={() => setRole(r)} title={ADMIN_ROLE_LABEL[r]} description={ROLE_INFO[r].body} />
            ))}
          </div>
        </fieldset>
        {role === 'mentor' && <p className="text-caption text-ink-3">After they join, assign students to them from this page or from Students.</p>}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ change role */

function MoveStudentsField({ member, mentors, value, onChange }: { member: MemberRow; mentors: MemberRow[]; value: string; onChange: (v: string) => void }) {
  const others = mentors.filter((m) => m.id !== member.id)
  return (
    <Field label={`Move ${first(member.name)}'s ${plural(member.students, 'student')} to`} hint={member.waiting ? `${plural(member.waiting, 'plan')} waiting for review move with them.` : 'Their future plans go to the new mentor.'}>
      {(id, desc) => (
        <Select id={id} aria-describedby={desc} value={value} onChange={(e) => onChange(e.target.value)}>
          {others.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {plural(m.students, 'student')} now
            </option>
          ))}
          <option value="">No mentor for now (super admins review)</option>
        </Select>
      )}
    </Field>
  )
}

const leastBusy = (mentors: MemberRow[], except: string) => [...mentors].filter((m) => m.id !== except).sort((a, b) => a.students - b.students)[0]?.id ?? ''

function RoleModal({ member, mentors, onClose }: { member: MemberRow | null; mentors: MemberRow[]; onClose: () => void }) {
  const { user } = useAdmin()
  const [role, setRole] = useState<AdminRole>('mentor')
  const [moveTo, setMoveTo] = useState('')

  useEffect(() => {
    if (!member) return
    setRole(member.role)
    setMoveTo(leastBusy(mentors, member.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member?.id])

  if (!member) return null
  const needsMove = member.role === 'mentor' && role !== 'mentor' && member.students > 0

  const save = () => {
    changeRole(member.id, role, needsMove ? moveTo || null : null, user.id)
    toast.success(`${first(member.name)} is now ${role === 'super_admin' ? 'a super admin' : `a ${ADMIN_ROLE_LABEL[role].toLowerCase()}`}`, {
      description: needsMove ? `${plural(member.students, 'student')} moved to ${mentors.find((m) => m.id === moveTo)?.name ?? 'no mentor'}.` : 'They see their new screens the next time a page loads.',
    })
    onClose()
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Change ${first(member.name)}'s role`}
      description="They see the screens for the new role the next time a page loads. We let them know in the app."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<UserCog />} onClick={save} disabled={role === member.role}>
            Save role
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="sr-only">Role</legend>
          <div className="space-y-2">
            {ROLES.map((r) => (
              <RadioCard
                key={r}
                name="member-role"
                checked={role === r}
                onChange={() => setRole(r)}
                title={ADMIN_ROLE_LABEL[r]}
                description={ROLE_INFO[r].body}
                aside={r === member.role ? <Badge tone="neutral">Now</Badge> : undefined}
              />
            ))}
          </div>
        </fieldset>
        {needsMove && <MoveStudentsField member={member} mentors={mentors} value={moveTo} onChange={setMoveTo} />}
        {role === 'super_admin' && role !== member.role && (
          <Banner tone="warning" title="Full access">
            Super admins can change prices, refund payments and add or remove people from the team.
          </Banner>
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ deactivate / remove */

function OffboardModal({ value, mentors, onClose, onDone }: { value: { member: MemberRow; mode: 'deactivate' | 'remove' } | null; mentors: MemberRow[]; onClose: () => void; onDone: (id: string, mode: 'deactivate' | 'remove') => void }) {
  const { user } = useAdmin()
  const [moveTo, setMoveTo] = useState('')
  useEffect(() => {
    if (value) setMoveTo(leastBusy(mentors, value.member.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.member.id, value?.mode])

  if (!value) return null
  const { member, mode } = value
  const remove = mode === 'remove'
  const needsMove = member.role === 'mentor' && member.students > 0

  const confirm = () => {
    offboardMember(member.id, mode, needsMove ? moveTo || null : null, user.id)
    toast.success(remove ? `${member.name} is off the team` : `${member.name} is deactivated`, {
      description: needsMove ? `${plural(member.students, 'student')} moved to ${mentors.find((m) => m.id === moveTo)?.name ?? 'no mentor'}.` : remove ? 'Their past actions stay in the activity log.' : 'Reactivate them any time from this page.',
    })
    onDone(member.id, mode)
    onClose()
  }

  return (
    <Modal
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={remove ? `Remove ${member.name} from the team?` : `Deactivate ${member.name}?`}
      description={
        remove
          ? 'They lose access to the admin console and leave this list. Their past actions stay in the activity log. To bring them back, send a new invite.'
          : 'They cannot sign in until you reactivate them. Nothing they did is lost.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" leftIcon={remove ? <UserX /> : <UserMinus />} onClick={confirm}>
            {remove ? 'Remove from team' : 'Deactivate'}
          </Button>
        </>
      }
    >
      {needsMove && <MoveStudentsField member={member} mentors={mentors} value={moveTo} onChange={setMoveTo} />}
    </Modal>
  )
}

/* ------------------------------------------------------------------ assign students to a mentor */

interface PickRow {
  id: string
  name: string
  exam: ExamId
  classLevel: ClassLevel
  mentorName?: string
}

function AssignStudentsModal({ mentor, onClose }: { mentor: MemberRow | null; onClose: () => void }) {
  const { user } = useAdmin()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'none' | 'all'>('none')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [picked, setPicked] = useState<string[]>([])

  useEffect(() => {
    if (!mentor) return
    setQ('')
    setShow('none')
    setExam('all')
    setPicked([])
  }, [mentor])

  const id = mentor?.id
  const pool: PickRow[] = useDb(
    (d) =>
      id
        ? d.students
            .filter((s) => s.mentorId !== id && d.users.find((u) => u.id === s.userId)?.status === 'active')
            .map((s) => ({ id: s.userId, name: d.users.find((u) => u.id === s.userId)?.name ?? '', exam: s.exam, classLevel: s.classLevel, mentorName: s.mentorId ? d.users.find((u) => u.id === s.mentorId)?.name : undefined }))
            .sort((a, b) => Number(!!a.mentorName) - Number(!!b.mentorName) || a.name.localeCompare(b.name))
        : [],
    [id],
  )
  const noneCount = pool.filter((p) => !p.mentorName).length
  // When everyone already has a mentor, start on All students instead of an empty list.
  const view = noneCount ? show : 'all'
  const s = q.trim().toLowerCase()
  const rows = pool.filter((p) => (view === 'all' || !p.mentorName) && (exam === 'all' || p.exam === exam) && (!s || p.name.toLowerCase().includes(s)))
  const allPicked = rows.length > 0 && rows.every((r) => picked.includes(r.id))
  const moving = pool.filter((p) => picked.includes(p.id) && p.mentorName).length

  if (!mentor) return null

  const save = () => {
    assignMentor(picked, mentor.id, user.id)
    toast.success(`${plural(picked.length, 'student')} assigned to ${mentor.name}`, { description: 'Their next plans go to this mentor for review.' })
    onClose()
  }

  return (
    <Modal
      open
      size="lg"
      onOpenChange={(o) => !o && onClose()}
      title={`Assign students to ${mentor.name}`}
      description={`${first(mentor.name)} has ${plural(mentor.students, 'student')} now. New plans for the students you pick go to ${first(mentor.name)} for review.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<GraduationCap />} onClick={save} disabled={!picked.length}>
            {picked.length ? `Assign ${plural(picked.length, 'student')}` : 'Assign students'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput size="sm" className="w-56" placeholder="Search students" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
          <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...(['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
          <ChipGroup
            label="Show"
            value={view}
            onChange={setShow}
            options={[
              { value: 'none', label: 'Without a mentor', count: noneCount },
              { value: 'all', label: 'All students', count: pool.length },
            ]}
          />
        </div>
        {rows.length ? (
          <div className="rounded-card border border-line">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-3 py-2">
              <Checkbox
                checked={allPicked}
                onChange={() => setPicked(allPicked ? picked.filter((p) => !rows.some((r) => r.id === p)) : [...new Set([...picked, ...rows.map((r) => r.id)])])}
                label={<span className="font-medium">Select all {rows.length}</span>}
              />
              {picked.length > 0 && <span className="text-caption text-ink-3 tabular">{picked.length} picked</span>}
            </div>
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {rows.map((r) => (
                <li key={r.id} className="px-3 py-2.5">
                  <Checkbox
                    checked={picked.includes(r.id)}
                    onChange={() => setPicked(picked.includes(r.id) ? picked.filter((p) => p !== r.id) : [...picked, r.id])}
                    label={<span className="font-semibold">{r.name}</span>}
                    description={`Class ${r.classLevel} · ${EXAM_META[r.exam].name}${r.mentorName ? ` · now with ${r.mentorName}` : ' · no mentor'}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyState compact icon={<GraduationCap />} title={view === 'none' && !s && exam === 'all' ? 'Every student has a mentor' : 'No students match'} body={view === 'none' ? 'Switch to All students to move someone from another mentor.' : 'Try a different name or exam.'} />
        )}
        {moving > 0 && (
          <Banner tone="info">
            {plural(moving, 'student')} will move from {moving === 1 ? 'their' : 'their current'} mentor to {first(mentor.name)}, along with any plan waiting for review.
          </Banner>
        )}
      </div>
    </Modal>
  )
}
