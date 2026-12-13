import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ExternalLink, GraduationCap, KeyRound, UserCheck, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ExamId, SubscriptionStatus } from '@/data/types'
import { EXAM_META } from '@/data/types'
import { MasteryBar } from '@/components/common/mastery'
import { SubscriptionBadge } from '@/components/common/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/feedback'
import { Field, SearchInput, Select } from '@/components/ui/field'
import { Avatar, ChipGroup } from '@/components/ui/misc'
import { Modal } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, initialsOf } from '@/lib/utils'
import { mentors, studentRows, type StudentRow } from '../data'
import { AdminHeader, ConfirmDialog, ExportButton, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import { assignMentor, attentionOf, resetPassword, setActive } from './actions'

type View = 'all' | 'attention' | 'expiring' | 'inactive'

interface Row extends StudentRow {
  idle: number
  missed: boolean
  needs: boolean
}

/** AD-13 Students. Mentors see only the students assigned to them. */
export default function StudentsPage() {
  usePageMeta({ title: 'Students', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user, isMentor, isSuper } = useAdmin()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'all'
  const [q, setQ] = useState('')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [cls, setCls] = useState<'all' | '11' | '12'>('all')
  const [sub, setSub] = useState<'all' | SubscriptionStatus>('all')
  const [mentor, setMentor] = useState(params.get('mentor') ?? 'all')
  const [selected, setSelected] = useState<string[]>([])
  const [assign, setAssign] = useState<string[] | null>(null)
  const [deactivate, setDeactivate] = useState<string[] | null>(null)
  const [reset, setReset] = useState<Row | null>(null)

  const idleDays = useDb((d) => d.settings?.inactiveAfterDays ?? 3)
  const all: Row[] = useDb((d) => studentRows(d, { mentorId: isMentor ? user.id : undefined }).map((r) => ({ ...r, ...attentionOf(d, r.id) })), [isMentor, user.id])
  const mentorList = useDb((d) => mentors(d).map((m) => ({ id: m.id, name: m.name, count: d.students.filter((s) => s.mentorId === m.id).length })))

  const inView = (r: Row, v: View) => (v === 'all' ? r.status === 'active' : v === 'attention' ? r.status === 'active' && r.needs : v === 'expiring' ? r.sub.status === 'expiring' || r.sub.status === 'expired' : r.status !== 'active')
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return all
      .filter((r) => inView(r, view))
      .filter((r) => exam === 'all' || r.exam === exam)
      .filter((r) => cls === 'all' || String(r.classLevel) === cls)
      .filter((r) => sub === 'all' || r.sub.status === sub)
      .filter((r) => mentor === 'all' || (mentor === 'none' ? !r.mentorId : r.mentorId === mentor))
      .filter((r) => !s || r.name.toLowerCase().includes(s) || r.email?.toLowerCase().includes(s) || r.mobile?.includes(s) || r.city?.toLowerCase().includes(s))
      .sort((a, b) => Number(b.needs) - Number(a.needs) || b.idle - a.idle || a.name.localeCompare(b.name))
  }, [all, view, exam, cls, sub, mentor, q])

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'Student',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-semibold">
              {r.name}
              {r.status !== 'active' && <Badge tone="neutral">Deactivated</Badge>}
            </p>
            <p className="truncate text-caption text-ink-3">{r.city ?? r.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'exam',
      header: 'Class · Exam',
      sortValue: (r) => `${r.exam}${r.classLevel}`,
      cell: (r) => (
        <span className="whitespace-nowrap text-sm">
          {r.classLevel} · {EXAM_META[r.exam].name}
        </span>
      ),
    },
    { key: 'sub', header: 'Subscription', sortValue: (r) => r.sub.daysLeft ?? -1, cell: (r) => <SubscriptionBadge status={r.sub.status} daysLeft={r.sub.daysLeft} /> },
    { key: 'mastery', header: 'Mastery', sortValue: (r) => r.mastery ?? -1, cell: (r) => <MasteryBar value={r.mastery} className="w-28" /> },
    {
      key: 'active',
      header: 'Last studied',
      sortValue: (r) => r.lastActiveAt ?? '',
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className={cn(r.idle >= 3 ? 'font-semibold text-warning-text' : 'text-ink-2')}>{r.lastActiveAt ? formatRelative(r.lastActiveAt) : 'Never'}</p>
          {r.missed && <p className="text-caption font-semibold text-danger-text">Missed a weekly test</p>}
        </div>
      ),
    },
    ...(!isMentor
      ? [
          {
            key: 'mentor',
            header: 'Mentor',
            sortValue: (r: Row) => r.mentorName ?? '',
            cell: (r: Row) => (r.mentorName ? <span className="whitespace-nowrap text-sm">{r.mentorName}</span> : <Badge tone="warning">No mentor</Badge>),
          },
        ]
      : []),
    {
      key: 'parent',
      header: 'Parent',
      optional: true,
      sortValue: (r) => r.parentName ?? r.invite ?? '',
      cell: (r) =>
        r.parentName ? (
          <span className="whitespace-nowrap text-sm">{r.parentName}</span>
        ) : r.invite === 'pending' ? (
          <Badge tone="info">Invite sent</Badge>
        ) : r.invite === 'expired' ? (
          <Badge tone="warning">Invite expired</Badge>
        ) : (
          <span className="text-sm text-ink-3">Not linked</span>
        ),
    },
    { key: 'joined', header: 'Joined', optional: true, sortValue: (r) => r.createdAt, cell: (r) => <span className="tabular whitespace-nowrap text-sm text-ink-2">{formatDate(r.createdAt)}</span> },
    { key: 'email', header: 'Email', optional: true, cell: (r) => <span className="text-sm">{r.email}</span> },
    { key: 'mobile', header: 'Mobile', optional: true, cell: (r) => <span className="tabular text-sm">{r.mobile}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'Open student', icon: <ExternalLink />, onSelect: () => navigate(`/admin/students/${r.id}`) },
            { label: 'Send password reset link', icon: <KeyRound />, onSelect: () => setReset(r) },
            ...(isSuper ? [{ label: r.mentorId ? 'Change mentor' : 'Assign mentor', icon: <UserCheck />, onSelect: () => setAssign([r.id]) }] : []),
            ...(isSuper
              ? [
                  r.status === 'active'
                    ? { label: 'Deactivate account', icon: <UserMinus />, onSelect: () => setDeactivate([r.id]), danger: true, separatorBefore: true }
                    : {
                        label: 'Reactivate account',
                        icon: <UserPlus />,
                        separatorBefore: true,
                        onSelect: () => {
                          setActive([r.id], true, user.id)
                          toast.success(`${r.name} can sign in again`)
                        },
                      },
                ]
              : []),
          ]}
        />
      ),
    },
  ]

  const count = (v: View) => all.filter((r) => inView(r, v)).length

  return (
    <div>
      <AdminHeader
        title={isMentor ? 'My students' : 'Students'}
        subtitle={isMentor ? 'Students assigned to you. Their new plans come to your review queue.' : `${all.filter((r) => r.status === 'active').length} active students across JEE Main, NEET-UG and MHT-CET.`}
        actions={
          <ExportButton
            label="Export"
            disabled={!rows.length}
            onClick={() =>
              exportCsv(
                'students',
                rows.map((r) => ({ name: r.name, email: r.email, mobile: r.mobile, class: r.classLevel, exam: r.examName, city: r.city, subscription: r.sub.status, expires: r.sub.expiresAt ? formatDate(r.sub.expiresAt) : '', mastery: r.mastery == null ? '' : Math.round(r.mastery * 100), last_active: r.lastActiveAt ? formatDate(r.lastActiveAt) : '', mentor: r.mentorName, parent: r.parentName ?? r.invite ?? '' })),
              )
            }
          />
        }
      />
      <ChipGroup
        label="View"
        className="mb-4"
        value={view}
        onChange={(v) => {
          setSelected([])
          setParams(v === 'all' ? {} : { view: v }, { replace: true })
        }}
        options={[
          { value: 'all', label: 'Active', count: count('all') },
          { value: 'attention', label: 'Need attention', count: count('attention') },
          { value: 'expiring', label: 'Ending or ended', count: count('expiring') },
          { value: 'inactive', label: 'Deactivated', count: count('inactive') },
        ]}
      />
      {view === 'attention' && <p className="-mt-1 mb-4 text-sm text-ink-3">No study for {idleDays} days or more, or a weekly test missed in the last two weeks. Longest idle first.</p>}

      <DataTable
        caption="Students"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => navigate(`/admin/students/${r.id}`)}
        selectable={isSuper}
        selected={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" leftIcon={<UserCheck />} onClick={() => setAssign(ids)}>
              Assign mentor
            </Button>
            <ExportButton label="Export selected" onClick={() => exportCsv('students-selected', rows.filter((r) => ids.includes(r.id)).map((r) => ({ name: r.name, email: r.email, mobile: r.mobile, exam: r.examName, class: r.classLevel })))} />
            {view !== 'inactive' && (
              <Button size="sm" variant="danger" leftIcon={<UserMinus />} onClick={() => setDeactivate(ids)}>
                Deactivate
              </Button>
            )}
          </div>
        )}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput size="sm" className="w-64" placeholder="Search name, email, mobile or city" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
            <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...(['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
            <FilterSelect label="Class" value={cls} onChange={setCls} options={[{ value: 'all', label: 'Class 11 and 12' }, { value: '11', label: 'Class 11' }, { value: '12', label: 'Class 12' }]} />
            <FilterSelect label="Subscription" value={sub} onChange={setSub} options={[{ value: 'all', label: 'Any subscription' }, { value: 'active', label: 'Active' }, { value: 'expiring', label: 'Ending this week' }, { value: 'expired', label: 'Expired' }, { value: 'none', label: 'No plan' }]} />
            {!isMentor && <FilterSelect label="Mentor" value={mentor} onChange={setMentor} options={[{ value: 'all', label: 'Any mentor' }, ...mentorList.map((m) => ({ value: m.id, label: m.name })), { value: 'none', label: 'No mentor' }]} />}
          </div>
        }
        empty={<EmptyState icon={<GraduationCap />} title={view === 'attention' ? 'Everyone is on track' : 'No students match'} body={view === 'attention' ? 'Every student studied in the last three days and took their weekly tests.' : 'Try a different search or filter.'} compact />}
      />

      {assign && <AssignMentorModal ids={assign} mentors={mentorList} current={assign.length === 1 ? all.find((r) => r.id === assign[0])?.mentorId : undefined} onClose={() => setAssign(null)} onDone={() => setSelected([])} />}
      <ConfirmDialog
        open={!!deactivate}
        onOpenChange={(o) => !o && setDeactivate(null)}
        title={deactivate && deactivate.length > 1 ? `Deactivate ${deactivate.length} accounts?` : `Deactivate ${all.find((r) => r.id === deactivate?.[0])?.name ?? 'this account'}?`}
        body="They are signed out and cannot sign in. Their progress, tests and payments are kept, and you can reactivate the account later."
        confirmLabel="Deactivate"
        danger
        onConfirm={() => {
          if (!deactivate) return
          setActive(deactivate, false, user.id)
          setSelected([])
          toast.success(deactivate.length === 1 ? 'Account deactivated' : `${deactivate.length} accounts deactivated`)
        }}
      />
      <ConfirmDialog
        open={!!reset}
        onOpenChange={(o) => !o && setReset(null)}
        title="Send a password reset link?"
        body={reset ? `${reset.name} gets a link to set a new password. Their current password keeps working until they change it.` : undefined}
        confirmLabel="Send link"
        onConfirm={() => {
          if (!reset) return
          const to = resetPassword(reset.id, user.id)
          toast.success('Reset link sent', { description: to ? `Sent to ${to}.` : undefined })
        }}
      />
    </div>
  )
}

export function AssignMentorModal({ ids, mentors, current, onClose, onDone }: { ids: string[]; mentors: { id: string; name: string; count: number }[]; current?: string; onClose: () => void; onDone?: () => void }) {
  const { user } = useAdmin()
  const [mentor, setMentor] = useState(current ?? '')
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={ids.length === 1 ? 'Assign a mentor' : `Assign a mentor to ${ids.length} students`}
      description="The mentor reviews their new plans every week and sees them in My students."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!mentor || mentor === current}
            onClick={() => {
              assignMentor(ids, mentor, user.id)
              toast.success('Mentor assigned', { description: `${mentors.find((m) => m.id === mentor)?.name} now reviews ${ids.length === 1 ? 'this student' : `these ${ids.length} students`}.` })
              onDone?.()
              onClose()
            }}
          >
            Assign
          </Button>
        </>
      }
    >
      <Field label="Mentor">
        {(id) => (
          <Select id={id} value={mentor} onChange={(e) => setMentor(e.target.value)}>
            <option value="">Choose a mentor…</option>
            {mentors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.count} students{m.id === current ? ' (current)' : ''}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </Modal>
  )
}
