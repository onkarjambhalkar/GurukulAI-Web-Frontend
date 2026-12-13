import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BellRing, ExternalLink, KeyRound, Link2Off, Mail, MailX, MessageSquare, RotateCw, Send, UserCheck, UserMinus, UserRound, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ClassLevel, ExamId, SubscriptionInfo } from '@/data/types'
import { EXAM_META } from '@/data/types'
import { subscriptionOf } from '@/data/services/students'
import { SubscriptionBadge } from '@/components/common/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { Avatar, StatTile } from '@/components/ui/misc'
import { Drawer, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { formatDate, formatRelative, maskMobile } from '@/lib/format'
import { initialsOf } from '@/lib/utils'
import { addDays, startOfDay } from '../data'
import { AdminHeader, ConfirmDialog, ExportButton, Fact, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import { INVITE_DAYS, cancelInvite, inviteExpiry, nudgeAddParent, resendInvite, resetPassword, setActive, unlinkParent } from './actions'

interface Child {
  id: string
  name: string
  exam: ExamId
  classLevel: ClassLevel
  sub: SubscriptionInfo
  lastScore: number | null
}

interface ParentRow {
  id: string
  name: string
  email?: string
  mobile?: string
  status: 'active' | 'inactive' | 'locked'
  createdAt: string
  lastActiveAt?: string
  notify: { email: boolean; sms: boolean }
  children: Child[]
}

interface InviteRow {
  studentId: string
  studentName: string
  exam: ExamId
  name: string
  mobile: string
  email?: string
  status: 'pending' | 'expired'
  sentAt: string
  expiresAt: Date
}

interface LoneRow {
  studentId: string
  name: string
  exam: ExamId
  classLevel: ClassLevel
  createdAt: string
  lastActiveAt?: string
  askedAt?: string
}

type Tab = 'linked' | 'invites' | 'none'
const EXAMS: ExamId[] = ['JEE', 'NEET', 'CET']
const phone = (m?: string) => (m ? `+91 ${m.slice(0, 5)} ${m.slice(5)}` : '—')

/** AD-15 Parents: linked parents, invites waiting for a parent, and students who have not added one. */
export default function ParentsPage() {
  usePageMeta({ title: 'Parents', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'linked'
  const [q, setQ] = useState('')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [inviteState, setInviteState] = useState<'all' | 'pending' | 'expired'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [unlink, setUnlink] = useState<{ parent: ParentRow; child: Child } | null>(null)
  const [deactivate, setDeactivate] = useState<ParentRow | null>(null)
  const [cancel, setCancel] = useState<InviteRow | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  const data = useDb((d) => {
    const today = startOfDay()
    const nameOf = (id: string) => d.users.find((u) => u.id === id)?.name ?? ''
    const parents: ParentRow[] = d.parents.map((p) => {
      const u = d.users.find((x) => x.id === p.userId)!
      return {
        id: p.userId,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        status: u.status,
        createdAt: u.createdAt,
        lastActiveAt: u.lastActiveAt,
        notify: p.notify,
        children: p.childIds.map((cid) => {
          const s = d.students.find((x) => x.userId === cid)!
          const scores = d.weeklyScores.filter((w) => w.studentId === cid && !w.missed).sort((a, b) => b.date.localeCompare(a.date))
          const last = scores[0] ? scores.filter((w) => w.date.slice(0, 10) === scores[0].date.slice(0, 10)) : []
          return {
            id: cid,
            name: nameOf(cid),
            exam: s.exam,
            classLevel: s.classLevel,
            sub: subscriptionOf(d, cid),
            lastScore: last.length ? Math.round(last.reduce((t, w) => t + (w.score / w.max) * 100, 0) / last.length) : null,
          }
        }),
      }
    })
    const invites: InviteRow[] = d.students
      .filter((s) => !s.parentId && s.parentInvite && s.parentInvite.status !== 'accepted')
      .map((s) => {
        const inv = s.parentInvite!
        const expiresAt = inviteExpiry(inv.sentAt)
        return {
          studentId: s.userId,
          studentName: nameOf(s.userId),
          exam: s.exam,
          name: inv.name,
          mobile: inv.mobile,
          email: inv.email,
          status: inv.status === 'pending' && expiresAt > new Date() ? 'pending' : 'expired',
          sentAt: inv.sentAt,
          expiresAt,
        } satisfies InviteRow
      })
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    const lone: LoneRow[] = d.students
      .filter((s) => !s.parentId && !s.parentInvite && d.users.find((u) => u.id === s.userId)?.status === 'active')
      .map((s) => {
        const u = d.users.find((x) => x.id === s.userId)!
        const asked = d.notifications.find((n) => n.userId === s.userId && n.type === 'parent_alert' && n.title === 'Add a parent')
        return { studentId: s.userId, name: u.name, exam: s.exam, classLevel: s.classLevel, createdAt: u.createdAt, lastActiveAt: u.lastActiveAt, askedAt: asked?.at }
      })
    const weekAgo = addDays(today, -7)
    return { parents, invites, lone, activeWeek: parents.filter((p) => p.lastActiveAt && new Date(p.lastActiveAt) >= weekAgo).length }
  })

  const setTab = (t: string) => {
    setSelected([])
    setParams(t === 'linked' ? {} : { tab: t }, { replace: true })
  }

  const s = q.trim().toLowerCase()
  const parents = useMemo(
    () =>
      data.parents
        .filter((p) => exam === 'all' || p.children.some((c) => c.exam === exam))
        .filter((p) => !s || p.name.toLowerCase().includes(s) || p.mobile?.includes(s) || p.email?.toLowerCase().includes(s) || p.children.some((c) => c.name.toLowerCase().includes(s)))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data.parents, exam, s],
  )
  const invites = data.invites
    .filter((i) => inviteState === 'all' || i.status === inviteState)
    .filter((i) => exam === 'all' || i.exam === exam)
    .filter((i) => !s || i.name.toLowerCase().includes(s) || i.studentName.toLowerCase().includes(s) || i.mobile.includes(s))
  const lone = data.lone.filter((l) => (exam === 'all' || l.exam === exam) && (!s || l.name.toLowerCase().includes(s)))
  const pending = data.invites.filter((i) => i.status === 'pending')
  const soon = pending.filter((i) => i.expiresAt.getTime() - Date.now() < 2 * 86400000)
  const openParent = data.parents.find((p) => p.id === open) ?? null

  const resend = (i: InviteRow) => {
    resendInvite(i.studentId, user.id)
    toast.success(`Invite sent again to ${i.name}`, { description: `By SMS to ${maskMobile(i.mobile)}. It works for ${INVITE_DAYS} days.` })
  }
  const askToAdd = (ids: string[]) => {
    nudgeAddParent(ids, user.id)
    toast.success(ids.length === 1 ? 'Reminder sent' : `Reminder sent to ${ids.length} students`, { description: 'They can add a parent from Settings.' })
    setSelected([])
  }
  const reset = (p: ParentRow) => {
    const to = resetPassword(p.id, user.id)
    toast.success('Reset link sent', { description: to ? `To ${to}.` : undefined })
  }

  const parentColumns: Column<ParentRow>[] = [
    {
      key: 'name',
      header: 'Parent',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-semibold">
              {r.name}
              {r.status !== 'active' && <Badge tone="neutral">Deactivated</Badge>}
            </p>
            <p className="tabular truncate text-caption text-ink-3">{phone(r.mobile)}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'children',
      header: 'Linked children',
      sortValue: (r) => r.children[0]?.name ?? '',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {r.children.map((c) => (
            <Link
              key={c.id}
              to={`/admin/students/${c.id}?tab=parent`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card pl-1 pr-2.5 text-sm font-medium text-ink hover:border-primary-300 hover:text-primary-700"
            >
              <span className="flex size-5 items-center justify-center rounded-full bg-primary-50 text-[10px] font-bold text-primary-700">{initialsOf(c.name)}</span>
              {c.name}
              <span className="text-caption text-ink-3">{c.exam}</span>
            </Link>
          ))}
        </div>
      ),
    },
    {
      key: 'sub',
      header: "Child's plan",
      sortValue: (r) => r.children[0]?.sub.daysLeft ?? -1,
      cell: (r) => (r.children[0] ? <SubscriptionBadge status={r.children[0].sub.status} daysLeft={r.children[0].sub.daysLeft} /> : <span className="text-ink-3">—</span>),
    },
    {
      key: 'notify',
      header: 'Gets updates by',
      cell: (r) => (
        <div className="flex gap-1.5">
          {r.notify.sms && (
            <Badge tone="neutral" icon={<MessageSquare aria-hidden />}>
              SMS
            </Badge>
          )}
          {r.notify.email && (
            <Badge tone="neutral" icon={<Mail aria-hidden />}>
              Email
            </Badge>
          )}
          {!r.notify.sms && !r.notify.email && (
            <Badge tone="warning" icon={<MailX aria-hidden />}>
              Off
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'active',
      header: 'Last seen',
      sortValue: (r) => r.lastActiveAt ?? '',
      cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{r.lastActiveAt ? formatRelative(r.lastActiveAt) : 'Never'}</span>,
    },
    { key: 'joined', header: 'Joined', optional: true, sortValue: (r) => r.createdAt, cell: (r) => <span className="whitespace-nowrap text-sm">{formatDate(r.createdAt)}</span> },
    { key: 'email', header: 'Email', optional: true, cell: (r) => <span className="text-sm">{r.email ?? '—'}</span> },
    {
      key: 'menu',
      header: <span className="sr-only">Actions</span>,
      className: 'w-12',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'View details', icon: <UserRound />, onSelect: () => setOpen(r.id) },
            { label: 'Send password reset', icon: <KeyRound />, onSelect: () => reset(r) },
            ...r.children.map((c) => ({ label: `Unlink from ${c.name.split(' ')[0]}`, icon: <Link2Off />, onSelect: () => setUnlink({ parent: r, child: c }), separatorBefore: true })),
            r.status === 'active'
              ? { label: 'Deactivate account', icon: <UserMinus />, danger: true, onSelect: () => setDeactivate(r), separatorBefore: true }
              : { label: 'Reactivate account', icon: <UserCheck />, onSelect: () => (setActive([r.id], true, user.id), toast.success(`${r.name} can sign in again`)), separatorBefore: true },
          ]}
        />
      ),
    },
  ]

  const inviteColumns: Column<InviteRow>[] = [
    {
      key: 'name',
      header: 'Invited parent',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.name}</p>
          <p className="tabular truncate text-caption text-ink-3">{phone(r.mobile)}</p>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Invited by',
      sortValue: (r) => r.studentName,
      cell: (r) => (
        <Link to={`/admin/students/${r.studentId}?tab=parent`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap font-medium text-ink hover:text-primary-700 hover:underline">
          {r.studentName}
          <span className="ml-1.5 text-caption text-ink-3">{EXAM_META[r.exam].name}</span>
        </Link>
      ),
    },
    { key: 'sent', header: 'Sent', sortValue: (r) => r.sentAt, cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{formatRelative(r.sentAt)}</span> },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      cell: (r) =>
        r.status === 'pending' ? (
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
          <Button size="sm" variant={r.status === 'expired' ? 'primary' : 'secondary'} leftIcon={<RotateCw />} onClick={(e) => (e.stopPropagation(), resend(r))}>
            Resend
          </Button>
          <RowMenu
            actions={[
              { label: 'Open student', icon: <ExternalLink />, onSelect: () => navigate(`/admin/students/${r.studentId}?tab=parent`) },
              { label: 'Cancel invite', icon: <X />, danger: true, onSelect: () => setCancel(r), separatorBefore: true },
            ]}
          />
        </div>
      ),
    },
  ]

  const loneColumns: Column<LoneRow>[] = [
    {
      key: 'name',
      header: 'Student',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.name}</p>
            <p className="truncate text-caption text-ink-3">
              Class {r.classLevel} · {EXAM_META[r.exam].name}
            </p>
          </div>
        </div>
      ),
    },
    { key: 'joined', header: 'Joined', sortValue: (r) => r.createdAt, cell: (r) => <span className="whitespace-nowrap text-sm">{formatDate(r.createdAt)}</span> },
    { key: 'active', header: 'Last studied', sortValue: (r) => r.lastActiveAt ?? '', cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{r.lastActiveAt ? formatRelative(r.lastActiveAt) : 'Never'}</span> },
    {
      key: 'asked',
      header: 'Asked to add one',
      sortValue: (r) => r.askedAt ?? '',
      cell: (r) => (r.askedAt ? <span className="whitespace-nowrap text-sm text-ink-2">{formatRelative(r.askedAt)}</span> : <span className="text-sm text-ink-3">Not yet</span>),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <Button size="sm" variant="secondary" leftIcon={<BellRing />} onClick={(e) => (e.stopPropagation(), askToAdd([r.studentId]))}>
          Remind
        </Button>
      ),
    },
  ]

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput size="sm" className="w-64" placeholder={tab === 'none' ? 'Search students' : 'Search parent, child or mobile'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...EXAMS.map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
      {tab === 'invites' && (
        <FilterSelect
          label="Invite status"
          value={inviteState}
          onChange={setInviteState}
          options={[
            { value: 'all', label: 'Waiting and expired' },
            { value: 'pending', label: 'Waiting' },
            { value: 'expired', label: 'Expired' },
          ]}
        />
      )}
    </div>
  )

  const exportRows = () => {
    if (tab === 'linked')
      exportCsv('parents', parents.map((p) => ({ Parent: p.name, Mobile: p.mobile, Email: p.email, Children: p.children.map((c) => c.name).join('; '), SMS: p.notify.sms ? 'Yes' : 'No', Email_updates: p.notify.email ? 'Yes' : 'No', 'Last seen': p.lastActiveAt ? formatDate(p.lastActiveAt) : '' })))
    else if (tab === 'invites') exportCsv('parent-invites', invites.map((i) => ({ Parent: i.name, Mobile: i.mobile, Student: i.studentName, Sent: formatDate(i.sentAt), Status: i.status === 'pending' ? 'Waiting' : 'Expired' })))
    else exportCsv('students-without-parent', lone.map((l) => ({ Student: l.name, Exam: EXAM_META[l.exam].name, Class: l.classLevel, Joined: formatDate(l.createdAt) })))
  }

  return (
    <div>
      <AdminHeader
        title="Parents"
        subtitle="Parents follow their child's plan and weekly results. A student adds a parent with their mobile number; the parent joins from the SMS invite."
        actions={<ExportButton onClick={exportRows} />}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Linked parents" value={data.parents.length} icon={<Users />} delta={`${data.activeWeek} opened the app this week`} />
        <StatTile label="Invites waiting" value={pending.length} icon={<Send />} delta={soon.length ? `${soon.length} expire in the next 2 days` : `Each works for ${INVITE_DAYS} days`} />
        <StatTile label="Expired invites" value={data.invites.length - pending.length} icon={<MailX />} delta="Resend to try again" />
        <StatTile label="Students with no parent" value={data.lone.length} icon={<UserRound />} delta="No invite sent yet" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="linked" count={data.parents.length}>
            Linked parents
          </TabsTrigger>
          <TabsTrigger value="invites" count={data.invites.length}>
            Invites
          </TabsTrigger>
          <TabsTrigger value="none" count={data.lone.length}>
            No parent yet
          </TabsTrigger>
        </TabsList>
        <TabsContent value="linked">
          <DataTable
            caption="Linked parents"
            columns={parentColumns}
            rows={parents}
            rowKey={(r) => r.id}
            onRowClick={(r) => setOpen(r.id)}
            toolbar={toolbar}
            empty={<EmptyState compact icon={<Users />} title="No parents match" body="Try a different search or exam." />}
          />
        </TabsContent>
        <TabsContent value="invites">
          <DataTable
            caption="Parent invites"
            columns={inviteColumns}
            rows={invites}
            rowKey={(r) => r.studentId}
            onRowClick={(r) => navigate(`/admin/students/${r.studentId}?tab=parent`)}
            toolbar={toolbar}
            empty={<EmptyState compact icon={<Send />} title="No open invites" body="Every invite has been accepted, or none match these filters." />}
          />
        </TabsContent>
        <TabsContent value="none">
          <DataTable
            caption="Students without a parent"
            columns={loneColumns}
            rows={lone}
            rowKey={(r) => r.studentId}
            onRowClick={(r) => navigate(`/admin/students/${r.studentId}?tab=parent`)}
            selectable
            selected={selected}
            onSelectedChange={setSelected}
            bulkActions={(ids) => (
              <Button size="sm" leftIcon={<BellRing />} onClick={() => askToAdd(ids)}>
                Remind to add a parent ({ids.length})
              </Button>
            )}
            toolbar={toolbar}
            empty={<EmptyState compact icon={<UserCheck />} title="Every student has a parent or an invite" body="Nothing to follow up here." />}
          />
        </TabsContent>
      </Tabs>

      <ParentDrawer parent={openParent} onClose={() => setOpen(null)} onReset={reset} onUnlink={(c) => openParent && setUnlink({ parent: openParent, child: c })} onDeactivate={() => openParent && setDeactivate(openParent)} onReactivate={() => openParent && (setActive([openParent.id], true, user.id), toast.success(`${openParent.name} can sign in again`))} />

      <ConfirmDialog
        open={!!unlink}
        onOpenChange={(o) => !o && setUnlink(null)}
        title={unlink ? `Unlink ${unlink.parent.name} from ${unlink.child.name}?` : ''}
        body={unlink ? `${unlink.parent.name.split(' ')[0]} stops getting ${unlink.child.name.split(' ')[0]}'s weekly reports and alerts, and loses access to their results. ${unlink.child.name.split(' ')[0]} can invite a parent again from Settings.` : ''}
        confirmLabel="Unlink"
        danger
        onConfirm={() => {
          if (!unlink) return
          unlinkParent(unlink.child.id, user.id)
          toast.success('Parent unlinked', { description: `${unlink.parent.name} was told by SMS.` })
          if (unlink.parent.children.length === 1) setOpen(null)
          setUnlink(null)
        }}
      />
      <ConfirmDialog
        open={!!deactivate}
        onOpenChange={(o) => !o && setDeactivate(null)}
        title={deactivate ? `Deactivate ${deactivate.name}?` : ''}
        body="They can no longer sign in or get updates. The link to their child stays, so you can reactivate the account later."
        confirmLabel="Deactivate"
        danger
        onConfirm={() => {
          if (!deactivate) return
          setActive([deactivate.id], false, user.id)
          toast.success(`${deactivate.name} is deactivated`)
          setDeactivate(null)
        }}
      />
      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(o) => !o && setCancel(null)}
        title={cancel ? `Cancel the invite to ${cancel.name}?` : ''}
        body={cancel ? `The SMS link stops working. ${cancel.studentName.split(' ')[0]} gets a message and can invite a parent again from Settings.` : ''}
        confirmLabel="Cancel invite"
        danger
        onConfirm={() => {
          if (!cancel) return
          cancelInvite(cancel.studentId, user.id)
          toast.success('Invite cancelled')
          setCancel(null)
        }}
      />
    </div>
  )
}

function ParentDrawer({
  parent,
  onClose,
  onReset,
  onUnlink,
  onDeactivate,
  onReactivate,
}: {
  parent: ParentRow | null
  onClose: () => void
  onReset: (p: ParentRow) => void
  onUnlink: (c: Child) => void
  onDeactivate: () => void
  onReactivate: () => void
}) {
  const sent = useDb((d) => (parent ? d.notifications.filter((n) => n.userId === parent.id).slice(0, 5) : []), [parent?.id])
  return (
    <Drawer
      open={!!parent}
      onOpenChange={(o) => !o && onClose()}
      title={parent?.name ?? ''}
      description={parent ? `Parent since ${formatDate(parent.createdAt, { month: 'long', year: 'numeric' })}` : undefined}
      width="lg"
      footer={
        parent && (
          <>
            {parent.status === 'active' ? (
              <Button variant="secondary" leftIcon={<UserMinus />} onClick={onDeactivate}>
                Deactivate
              </Button>
            ) : (
              <Button variant="secondary" leftIcon={<UserCheck />} onClick={onReactivate}>
                Reactivate
              </Button>
            )}
            <Button leftIcon={<KeyRound />} onClick={() => onReset(parent)}>
              Send password reset
            </Button>
          </>
        )
      }
    >
      {parent && (
        <div className="space-y-6">
          {parent.status !== 'active' && <Badge tone="neutral">Deactivated · cannot sign in</Badge>}
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <Fact label="Mobile" value={<span className="tabular">{phone(parent.mobile)}</span>} />
            <Fact label="Email" value={parent.email ?? 'Not added'} />
            <Fact label="Last seen" value={parent.lastActiveAt ? formatRelative(parent.lastActiveAt) : 'Never'} />
            <Fact
              label="Gets updates by"
              value={[parent.notify.sms && 'SMS', parent.notify.email && 'Email'].filter(Boolean).join(' and ') || <span className="text-warning-text">Turned off</span>}
            />
          </dl>

          <section aria-labelledby="pc-title">
            <h3 id="pc-title" className="mb-2 text-sm font-semibold text-ink">
              Linked {parent.children.length === 1 ? 'child' : 'children'}
            </h3>
            <ul className="space-y-2">
              {parent.children.map((c) => (
                <li key={c.id}>
                  <Card className="flex flex-wrap items-center gap-3 p-3 sm:p-3">
                    <Avatar initials={initialsOf(c.name)} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/admin/students/${c.id}`} className="font-semibold text-ink hover:text-primary-700 hover:underline">
                        {c.name}
                      </Link>
                      <p className="text-caption text-ink-3">
                        Class {c.classLevel} · {EXAM_META[c.exam].name}
                        {c.lastScore != null && ` · Last test average ${c.lastScore}%`}
                      </p>
                    </div>
                    <SubscriptionBadge status={c.sub.status} daysLeft={c.sub.daysLeft} />
                    <Button size="sm" variant="ghost" leftIcon={<Link2Off />} onClick={() => onUnlink(c)}>
                      Unlink
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="pm-title">
            <h3 id="pm-title" className="mb-2 text-sm font-semibold text-ink">
              Recent messages
            </h3>
            {sent.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {sent.map((n) => (
                  <li key={n.id} className="px-3 py-2.5">
                    <p className="flex items-center justify-between gap-3 text-sm font-medium text-ink">
                      <span className="truncate">{n.title}</span>
                      <span className="shrink-0 text-caption font-normal text-ink-3">{formatRelative(n.at)}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-caption text-ink-3">{n.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">No messages yet. Weekly reports go out every Sunday evening.</p>
            )}
          </section>
        </div>
      )}
    </Drawer>
  )
}
