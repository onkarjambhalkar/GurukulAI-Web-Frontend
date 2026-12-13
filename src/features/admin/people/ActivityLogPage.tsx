import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { BookOpen, ClipboardCheck, FileText, History, IndianRupee, LogIn, PlayCircle, ShieldCheck, Target } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ActivityType, AdminRole } from '@/data/types'
import type { AuditArea } from '@/data/services/reports'
import { Badge, type Tone } from '@/components/ui/badge'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { Avatar, ChipGroup } from '@/components/ui/misc'
import { formatDate, formatINR, formatRelative, formatTime } from '@/lib/format'
import { initialsOf } from '@/lib/utils'
import { addDays, startOfDay } from '../data'
import { AdminHeader, ExportButton, FilterSelect, exportCsv } from '../parts'

type Kind = 'admin' | 'student' | 'payment'
type View = 'all' | Kind
type Range = 'today' | '7' | '30' | 'all'

interface LogRow {
  id: string
  at: string
  kind: Kind
  who: string
  role: string
  area: string
  action: string
  target: string
  to?: string
  detail?: string
  icon: ReactNode
}

const AREA_LABEL: Record<AuditArea, string> = {
  plans: 'Plan review',
  content: 'Content',
  questions: 'Question bank',
  syllabus: 'Syllabus',
  exams: 'Exams and tests',
  pricing: 'Pricing',
  payments: 'Payments',
  students: 'Students',
  parents: 'Parents',
  team: 'Team',
  settings: 'Settings',
  flags: 'Flagged items',
  ai: 'AI studio',
  auth: 'Sign-in',
}

const ROLE_NAME: Record<AdminRole, string> = { super_admin: 'Super admin', content_manager: 'Content manager', mentor: 'Mentor' }
const KIND_TONE: Record<Kind, Tone> = { admin: 'primary', student: 'info', payment: 'accent' }
const STUDY: Record<ActivityType, { verb: string; icon: ReactNode }> = {
  textbook: { verb: 'Read the textbook', icon: <BookOpen aria-hidden /> },
  notes: { verb: 'Read notes', icon: <FileText aria-hidden /> },
  video: { verb: 'Watched a video', icon: <PlayCircle aria-hidden /> },
  practice: { verb: 'Practised', icon: <Target aria-hidden /> },
  test: { verb: 'Took a test', icon: <ClipboardCheck aria-hidden /> },
  login: { verb: 'Signed in', icon: <LogIn aria-hidden /> },
}

function studyDetail(type: ActivityType, minutes: number, value?: number) {
  const parts = [minutes ? `${Math.round(minutes)} min` : '']
  if (value != null) {
    if (type === 'video') parts.push(`${Math.round(value * 100)}% watched`)
    else if (type === 'practice') parts.push(`${Math.round(value * 100)}% correct`)
    else if (type === 'textbook') parts.push(`${Math.round(value * 100)}% read`)
    else if (type === 'test') parts.push(`scored ${Math.round(value)}`)
  }
  return parts.filter(Boolean).join(' · ')
}

/** AD-19 Activity log: every admin change, student study event and payment — who, what, when. */
export default function ActivityLogPage() {
  usePageMeta({ title: 'Activity log', hideDesktopTitle: true })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'all'
  const [range, setRange] = useState<Range>('7')
  const [area, setArea] = useState<'all' | AuditArea>('all')
  const [person, setPerson] = useState('all')
  const [q, setQ] = useState('')

  const data = useDb((d) => {
    const userOf = new Map(d.users.map((u) => [u.id, u]))
    const rows: LogRow[] = []
    for (const a of d.auditLog) {
      const u = userOf.get(a.actorId)
      rows.push({ id: a.id, at: a.at, kind: 'admin', who: a.actorName, role: u?.adminRole ? ROLE_NAME[u.adminRole] : 'Admin', area: AREA_LABEL[a.area] ?? a.area, action: a.action, target: a.target, to: a.to, detail: a.detail, icon: <ShieldCheck aria-hidden /> })
    }
    for (const e of d.activity) {
      const s = STUDY[e.type]
      rows.push({ id: e.id, at: e.at, kind: 'student', who: userOf.get(e.studentId)?.name ?? '', role: 'Student', area: 'Study', action: s.verb, target: e.title.replace(/^(Read notes:|Watched video:|Practised|Read textbook:|Read)\s*/, ''), to: `/admin/students/${e.studentId}?tab=activity`, detail: studyDetail(e.type, e.minutes, e.value), icon: s.icon })
    }
    for (const p of d.payments) {
      const student = userOf.get(p.studentId)?.name ?? ''
      const verb = p.status === 'success' ? 'Paid' : p.status === 'failed' ? 'Payment failed' : p.status === 'pending' ? 'Payment pending' : 'Refunded'
      rows.push({
        id: p.id,
        at: p.at,
        kind: 'payment',
        who: p.payerName,
        role: p.payer === 'parent' ? 'Parent' : 'Student',
        area: 'Payments',
        action: `${verb} ${formatINR(p.amount)}`,
        target: p.payer === 'parent' ? `For ${student}` : (d.pricingPlans.find((x) => x.id === p.planId)?.name ?? ''),
        to: `/admin/payments?id=${p.id}`,
        detail: `${p.method} · ${p.razorpayId}`,
        icon: <IndianRupee aria-hidden />,
      })
    }
    rows.sort((a, b) => b.at.localeCompare(a.at))
    const admins = [...new Set(d.auditLog.map((a) => a.actorName))].sort()
    return { rows, admins }
  })

  const since = useMemo(() => {
    const t = startOfDay()
    return range === 'today' ? t : range === '7' ? addDays(t, -6) : range === '30' ? addDays(t, -29) : null
  }, [range])

  const s = q.trim().toLowerCase()
  const base = data.rows
    .filter((r) => !since || new Date(r.at) >= since)
    .filter((r) => area === 'all' || (r.kind === 'admin' && r.area === AREA_LABEL[area]))
    .filter((r) => person === 'all' || r.who === person)
    .filter((r) => !s || r.who.toLowerCase().includes(s) || r.action.toLowerCase().includes(s) || r.target.toLowerCase().includes(s) || r.detail?.toLowerCase().includes(s))
  const rows = base.filter((r) => view === 'all' || r.kind === view)
  const count = (v: View) => base.filter((r) => v === 'all' || r.kind === v).length

  const setView = (v: View) => setParams(v === 'all' ? {} : { view: v }, { replace: true })

  const columns: Column<LogRow>[] = [
    {
      key: 'at',
      header: 'When',
      sortValue: (r) => r.at,
      className: 'w-40',
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className="font-medium text-ink">{formatRelative(r.at)}</p>
          <p className="text-caption text-ink-3">
            {formatDate(r.at, { day: 'numeric', month: 'short' })}, {formatTime(r.at)}
          </p>
        </div>
      ),
    },
    {
      key: 'who',
      header: 'Who',
      sortValue: (r) => r.who,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.who)} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.who}</p>
            <p className="truncate text-caption text-ink-3">{r.role}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'what',
      header: 'What',
      cell: (r) => (
        <div className="flex min-w-[260px] max-w-[460px] items-start gap-2.5">
          <span className="mt-0.5 text-ink-3 [&_svg]:size-4">{r.icon}</span>
          <div className="min-w-0">
            <p className="text-sm text-ink">
              <span className="font-semibold">{r.action}</span>
              {r.target && <span className="text-ink-2"> · {r.target}</span>}
            </p>
            {r.detail && <p className="mt-0.5 text-caption text-ink-3">{r.detail}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'area',
      header: 'Area',
      sortValue: (r) => r.area,
      cell: (r) => <Badge tone={KIND_TONE[r.kind]}>{r.area}</Badge>,
    },
  ]

  const exportRows = () =>
    exportCsv(
      `activity-log${range === 'all' ? '' : `-${range}`}`,
      rows.map((r) => ({ When: new Date(r.at).toLocaleString('en-IN'), Who: r.who, Role: r.role, Area: r.area, Action: r.action, Item: r.target, Details: r.detail ?? '' })),
    )

  return (
    <div>
      <AdminHeader title="Activity log" subtitle="Every admin change, study session and payment: who did what, and when. Admin changes are kept for two years." actions={<ExportButton onClick={exportRows} disabled={!rows.length} />} />
      <DataTable
        caption="Activity log"
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.kind}:${r.id}`}
        onRowClick={(r) => r.to && navigate(r.to)}
        initialPageSize={50}
        toolbar={
          <div className="flex flex-col gap-3">
            <ChipGroup
              label="Kind of event"
              value={view}
              onChange={setView}
              options={[
                { value: 'all', label: 'Everything', count: count('all') },
                { value: 'admin', label: 'Admin changes', count: count('admin') },
                { value: 'student', label: 'Study', count: count('student') },
                { value: 'payment', label: 'Payments', count: count('payment') },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput size="sm" className="w-72" placeholder="Search person, action or item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the log" />
              <FilterSelect
                label="Date"
                value={range}
                onChange={setRange}
                options={[
                  { value: '7', label: 'Last 7 days' },
                  { value: 'today', label: 'Today' },
                  { value: '30', label: 'Last 30 days' },
                  { value: 'all', label: 'All time' },
                ]}
              />
              <FilterSelect label="Area" value={area} onChange={(v) => (setArea(v), v !== 'all' && setView('admin'))} options={[{ value: 'all', label: 'Any area' }, ...(Object.keys(AREA_LABEL) as AuditArea[]).map((a) => ({ value: a, label: AREA_LABEL[a] }))]} />
              <FilterSelect label="Admin" value={person} onChange={setPerson} options={[{ value: 'all', label: 'Anyone' }, ...data.admins.map((a) => ({ value: a, label: a }))]} />
            </div>
          </div>
        }
        empty={<EmptyState compact icon={<History />} title="Nothing in the log matches" body={range === 'today' ? 'Nothing has happened yet today with these filters.' : 'Try a longer date range or clear the filters.'} />}
      />
    </div>
  )
}
