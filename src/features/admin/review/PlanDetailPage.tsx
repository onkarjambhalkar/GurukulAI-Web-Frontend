import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowDown, ArrowUp, CheckCircle2, Clock, GitCompareArrows, Lock, Minus, Pencil, Plus, RotateCcw, Trash2, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb, type DB } from '@/data/db'
import type { FocusTopic, Plan, PlanTask, Weekday } from '@/data/types'
import { EXAM_META, SUBJECT_NAME, WEEKDAYS, WEEKDAY_LONG } from '@/data/types'
import { approvePlan, sendBackPlan } from '@/data/services/loop'
import { audit } from '@/data/services/reports'
import { findTopic, masteryMap, scoreSeries, studentOf, userName } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, IconButton, buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { Avatar } from '@/components/ui/misc'
import { Drawer, Modal } from '@/components/ui/overlay'
import { MilestoneStepper, TaskItem } from '@/components/common/learning'
import { MasteryBadge, MasteryBar } from '@/components/common/mastery'
import { PlanStatusBadge } from '@/components/common/status'
import { Bars, LineTrend, SUBJECT_COLOR } from '@/components/common/charts'
import { milestoneSteps } from '@/features/student/journey/shared'
import { formatDate, formatDayMonth, formatMinutes, formatRelative } from '@/lib/format'
import { cn, initialsOf } from '@/lib/utils'
import { addDays, startOfDay } from '../data'
import { Fact, useAdmin, waited } from '../parts'
import { assignPlans } from './PlansPage'

const ACT_LABEL = { textbook: 'Textbook', notes: 'Notes', video: 'Video', practice: 'Practice', test: 'Tests', login: 'Logins' } as const

function detail(d: DB, id: string) {
  const plan = d.plans.find((p) => p.id === id)
  if (!plan) return null
  const s = studentOf(d, plan.studentId)
  const user = d.users.find((u) => u.id === plan.studentId)!
  const current = d.plans
    .filter((p) => p.studentId === plan.studentId && p.subject === plan.subject && p.id !== plan.id && ['active', 'reinforcing', 'advanced'].includes(p.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const previous = d.plans.find((p) => p.id === plan.previousPlanId) ?? current
  const map = masteryMap(d, plan.studentId)
  const chapters = d.chapters.filter((c) => c.subject === plan.subject && c.topics.some((t) => map.has(t.id)))
  const topics = chapters
    .flatMap((c) => c.topics.filter((t) => map.has(t.id)).map((t) => ({ id: t.id, name: t.name, chapter: c.name, value: map.get(t.id)!.value, attempts: map.get(t.id)!.attempts })))
    .sort((a, b) => a.value - b.value)
  const scores = scoreSeries(d, plan.studentId, plan.subject).slice(-8)
  const today = startOfDay()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const acts = d.activity.filter((a) => a.studentId === plan.studentId && new Date(a.at) >= days[0])
  const week = days.map((day) => ({
    day: formatDate(day, { weekday: 'short' }),
    minutes: acts.filter((a) => new Date(a.at) >= day && new Date(a.at) < addDays(day, 1)).reduce((n, a) => n + a.minutes, 0),
  }))
  const byType = Object.entries(
    acts.reduce<Record<string, number>>((m, a) => {
      if (a.type !== 'login') m[a.type] = (m[a.type] ?? 0) + a.minutes
      return m
    }, {}),
  ).sort((a, b) => b[1] - a[1])
  const nextWaiting = d.plans.filter((p) => p.status === 'under_review' && p.id !== plan.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const revised = plan.status === 'sent_back' ? d.plans.filter((p) => p.studentId === plan.studentId && p.subject === plan.subject && p.createdAt >= plan.createdAt && p.id !== plan.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0] : undefined
  return {
    plan,
    s,
    user,
    current,
    previous,
    topics,
    scores,
    week,
    byType,
    totalMinutes: week.reduce((n, w) => n + w.minutes, 0),
    mentorName: s.mentorId ? userName(d, s.mentorId) : undefined,
    parentName: s.parentId ? userName(d, s.parentId) : undefined,
    assignedName: plan.assignedTo ? userName(d, plan.assignedTo) : undefined,
    topicName: (id: string) => findTopic(d, id)?.topic.name ?? id,
    chapterName: (id: string) => d.chapters.find((c) => c.id === id)?.name ?? '',
    nextWaiting,
    revised,
  }
}

const orderedDays = (testDay: Weekday) => {
  const i = WEEKDAYS.indexOf(testDay)
  return [...WEEKDAYS.slice(i + 1), ...WEEKDAYS.slice(0, i + 1)]
}

/** AD-11 Plan review detail: the student on the left, the proposed plan on the right. Approve, edit or send back. */
export default function PlanDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { user, isMentor } = useAdmin()
  const x = useDb((d) => detail(d, id), [id])
  usePageMeta({ title: x ? `Plan review · ${x.user.name}` : 'Plan review', back: '/admin/plans', hideDesktopTitle: true })
  const [editOpen, setEditOpen] = useState(false)
  const [backOpen, setBackOpen] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)

  if (!x) {
    return <EmptyState icon={<RotateCcw />} title="Plan not found" body="It may have been replaced by a newer plan." action={<Link to="/admin/plans" className={buttonClasses('primary')}>Back to the queue</Link>} />
  }
  const { plan } = x
  const waiting = plan.status === 'under_review'
  if (isMentor && plan.assignedTo && plan.assignedTo !== user.id) {
    return <EmptyState icon={<Lock />} title="This plan is assigned to another mentor" body={`${x.assignedName} is reviewing it.`} action={<Link to="/admin/plans" className={buttonClasses('primary')}>Back to the queue</Link>} />
  }

  const goNext = (msg: string, sub?: string) => {
    toast.success(msg, { description: sub })
    const next = x.nextWaiting.find((p) => !isMentor || p.assignedTo === user.id || !p.assignedTo)
    navigate(next ? `/admin/plans/${next.id}` : '/admin/plans')
  }

  const approve = (edits?: Partial<Pick<Plan, 'to' | 'focus' | 'tasks'>>) => {
    approvePlan(plan.id, user.id, edits)
    db.update((d) => audit(d, user.id, 'plans', edits ? 'Edited and approved plan' : 'Approved plan', `${x.user.name} · ${SUBJECT_NAME[plan.subject]} ${plan.from} → ${edits?.to ?? plan.to}`, `/admin/plans/${plan.id}`))
    goNext('Plan approved', `${x.user.name.split(' ')[0]} and their parent can see it now.`)
  }

  const steps = milestoneSteps(plan)
  const diff = planDiff(plan, x.previous)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar initials={initialsOf(x.user.name)} size="lg" />
          <div className="min-w-0">
            <p className="text-sm text-ink-3">
              <Link to="/admin/plans" className="font-semibold text-primary-700 hover:underline">
                Plan review
              </Link>{' '}
              / {x.user.name}
            </p>
            <h1 className="t-h2 mt-0.5 flex flex-wrap items-center gap-2 text-ink">
              {SUBJECT_NAME[plan.subject]} plan: {plan.from} → {plan.to} marks <PlanStatusBadge status={plan.status} />
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
              <span>Drafted {formatRelative(plan.createdAt)}</span>
              {waiting && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-4" aria-hidden /> Waiting {waited(plan.createdAt)}
                </span>
              )}
              <span>{x.assignedName ? `Assigned to ${plan.assignedTo === user.id ? 'you' : x.assignedName}` : 'Unassigned'}</span>
            </p>
          </div>
        </div>
        {waiting && (
          <div className="flex flex-wrap items-center gap-2">
            {plan.assignedTo !== user.id && (
              <Button variant="ghost" leftIcon={<UserCheck />} onClick={() => (assignPlans([plan.id], user.id, user.id), toast.success('Assigned to you'))}>
                Assign to me
              </Button>
            )}
            <Button variant="secondary" leftIcon={<RotateCcw />} onClick={() => setBackOpen(true)}>
              Send back
            </Button>
            <Button variant="secondary" leftIcon={<Pencil />} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            <Button leftIcon={<CheckCircle2 />} onClick={() => setApproveOpen(true)}>
              Approve
            </Button>
          </div>
        )}
      </div>

      {plan.reviewNote && waiting && (
        <Banner tone="info" title="Revised plan">
          {plan.reviewNote}
        </Banner>
      )}
      {plan.status === 'sent_back' && (
        <Banner tone="warning" title={`Sent back by ${plan.approvedByName ?? 'a mentor'}`} action={x.revised ? <Link to={`/admin/plans/${x.revised.id}`} className={buttonClasses('secondary', 'sm')}>Open revised plan</Link> : undefined}>
          Note to the planner: “{plan.reviewNote}”
        </Banner>
      )}
      {plan.approvedAt && plan.status !== 'sent_back' && (
        <Banner tone="success" title={`Approved by ${plan.approvedByName} on ${formatDate(plan.approvedAt)}`}>
          {x.user.name.split(' ')[0]} is working on this plan. It can no longer be changed here.
        </Banner>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start">
        {/* Left: the student */}
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Student" action={<Link to={`/admin/students/${plan.studentId}`} className={buttonClasses('ghost', 'sm')}>Student 360</Link>} />
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <Fact label="Exam" value={`${EXAM_META[x.s.exam].name} · Class ${x.s.classLevel}`} />
              <Fact label="Test day" value={WEEKDAY_LONG[x.s.testDay]} />
              <Fact label="Mentor" value={x.mentorName ?? 'Not assigned'} />
              <Fact label="Parent" value={x.parentName ?? (x.s.parentInvite ? `Invite ${x.s.parentInvite.status}` : 'Not linked')} />
            </dl>
          </Card>

          <Card>
            <CardHeader title={`Weekly scores · ${SUBJECT_NAME[plan.subject]}`} subtitle="Out of 100, last 8 weeks" />
            {x.scores.length ? (
              <LineTrend
                className="mt-3"
                height={190}
                data={x.scores.map((s) => ({ date: formatDayMonth(s.date), score: s.missed ? null : s.score }))}
                xKey="date"
                yDomain={[0, 100]}
                lines={[{ key: 'score', label: 'Score', color: SUBJECT_COLOR[plan.subject] }]}
                target={{ value: plan.to, label: `New target ${plan.to}` }}
                showLegend={false}
                summary={`Scores: ${x.scores.map((s) => (s.missed ? 'missed' : s.score)).join(', ')}`}
              />
            ) : (
              <p className="mt-3 text-sm text-ink-3">No weekly tests yet.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {x.scores.slice(-4).map((s) => (
                <span key={s.date} className="rounded-xl bg-gray-50 px-3 py-1.5 text-sm">
                  <span className="text-ink-3">{formatDayMonth(s.date)}</span> <span className="tabular font-semibold">{s.missed ? 'Missed' : s.score}</span>
                </span>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Mastery by topic" subtitle={`${x.topics.length} ${SUBJECT_NAME[plan.subject]} topics attempted, weakest first`} />
            <ul className="mt-3 max-h-[380px] divide-y divide-line overflow-y-auto pr-1">
              {x.topics.map((t) => {
                const inPlan = plan.focus.some((f) => f.topicId === t.id)
                return (
                  <li key={t.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {t.name} {inPlan && <Badge tone="primary" className="ml-1">In plan</Badge>}
                        </p>
                        <p className="truncate text-caption text-ink-3">
                          {t.chapter} · {t.attempts} questions
                        </p>
                      </div>
                      <MasteryBadge value={t.value} showPercent />
                    </div>
                    <MasteryBar value={t.value} showLabel={false} size="xs" className="mt-1.5" />
                  </li>
                )
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader title="This week's activity" subtitle={`${formatMinutes(x.totalMinutes)} in the last 7 days`} />
            <Bars className="mt-3" height={150} data={x.week} xKey="day" unit=" min" bars={[{ key: 'minutes', label: 'Minutes', color: SUBJECT_COLOR[plan.subject] }]} summary={`Minutes per day: ${x.week.map((w) => `${w.day} ${w.minutes}`).join(', ')}`} />
            <div className="mt-3 flex flex-wrap gap-2">
              {x.byType.map(([t, m]) => (
                <Badge key={t} tone="neutral">
                  {ACT_LABEL[t as keyof typeof ACT_LABEL]} · {formatMinutes(m)}
                </Badge>
              ))}
            </div>
          </Card>
        </div>

        {/* Right: the proposed plan */}
        <div className="min-w-0 space-y-5">
          <Card className="border-primary-200 bg-gradient-to-br from-primary-50/70 to-card">
            <CardHeader title="Target milestone" subtitle={x.previous ? `Previous plan aimed for ${x.previous.to}${x.previous.resultScore != null ? `, scored ${x.previous.resultScore}` : ''}` : 'First plan for this subject'} />
            <MilestoneStepper className="mt-5" steps={steps.steps} current={steps.current} />
            <p className="mt-3 text-sm text-ink-2">
              From <strong className="tabular">{plan.from}</strong> to <strong className="tabular">{plan.to}</strong> marks out of 100 in the next weekly test.
            </p>
          </Card>

          <Card>
            <CardHeader title="Focus topics" subtitle="Ranked by priority: weightage × gap to target mastery" />
            <ol className="mt-3 space-y-2.5">
              {plan.focus.map((f, i) => (
                <li key={f.topicId} className="flex gap-3 rounded-2xl border border-line p-3.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-600 font-display text-sm font-bold text-white">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{x.topicName(f.topicId)}</p>
                      <MasteryBadge value={f.mastery} showPercent />
                    </div>
                    <p className="text-sm text-ink-3">{x.chapterName(f.chapterId)}</p>
                    <p className="mt-1 text-sm text-ink-2">{f.reason}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular font-display text-lg font-semibold text-success-text">+{f.expectedGain}</p>
                    <p className="text-caption text-ink-3">marks expected</p>
                    <p className="tabular mt-1 text-caption text-ink-3">priority {f.priority}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Weekly tasks" subtitle={`${plan.tasks.length} tasks · ${formatMinutes(plan.tasks.reduce((n, t) => n + t.minutes, 0))} in total, ending on test day (${WEEKDAY_LONG[x.s.testDay]})`} />
            <div className="mt-2 space-y-3">
              {orderedDays(x.s.testDay).map((day) => {
                const tasks = plan.tasks.filter((t) => t.day === day)
                if (!tasks.length) return null
                return (
                  <div key={day}>
                    <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">{WEEKDAY_LONG[day]}</p>
                    <div className="divide-y divide-line">
                      {tasks.map((t) => (
                        <TaskItem key={t.id} title={t.title} type={t.type} done={t.done} minutes={t.minutes} readOnly />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Changes from the current plan" subtitle={x.previous ? `Compared with ${SUBJECT_NAME[x.previous.subject]} ${x.previous.from} → ${x.previous.to}` : 'No current plan to compare with'} action={<GitCompareArrows className="size-5 text-ink-3" aria-hidden />} />
            {x.previous ? (
              <ul className="mt-3 space-y-2 text-sm">
                <DiffRow kind={plan.to > x.previous.to ? 'add' : plan.to < x.previous.to ? 'remove' : 'same'} text={plan.to === x.previous.to ? `Target stays at ${plan.to} (reinforcing)` : `Target ${x.previous.to} → ${plan.to}`} />
                {diff.added.map((f) => (
                  <DiffRow key={f.topicId} kind="add" text={`New focus: ${x.topicName(f.topicId)}`} />
                ))}
                {diff.removed.map((f) => (
                  <DiffRow key={f.topicId} kind="remove" text={`Dropped: ${x.topicName(f.topicId)}`} />
                ))}
                {diff.kept.map((f) => (
                  <DiffRow key={f.topicId} kind="same" text={`Still in focus: ${x.topicName(f.topicId)}`} />
                ))}
                <DiffRow kind={diff.minutes > 0 ? 'add' : diff.minutes < 0 ? 'remove' : 'same'} text={`Study time ${diff.minutes === 0 ? 'unchanged' : `${diff.minutes > 0 ? 'up' : 'down'} by ${formatMinutes(Math.abs(diff.minutes))}`} per week`} />
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-3">This is the first plan for this subject.</p>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve this plan?"
        description={`${x.user.name} will get the new notes, questions and the ${plan.to}-mark target now. Their parent sees the plan too.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproveOpen(false)}>
              Cancel
            </Button>
            <Button leftIcon={<CheckCircle2 />} onClick={() => (setApproveOpen(false), approve())}>
              Approve plan
            </Button>
          </>
        }
      />
      <SendBackModal
        open={backOpen}
        onOpenChange={setBackOpen}
        onSend={(note) => {
          const nextId = sendBackPlan(plan.id, user.id, note)
          db.update((d) => audit(d, user.id, 'plans', 'Sent plan back', `${x.user.name} · ${SUBJECT_NAME[plan.subject]} ${plan.from} → ${plan.to}`, `/admin/plans/${plan.id}`, note))
          toast.success('Sent back to the planner', { description: 'A revised plan is ready for review.' })
          navigate(`/admin/plans/${nextId}`)
        }}
      />
      {editOpen && <EditDrawer plan={plan} testDay={x.s.testDay} topicName={x.topicName} onClose={() => setEditOpen(false)} onApprove={(e) => (setEditOpen(false), approve(e))} />}
    </div>
  )
}

function planDiff(plan: Plan, prev?: Plan) {
  if (!prev) return { added: [], removed: [], kept: [], minutes: 0 }
  const now = new Set(plan.focus.map((f) => f.topicId))
  const before = new Set(prev.focus.map((f) => f.topicId))
  return {
    added: plan.focus.filter((f) => !before.has(f.topicId)),
    removed: prev.focus.filter((f) => !now.has(f.topicId)),
    kept: plan.focus.filter((f) => before.has(f.topicId)),
    minutes: plan.tasks.reduce((n, t) => n + t.minutes, 0) - prev.tasks.reduce((n, t) => n + t.minutes, 0),
  }
}

function DiffRow({ kind, text }: { kind: 'add' | 'remove' | 'same'; text: string }) {
  const icon = kind === 'add' ? <Plus /> : kind === 'remove' ? <Minus /> : <span className="size-1.5 rounded-full bg-current" />
  return (
    <li className="flex items-center gap-2.5">
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5', kind === 'add' ? 'bg-success-subtle text-success-text' : kind === 'remove' ? 'bg-danger-subtle text-danger-text' : 'bg-gray-100 text-ink-3')} aria-label={kind === 'add' ? 'Added' : kind === 'remove' ? 'Removed' : 'Unchanged'}>
        {icon}
      </span>
      <span className="text-ink">{text}</span>
    </li>
  )
}

function SendBackModal({ open, onOpenChange, onSend }: { open: boolean; onOpenChange: (v: boolean) => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const error = note.trim().length < 10 ? 'Tell the planner what to change (at least 10 characters).' : undefined
  return (
    <Modal
      open={open}
      onOpenChange={(v) => (onOpenChange(v), !v && (setNote(''), setTouched(false)))}
      title="Send back to the planner"
      description="The plan is not shown to the student. The planner drafts a revised plan using your note, and it comes back to this queue."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            leftIcon={<RotateCcw />}
            onClick={() => {
              setTouched(true)
              if (!error) {
                onSend(note.trim())
                onOpenChange(false)
                setNote('')
                setTouched(false)
              }
            }}
          >
            Send back
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2 pb-3">
        {['Focus on fewer topics this week', 'Start with the weakest topic', 'Add more practice before the chapter test', 'The target is too high for now'].map((s) => (
          <button key={s} type="button" onClick={() => setNote(s)} className="rounded-full border border-line-strong px-3 py-1.5 text-sm font-medium text-ink-2 hover:border-primary-300 hover:text-primary-700">
            {s}
          </button>
        ))}
      </div>
      <Field label="Note to the planner" required error={touched ? error : undefined} hint={`${note.trim().length} / 500`}>
        {(fid, describedBy, invalid) => <Textarea id={fid} aria-describedby={describedBy} invalid={invalid} rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: Riya is weak in Kirchhoff's laws; put it first and lower the target to 45." />}
      </Field>
    </Modal>
  )
}

function EditDrawer({ plan, testDay, topicName, onClose, onApprove }: { plan: Plan; testDay: Weekday; topicName: (id: string) => string; onClose: () => void; onApprove: (e: Pick<Plan, 'to' | 'focus' | 'tasks'>) => void }) {
  const [to, setTo] = useState(plan.to)
  const [focus, setFocus] = useState<FocusTopic[]>(plan.focus)
  const [tasks, setTasks] = useState<PlanTask[]>(plan.tasks)
  const [confirmClose, setConfirmClose] = useState(false)
  const dirty = to !== plan.to || JSON.stringify(focus) !== JSON.stringify(plan.focus) || JSON.stringify(tasks) !== JSON.stringify(plan.tasks)
  const targets = useMemo(() => Array.from({ length: 10 }, (_, i) => (i + 1) * 10).filter((v) => v > plan.from - 10), [plan.from])
  const move = (i: number, dir: -1 | 1) =>
    setFocus((f) => {
      const n = [...f]
      const j = i + dir
      if (j < 0 || j >= n.length) return f
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  const days = orderedDays(testDay)
  const close = () => (dirty ? setConfirmClose(true) : onClose())

  return (
    <>
      <Drawer
        open
        onOpenChange={(o) => !o && close()}
        width="lg"
        title="Edit plan"
        description="Change the target, the order of focus topics or the tasks, then approve."
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button leftIcon={<CheckCircle2 />} disabled={!focus.length || !tasks.length} onClick={() => onApprove({ to, focus: focus.map((f, i) => ({ ...f, priority: Number((focus.length - i).toFixed(2)) })), tasks })}>
              Save and approve
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          <Field label="Target milestone" hint={`Current score ${plan.from}. The planner suggested ${plan.to}.`}>
            {(fid) => (
              <Select id={fid} value={to} onChange={(e) => setTo(Number(e.target.value))}>
                {targets.map((v) => (
                  <option key={v} value={v}>
                    {v} marks{v === plan.to ? ' (suggested)' : v === plan.from ? ' (reinforce)' : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <section>
            <h3 className="font-display text-base font-semibold">Focus topics</h3>
            <p className="text-sm text-ink-3">The first topic gets the most time this week.</p>
            <ol className="mt-3 space-y-2">
              {focus.map((f, i) => (
                <li key={f.topicId} className="flex items-center gap-2 rounded-xl border border-line p-2.5 pl-3.5">
                  <span className="tabular w-5 font-display font-bold text-primary-700">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{topicName(f.topicId)}</span>
                  <IconButton label="Move up" size="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </IconButton>
                  <IconButton label="Move down" size="sm" disabled={i === focus.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </IconButton>
                  <IconButton
                    label="Remove topic"
                    size="sm"
                    disabled={focus.length === 1}
                    onClick={() => {
                      setFocus((x) => x.filter((y) => y.topicId !== f.topicId))
                      setTasks((x) => x.filter((t) => t.topicId !== f.topicId || t.type === 'test'))
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold">Tasks</h3>
            <p className="text-sm text-ink-3">{formatMinutes(tasks.reduce((n, t) => n + t.minutes, 0))} in total.</p>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
              {tasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  <span className="min-w-0 flex-1 basis-56 text-sm font-semibold">{t.title}</span>
                  <Select size="sm" aria-label={`Day for ${t.title}`} className="w-32" value={t.day} onChange={(e) => setTasks((x) => x.map((y) => (y.id === t.id ? { ...y, day: e.target.value as Weekday } : y)))}>
                    {days.map((d) => (
                      <option key={d} value={d}>
                        {WEEKDAY_LONG[d]}
                      </option>
                    ))}
                  </Select>
                  <Input
                    aria-label={`Minutes for ${t.title}`}
                    type="number"
                    min={5}
                    max={180}
                    step={5}
                    className="h-9 w-20"
                    value={t.minutes}
                    onChange={(e) => setTasks((x) => x.map((y) => (y.id === t.id ? { ...y, minutes: Math.max(5, Math.min(180, Number(e.target.value) || 5)) } : y)))}
                  />
                  <span className="text-caption text-ink-3">min</span>
                  <IconButton label={`Remove ${t.title}`} size="sm" onClick={() => setTasks((x) => x.filter((y) => y.id !== t.id))}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Drawer>
      <Modal
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Discard your changes?"
        description="The plan stays as the planner drafted it."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmClose(false)}>
              Keep editing
            </Button>
            <Button variant="danger" onClick={() => (setConfirmClose(false), onClose())}>
              Discard
            </Button>
          </>
        }
      />
    </>
  )
}
