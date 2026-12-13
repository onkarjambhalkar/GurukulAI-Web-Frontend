import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ClipboardList, Clock, ExternalLink, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb, type DB } from '@/data/db'
import type { ExamId, Plan, SubjectId } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { audit } from '@/data/services/reports'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { Avatar, ChipGroup } from '@/components/ui/misc'
import { PlanStatusBadge } from '@/components/common/status'
import { formatDate, formatRelative } from '@/lib/format'
import { initialsOf } from '@/lib/utils'
import { mentors } from '../data'
import { AdminHeader, FilterSelect, RowMenu, useAdmin, waited } from '../parts'

type View = 'waiting' | 'sent_back' | 'approved'

interface Row {
  plan: Plan
  name: string
  classLevel: number
  exam: ExamId
  assignedName?: string
  lastScore?: number
  waitingMs: number
}

function queueData(d: DB, mentorId?: string) {
  const users = new Map(d.users.map((u) => [u.id, u]))
  const students = new Map(d.students.map((s) => [s.userId, s]))
  const visible = (p: Plan) => !mentorId || p.assignedTo === mentorId || (!p.assignedTo && students.get(p.studentId)?.mentorId === mentorId)
  const toRow = (p: Plan): Row => {
    const s = students.get(p.studentId)!
    const scores = d.weeklyScores.filter((x) => x.studentId === p.studentId && x.subject === p.subject && !x.missed).sort((a, b) => a.date.localeCompare(b.date))
    return {
      plan: p,
      name: users.get(p.studentId)?.name ?? '',
      classLevel: s.classLevel,
      exam: s.exam,
      assignedName: p.assignedTo ? users.get(p.assignedTo)?.name : undefined,
      lastScore: scores[scores.length - 1]?.score,
      waitingMs: Date.now() - new Date(p.createdAt).getTime(),
    }
  }
  const twoWeeks = Date.now() - 14 * 86400000
  const plans = d.plans.filter(visible)
  return {
    waiting: plans.filter((p) => p.status === 'under_review').map(toRow),
    sent_back: plans.filter((p) => p.status === 'sent_back').map(toRow),
    approved: plans.filter((p) => p.approvedAt && p.status !== 'sent_back' && new Date(p.approvedAt).getTime() > twoWeeks).map(toRow),
    mentors: mentors(d).map((m) => ({ id: m.id, name: m.name })),
  }
}

export function assignPlans(planIds: string[], mentorId: string, adminId: string) {
  db.update((d) => {
    const name = d.users.find((u) => u.id === mentorId)?.name ?? ''
    for (const id of planIds) {
      const p = d.plans.find((x) => x.id === id)
      if (!p) continue
      p.assignedTo = mentorId
      const student = d.users.find((u) => u.id === p.studentId)?.name ?? ''
      audit(d, adminId, 'plans', mentorId === adminId ? 'Took plan for review' : 'Assigned plan', `${student} · ${SUBJECT_NAME[p.subject]} ${p.from} → ${p.to}${mentorId === adminId ? '' : ` · to ${name}`}`, `/admin/plans/${p.id}`)
    }
  })
}

/** AD-10 Plan review queue: AI plans waiting for a mentor's approval. */
export default function PlansPage() {
  usePageMeta({ title: 'Plan review', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user, isMentor, isSuper } = useAdmin()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'waiting'
  const [q, setQ] = useState('')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [subject, setSubject] = useState<'all' | SubjectId>('all')
  const [assigned, setAssigned] = useState<'all' | 'me' | 'none'>('all')
  const [selected, setSelected] = useState<string[]>([])
  const data = useDb((d) => queueData(d, isMentor ? user.id : undefined), [isMentor, user.id])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return data[view]
      .filter((r) => !s || r.name.toLowerCase().includes(s))
      .filter((r) => exam === 'all' || r.exam === exam)
      .filter((r) => subject === 'all' || r.plan.subject === subject)
      .filter((r) => assigned === 'all' || (assigned === 'me' ? r.plan.assignedTo === user.id : !r.plan.assignedTo))
      .sort((a, b) => (view === 'waiting' ? b.waitingMs - a.waitingMs : (b.plan.approvedAt ?? b.plan.createdAt).localeCompare(a.plan.approvedAt ?? a.plan.createdAt)))
  }, [data, view, q, exam, subject, assigned, user.id])

  const takeIt = (ids: string[]) => {
    assignPlans(ids, user.id, user.id)
    setSelected([])
    toast.success(ids.length === 1 ? 'Assigned to you' : `${ids.length} plans assigned to you`)
  }

  const columns: Column<Row>[] = [
    {
      key: 'student',
      header: 'Student',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.name}</p>
            <p className="text-caption text-ink-3">Class {r.classLevel}</p>
          </div>
        </div>
      ),
    },
    { key: 'exam', header: 'Exam', sortValue: (r) => r.exam, cell: (r) => EXAM_META[r.exam].name },
    { key: 'subject', header: 'Subject', sortValue: (r) => r.plan.subject, cell: (r) => SUBJECT_NAME[r.plan.subject] },
    {
      key: 'milestone',
      header: 'Milestone',
      sortValue: (r) => r.plan.to,
      cell: (r) => (
        <span className="inline-flex items-center gap-2">
          <span className="tabular font-semibold">
            {r.plan.from} → {r.plan.to}
          </span>
          {r.plan.reviewNote && <Badge tone="review">Revised</Badge>}
        </span>
      ),
    },
    { key: 'score', header: 'Last score', align: 'right', sortValue: (r) => r.lastScore ?? -1, cell: (r) => <span className="tabular">{r.lastScore ?? '—'}</span>, optional: view !== 'waiting' },
    view === 'waiting'
      ? {
          key: 'waiting',
          header: 'Waiting',
          sortValue: (r) => r.waitingMs,
          cell: (r) => (
            <Badge tone={r.waitingMs > 86400000 ? 'warning' : 'neutral'} icon={<Clock aria-hidden />}>
              {waited(r.plan.createdAt)}
            </Badge>
          ),
        }
      : {
          key: 'when',
          header: view === 'approved' ? 'Approved' : 'Sent back',
          sortValue: (r) => r.plan.approvedAt ?? r.plan.createdAt,
          cell: (r) => <span className="text-ink-2">{formatRelative(r.plan.approvedAt ?? r.plan.createdAt)}</span>,
        },
    {
      key: 'assigned',
      header: view === 'waiting' ? 'Assigned to' : 'By',
      sortValue: (r) => (view === 'waiting' ? r.assignedName : r.plan.approvedByName) ?? '',
      cell: (r) =>
        view === 'waiting' ? (
          r.assignedName ? (
            <span className={r.plan.assignedTo === user.id ? 'font-semibold text-primary-700' : ''}>{r.plan.assignedTo === user.id ? 'You' : r.assignedName}</span>
          ) : (
            <Badge tone="neutral">Unassigned</Badge>
          )
        ) : (
          r.plan.approvedByName ?? '—'
        ),
    },
    { key: 'status', header: 'Status', cell: (r) => <PlanStatusBadge status={r.plan.status} />, optional: view === 'waiting' },
    { key: 'created', header: 'Drafted', sortValue: (r) => r.plan.createdAt, cell: (r) => <span className="tabular text-ink-2">{formatDate(r.plan.createdAt, { day: 'numeric', month: 'short' })}</span>, optional: true },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="sm" variant={view === 'waiting' ? 'primary' : 'secondary'} onClick={(e) => (e.stopPropagation(), navigate(`/admin/plans/${r.plan.id}`))}>
            {view === 'waiting' ? 'Review' : 'Open'}
          </Button>
          <RowMenu
            actions={[
              ...(view === 'waiting' && r.plan.assignedTo !== user.id ? [{ label: 'Assign to me', icon: <UserCheck />, onSelect: () => takeIt([r.plan.id]) }] : []),
              { label: 'Open student', icon: <ExternalLink />, onSelect: () => navigate(`/admin/students/${r.plan.studentId}?tab=plans`) },
            ]}
          />
        </div>
      ),
    },
  ]

  return (
    <div>
      <AdminHeader
        title="Plan review"
        subtitle="After each weekly test the planner drafts a new plan. Students see it only after a mentor approves it."
      />
      <ChipGroup
        label="Queue"
        className="mb-4"
        value={view}
        onChange={(v) => {
          setSelected([])
          setParams(v === 'waiting' ? {} : { view: v }, { replace: true })
        }}
        options={[
          { value: 'waiting', label: 'Waiting for approval', count: data.waiting.length },
          { value: 'sent_back', label: 'Sent back', count: data.sent_back.length },
          { value: 'approved', label: 'Approved in the last 14 days', count: data.approved.length },
        ]}
      />
      <DataTable
        caption="Plans"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.plan.id}
        onRowClick={(r) => navigate(`/admin/plans/${r.plan.id}`)}
        selectable={view === 'waiting'}
        selected={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => (
          <>
            <Button size="sm" variant="secondary" leftIcon={<UserCheck />} onClick={() => takeIt(ids)}>
              Assign to me
            </Button>
            {isSuper &&
              data.mentors.map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    assignPlans(ids, m.id, user.id)
                    setSelected([])
                    toast.success(`Assigned to ${m.name}`)
                  }}
                >
                  Assign to {m.name.split(' ')[0]}
                </Button>
              ))}
          </>
        )}
        toolbar={
          <>
            <SearchInput size="sm" placeholder="Search students" value={q} onChange={(e) => setQ(e.target.value)} className="w-60" aria-label="Search students" />
            <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...(['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
            <FilterSelect label="Subject" value={subject} onChange={setSubject} options={[{ value: 'all', label: 'All subjects' }, ...(['physics', 'chemistry', 'maths', 'biology'] as SubjectId[]).map((s) => ({ value: s, label: SUBJECT_NAME[s] }))]} />
            {view === 'waiting' && (
              <FilterSelect
                label="Assigned"
                value={assigned}
                onChange={setAssigned}
                options={[
                  { value: 'all', label: 'Anyone' },
                  { value: 'me', label: 'Assigned to me' },
                  { value: 'none', label: 'Unassigned' },
                ]}
              />
            )}
          </>
        }
        empty={
          view === 'waiting' && !q && exam === 'all' && subject === 'all' && assigned === 'all' ? (
            <EmptyState compact icon={<ClipboardList />} title="No plans waiting" body="Every plan has been reviewed. New plans arrive after students take their weekly tests." />
          ) : undefined
        }
      />
    </div>
  )
}
