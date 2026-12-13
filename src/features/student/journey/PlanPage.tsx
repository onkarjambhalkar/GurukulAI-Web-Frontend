import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  Hourglass,
  Lightbulb,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, WEEKDAY_LONG, type Chapter, type Plan, type PlanTask } from '@/data/types'
import { chaptersOfStudent, currentPlan, findTopic, isLocked, masteryMap, scoreSeries, studentOf, subjectsOfStudent, userName, weakTopics } from '@/data/services/students'
import { testStatus, toggleTask } from '@/data/services/loop'
import { isSameDay } from '@/data/time'
import { Card, CardHeader, CardList } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { IconCircle } from '@/components/ui/misc'
import { MasteryBar } from '@/components/common/mastery'
import { MilestoneStepper, TaskItem } from '@/components/common/learning'
import { Locked, PlanStatusBadge } from '@/components/common/status'
import { formatMinutes, formatRelative, formatWeekdayDate } from '@/lib/format'
import { cn, pluralize } from '@/lib/utils'
import { paths, taskPath } from '../paths'
import { daysUntil, milestoneItems, milestoneSteps, MilestoneTimeline, planWeek, relativeDay } from './shared'

/* ------------------------------------------------------------------ data */

function planData(d: DB, id: string) {
  const s = studentOf(d, id)
  const { active, review, history } = currentPlan(d, id)
  const plan = active ?? review ?? null
  const lastDone = plan ? null : (history[0] ?? null)
  const shown = plan ?? lastDone
  const isNew = !d.weeklyScores.some((w) => w.studentId === id && !w.missed)
  const series = shown ? scoreSeries(d, id, shown.subject).filter((x) => !x.missed) : []
  const lastScore = series.length ? series[series.length - 1].score : null
  const map = masteryMap(d, id)

  const focusOf = (p: Plan | null) =>
    (p?.focus ?? [])
      .map((f) => {
        const ft = findTopic(d, f.topicId)
        return { ...f, topicName: ft?.topic.name ?? 'Topic', chapterName: ft?.chapter.name ?? '', now: map.get(f.topicId)?.value ?? f.mastery }
      })
      .sort((a, b) => b.priority - a.priority)

  const week = planWeek(s.testDay)
  const weeklyTests = d.tests.filter((t) => t.studentId === id && (t.kind === 'weekly' || t.kind === 'combined') && t.scheduledFor && isSameDay(t.scheduledFor, week.testDate))
  const openTests = weeklyTests.filter((t) => testStatus(d, t) === 'available').length

  const chapters = chaptersOfStudent(d, id)
  const starterChapter = chapters.find((c) => c.starter && c.subject === 'physics') ?? chapters.find((c) => c.starter) ?? chapters[0] ?? null
  const starterProgress = starterChapter ? (d.progress.find((p) => p.studentId === id && p.chapterId === starterChapter.id) ?? null) : null

  return {
    d,
    s,
    exam: EXAM_META[s.exam].name,
    subjects: subjectsOfStudent(d, id),
    active,
    review,
    lastDone,
    shown,
    isNew,
    lastScore,
    focus: focusOf(active ?? lastDone ?? review),
    reviewFocus: focusOf(review),
    previous: shown?.previousPlanId ? (d.plans.find((p) => p.id === shown.previousPlanId) ?? null) : null,
    reviewer: review ? userName(d, review.assignedTo ?? s.mentorId) : null,
    week,
    testToday: daysUntil(week.testDate) === 0,
    openTests,
    history: milestoneItems(d, id),
    weak: shown ? weakTopics(d, id, { subject: shown.subject, limit: 3 }) : [],
    starterChapter,
    starterProgress,
    locked: isLocked(d, id),
  }
}

type P = ReturnType<typeof planData>

/* ------------------------------------------------------------------ page */

/** ST-19 My plan: milestone, track, focus topics with expected gain, weekly tasks, next test, plan history. */
export default function PlanPage() {
  const user = useUser()
  usePageMeta({ title: 'My plan', hideDesktopTitle: true })
  const p = useDb((d) => planData(d, user.id), [user.id])

  if (!p.shown) return <StarterView p={p} />

  const plan = p.shown
  const completed = !p.active && !p.review
  const reviewOnly = !p.active && !!p.review

  return (
    <div className="space-y-6">
      <PlanHero p={p} plan={plan} />

      {p.review && <ReviewNotice p={p} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {completed ? (
            <WhileYouWait p={p} />
          ) : (
            <>
              <FocusTopics p={p} plan={plan} focus={reviewOnly ? p.reviewFocus : p.focus} preview={reviewOnly} />
              <Locked locked={p.locked}>
                <WeeklyTasks p={p} plan={plan} preview={reviewOnly} />
              </Locked>
            </>
          )}
        </div>

        <aside className="min-w-0 space-y-6" aria-label="Test and history">
          <NextTestCard p={p} />
          <HistoryCard p={p} />
          <HowItWorks p={p} />
        </aside>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ hero */

function statusLine(p: P, plan: Plan) {
  const day = WEEKDAY_LONG[p.s.testDay]
  if (plan.source === 'starter' && p.isNew) return 'Every student begins here. Finish these tasks and take the chapter test, and we will find your weak topics and build your own plan.'
  if (!p.active && !p.review) {
    const score = plan.resultScore
    if (score == null) return 'This milestone is closed. Your next plan appears here as soon as your mentor approves it.'
    return score >= plan.to
      ? `You scored ${score} and reached ${plan.to}. Your next plan appears here as soon as your mentor approves it.`
      : `You scored ${score}, ${plan.to - score} short of ${plan.to}. Your next plan appears here as soon as your mentor approves it.`
  }
  if (!p.active) return 'Your new plan is ready and a mentor is checking it. You can look through it below; the tasks open once it is approved.'
  if (plan.resultScore != null)
    return `You scored ${plan.resultScore} in this week's test${plan.resultScore >= plan.to ? ' and met your target' : ''}. Keep revising while your next plan is checked.`
  const prev = p.previous
  if (plan.status === 'advanced' && prev?.resultScore != null) return `You scored ${prev.resultScore} and reached ${prev.to}, so your target moved up to ${plan.to}. Same routine, new topics.`
  if (plan.status === 'reinforcing' && prev?.resultScore != null)
    return `Last week you scored ${prev.resultScore}, ${Math.max(0, prev.to - prev.resultScore)} short of ${prev.to}. Same target this week, with fresh practice on the topics that cost you marks.`
  if (plan.status === 'reinforcing') return 'Same target as last week, with fresh practice on the topics that cost you marks.'
  return p.testToday ? 'Your weekly test is today. Finish any task left over, then take the test when you are ready.' : `Follow the tasks for each day and take your weekly test on ${day}.`
}

function PlanHero({ p, plan }: { p: P; plan: Plan }) {
  const starter = plan.source === 'starter' && p.isNew
  const completed = !p.active && !p.review
  const { steps, current } = milestoneSteps(plan)
  const score = completed ? (plan.resultScore ?? p.lastScore) : p.lastScore
  const reached = steps.filter((s) => score != null && score >= s)
  const toGo = Math.max(0, plan.to - (score ?? plan.from))
  const days = daysUntil(p.week.testDate)

  return (
    <section aria-labelledby="plan-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 size-72 rounded-full bg-gold-500/20 blur-3xl" />

      <div className="relative flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-white/75">{starter ? 'Starter plan' : `${SUBJECT_NAME[plan.subject]} milestone`}</span>
        <PlanStatusBadge status={plan.status} className="bg-white/15 text-white" />
        {!completed && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-caption font-semibold text-white ring-1 ring-white/20">
            <CalendarDays className="size-3.5" aria-hidden />
            {days === 0 ? 'Weekly test today' : `Weekly test in ${pluralize(days, 'day')}`}
          </span>
        )}
      </div>

      <div className="relative mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-center">
        <div className="min-w-0">
          {starter ? (
            <h1 id="plan-title" className="font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
              Your starter plan: Chapter 1
            </h1>
          ) : (
            <h1 id="plan-title" className="font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
              {SUBJECT_NAME[plan.subject]} <span className="tabular">{plan.from}</span>
              <ArrowRight className="mx-2 inline size-7 align-[-4px] text-gold-500" aria-label="to" />
              <span className="tabular">{plan.to}</span> marks
            </h1>
          )}
          <p className="mt-2 flex items-center gap-2 text-sm text-white/80">
            {plan.approvedByName && plan.approvedAt ? (
              <>
                <ShieldCheck className="size-4 shrink-0" aria-hidden /> Approved by {plan.approvedByName} on {formatWeekdayDate(plan.approvedAt)}
              </>
            ) : (
              <>
                <Hourglass className="size-4 shrink-0" aria-hidden /> Waiting for {p.reviewer ?? 'a mentor'} to approve it
              </>
            )}
          </p>
          <p className="mt-3 max-w-xl text-white/85">{statusLine(p, plan)}</p>
        </div>

        {starter ? (
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <p className="text-caption font-semibold uppercase tracking-wider text-white/65">What happens next</p>
            <ol className="mt-3 space-y-2.5 text-sm">
              {['Finish Chapter 1 and its chapter test', `Take your first weekly test on ${formatWeekdayDate(p.week.testDate)}`, 'Get your own milestone, checked by a mentor'].map((t, i) => (
                <li key={t} className="flex items-start gap-2.5">
                  <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-caption font-bold">{i + 1}</span>
                  <span className="pt-0.5 text-white/90">{t}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/10 px-4 pb-3 pt-4 ring-1 ring-white/15">
            <p className="text-caption font-semibold uppercase tracking-wider text-white/65">Milestone track</p>
            <MilestoneStepper onDark steps={steps} current={current} reached={reached} className="mt-3" />
          </div>
        )}
      </div>

      {!starter && (
        <dl className="relative mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
          <div>
            <dt className="text-caption text-white/65">{completed ? 'Result' : 'Last weekly test'}</dt>
            <dd className="tabular mt-0.5 font-display text-2xl font-semibold">{score ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-caption text-white/65">Target</dt>
            <dd className="tabular mt-0.5 font-display text-2xl font-semibold text-gold-500">{plan.to}</dd>
          </div>
          <div>
            <dt className="text-caption text-white/65">{completed ? 'Outcome' : 'To go'}</dt>
            <dd className="tabular mt-0.5 font-display text-2xl font-semibold">
              {toGo === 0 ? (
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-6 text-gold-500" aria-hidden /> Met
                </span>
              ) : (
                <>
                  {toGo}
                  <span className="ml-1 text-sm font-medium text-white/70">{toGo === 1 ? 'mark' : 'marks'}</span>
                </>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ under review */

function ReviewNotice({ p }: { p: P }) {
  const r = p.review!
  return (
    <section aria-labelledby="review-title" className="rounded-card border border-review/20 bg-review-subtle p-4 shadow-card sm:p-5">
      <div className="flex items-start gap-3.5">
        <IconCircle tone="review" className="bg-white">
          <Hourglass />
        </IconCircle>
        <div className="min-w-0 flex-1">
          <h2 id="review-title" className="font-display text-lg font-semibold text-ink">
            A mentor is checking your new plan
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {p.reviewer && p.reviewer !== '—' ? p.reviewer : 'Your mentor'} is reviewing{' '}
            <strong className="font-semibold text-ink">
              {SUBJECT_NAME[r.subject]} {r.from} → {r.to}
            </strong>
            , drafted {formatRelative(r.createdAt)}. {p.active ? 'Keep following your current plan until it is approved.' : 'Its tasks open once it is approved.'} Most plans are checked within a day.
          </p>
          {p.reviewFocus.length > 0 && p.active && (
            <div className="mt-3">
              <p className="text-caption font-semibold uppercase tracking-wider text-ink-3">Planned focus</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {p.reviewFocus.map((f) => (
                  <li key={f.topicId} className="inline-flex items-center gap-1.5 rounded-full border border-review/15 bg-white px-3 py-1 text-sm text-ink">
                    {f.topicName}
                    <span className="tabular text-caption font-semibold text-success-text">+{f.expectedGain.toFixed(1)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ focus topics */

const SEGMENT = ['bg-primary-600', 'bg-primary-400', 'bg-gold-500', 'bg-primary-300', 'bg-primary-200']

function FocusTopics({ p, plan, focus, preview }: { p: P; plan: Plan; focus: P['focus']; preview: boolean }) {
  if (!focus.length) return null
  const total = Number(focus.reduce((s, f) => s + f.expectedGain, 0).toFixed(1))
  const target = Math.max(1, plan.to - plan.from)
  const scale = Math.max(total, target) * 1.1
  const enough = total >= target
  return (
    <Card>
      <CardHeader title="Focus topics" subtitle={preview ? 'What the new plan works on' : 'Why each topic was picked and the marks it can add'} />
      <ol className="mt-2 divide-y divide-line">
        {focus.map((f, i) => (
          <li key={f.topicId} className="flex gap-3 py-4">
            <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-caption font-bold text-primary-700" aria-label={`Priority ${i + 1}`}>
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{f.topicName}</p>
                  <p className="truncate text-caption text-ink-3">{f.chapterName}</p>
                </div>
                <span className="tabular inline-flex h-7 shrink-0 items-center rounded-full bg-success-subtle px-2.5 text-sm font-semibold text-success-text">
                  +{f.expectedGain.toFixed(1)}
                  <span className="sr-only"> marks expected</span>
                </span>
              </div>
              <p className="mt-2 flex items-start gap-2 text-sm text-ink-2">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden />
                <span>
                  <span className="sr-only">Why: </span>
                  {f.reason}
                </span>
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <MasteryBar value={f.now} size="xs" className="flex-1" />
                {!preview && !p.locked && (
                  <Link
                    to={paths.practice(f.topicId)}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                  >
                    <Flag className="size-4" aria-hidden /> Practise
                    <span className="sr-only"> {f.topicName}</span>
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-1 rounded-2xl bg-gray-50 p-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-ink-2">
            Expected gain <span className="tabular ml-1 font-display text-2xl font-semibold text-ink">+{total.toFixed(1)}</span> marks
          </p>
          <p className="text-sm text-ink-2">
            Target <span className="tabular font-semibold text-ink">+{target}</span> ({plan.from} → {plan.to})
          </p>
        </div>
        <div className="relative mt-3 pt-1" role="img" aria-label={`Expected gain ${total.toFixed(1)} marks against a target of ${target} marks`}>
          <div className="flex h-3 overflow-hidden rounded-full bg-gray-200">
            {focus.map((f, i) => (
              <span key={f.topicId} className={cn('h-full border-r-2 border-gray-50 last:border-r-0', SEGMENT[i % SEGMENT.length])} style={{ width: `${(f.expectedGain / scale) * 100}%` }} />
            ))}
          </div>
          <span className="absolute -bottom-1 top-0 w-0.5 rounded-full bg-navy-950" style={{ left: `${(target / scale) * 100}%` }} aria-hidden />
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden>
          {focus.map((f, i) => (
            <li key={f.topicId} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-sm', SEGMENT[i % SEGMENT.length])} />
              {f.topicName}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded-full bg-navy-950" /> Target
          </li>
        </ul>
        <p className={cn('mt-3 flex items-center gap-1.5 text-sm font-semibold', enough ? 'text-success-text' : 'text-warning-text')}>
          {enough ? <CheckCircle2 className="size-4" aria-hidden /> : <Target className="size-4" aria-hidden />}
          {enough ? `Enough to reach ${plan.to} if you finish the plan.` : `${(target - total).toFixed(1)} marks short of the target. Extra practice on these topics closes the gap.`}
        </p>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ weekly tasks */

function WeeklyTasks({ p, plan, preview }: { p: P; plan: Plan; preview: boolean }) {
  const tasks = plan.tasks
  const done = tasks.filter((t) => t.done).length
  const left = tasks.filter((t) => !t.done).reduce((s, t) => s + t.minutes, 0)
  const groups = p.week.days.map((day) => ({ ...day, tasks: tasks.filter((t) => t.day === day.day) }))
  const testDayLong = WEEKDAY_LONG[p.s.testDay]
  const testDayTasks = tasks.filter((t) => !p.week.days.some((x) => x.day === t.day))
  const pastDays = new Set(p.week.days.filter((x) => x.isPast).map((x) => x.day))
  const behind = preview ? 0 : tasks.filter((t) => !t.done && pastDays.has(t.day)).length

  const onToggle = (t: PlanTask) => {
    toggleTask(plan.id, t.id)
    if (t.done) return
    const dayLeft = tasks.filter((x) => x.day === t.day && !x.done && x.id !== t.id).length
    const allLeft = tasks.filter((x) => !x.done && x.id !== t.id).length
    if (allLeft === 0) toast.success('Every task this week is done', { description: `You are ready for your ${testDayLong} test.` })
    else if (dayLeft === 0) toast.success(`${WEEKDAY_LONG[t.day]}'s tasks are done`, { description: `${pluralize(allLeft, 'task')} left this week.` })
  }

  const renderTask = (t: PlanTask) => (
    <li key={t.id}>
      <TaskItem
        title={t.title}
        type={t.type}
        done={t.done}
        minutes={t.minutes}
        meta={t.chapterId ? p.d.chapters.find((c) => c.id === t.chapterId)?.name : undefined}
        readOnly={preview}
        onToggle={() => onToggle(t)}
        startTo={taskPath(p.d, t)}
      />
    </li>
  )

  return (
    <Card padded={false}>
      <div className="p-4 sm:p-5">
        <CardHeader
          title={preview ? 'Tasks in the new plan' : "This week's tasks"}
          subtitle={
            preview ? (
              'They open once your mentor approves the plan'
            ) : (
              <>
                {done} of {tasks.length} done{left ? ` · ${formatMinutes(left)} left` : ''}
                {behind > 0 && <span className="font-semibold text-warning-text"> · {pluralize(behind, 'task')} from earlier days</span>}
              </>
            )
          }
          action={
            !preview && done === tasks.length && tasks.length > 0 ? (
              <Badge tone="success" icon={<Check aria-hidden />}>
                All done
              </Badge>
            ) : undefined
          }
        />
        {!preview && tasks.length > 0 && <ProgressBar value={done} max={tasks.length} tone="success" size="sm" className="mt-3" label={`${done} of ${tasks.length} tasks done`} />}
      </div>

      <ol className="border-t border-line">
        {groups.map((g) => {
          const n = g.tasks.length
          const nDone = g.tasks.filter((t) => t.done).length
          const mins = g.tasks.reduce((s, t) => s + t.minutes, 0)
          const allDone = n > 0 && nDone === n
          return (
            <li
              key={g.day}
              aria-current={g.isToday ? 'date' : undefined}
              className={cn('border-b border-line px-4 py-3 sm:px-5', g.isToday && 'bg-primary-50/60 shadow-[inset_3px_0_0_var(--color-primary-600)]')}
            >
              <div className="flex items-center gap-3">
                <span className={cn('flex w-11 shrink-0 flex-col items-center rounded-xl py-1.5 leading-none', g.isToday ? 'bg-primary-600 text-white' : allDone ? 'bg-success-subtle text-success-text' : 'bg-gray-100 text-ink-2')} aria-hidden>
                  <span className="text-[11px] font-semibold uppercase tracking-wide">{g.day}</span>
                  <span className="tabular mt-0.5 font-display text-lg font-semibold">{g.date.getDate()}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    {WEEKDAY_LONG[g.day]}
                    <span className="sr-only">, {formatWeekdayDate(g.date)}</span>
                    {g.isToday && <Badge tone="primary">Today</Badge>}
                  </h3>
                  <p className="text-caption text-ink-3">
                    {n ? `${preview ? pluralize(n, 'task') : `${nDone} of ${n} done`} · ${formatMinutes(mins)}` : 'No tasks · rest or revise'}
                  </p>
                </div>
                {allDone && !preview && (
                  <span className="flex shrink-0 items-center gap-1 text-caption font-semibold text-success-text">
                    <CheckCircle2 className="size-4" aria-hidden /> Done
                  </span>
                )}
              </div>
              {n > 0 && <CardList className="mt-1 sm:pl-14">{g.tasks.map(renderTask)}</CardList>}
            </li>
          )
        })}

        <li aria-current={p.testToday ? 'date' : undefined} className={cn('px-4 py-3.5 sm:px-5', p.testToday && 'bg-gold-50 shadow-[inset_3px_0_0_var(--color-gold-500)]')}>
          <div className="flex items-center gap-3">
            <span className={cn('flex w-11 shrink-0 flex-col items-center rounded-xl py-1.5 leading-none', p.testToday ? 'bg-gold-500 text-navy-950' : 'bg-gold-50 text-gold-700')} aria-hidden>
              <span className="text-[11px] font-semibold uppercase tracking-wide">{p.s.testDay}</span>
              <span className="tabular mt-0.5 font-display text-lg font-semibold">{p.week.testDate.getDate()}</span>
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {testDayLong} · Weekly tests
                <span className="sr-only">, {formatWeekdayDate(p.week.testDate)}</span>
                {p.testToday && <Badge tone="accent">Today</Badge>}
              </h3>
              <p className="text-caption text-ink-3">{p.subjects.map((s) => SUBJECT_NAME[s]).join(', ')} and a combined test</p>
            </div>
            <Link to={paths.tests} className={buttonClasses(p.testToday && p.openTests > 0 ? 'primary' : 'secondary', 'sm')}>
              {p.testToday && p.openTests > 0 ? 'Take test' : 'Tests'}
            </Link>
          </div>
          {testDayTasks.length > 0 && <CardList className="mt-1 sm:pl-14">{testDayTasks.map(renderTask)}</CardList>}
        </li>
      </ol>
    </Card>
  )
}

/* ------------------------------------------------------------------ completed: while you wait */

function WhileYouWait({ p }: { p: P }) {
  return (
    <Card>
      <EmptyState
        compact
        icon={<Sparkles />}
        title="Your next plan is on its way"
        body="The planner has drafted it from your last weekly test. It appears here as soon as your mentor approves it."
      />
      {p.weak.length > 0 && (
        <div className="border-t border-line pt-4">
          <h2 className="t-h3 text-ink">Practise while you wait</h2>
          <p className="mt-0.5 text-sm text-ink-3">The topics that can add the most marks</p>
          <CardList className="mt-2">
            {p.weak.map((w) => (
              <li key={w.topic.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{w.topic.name}</p>
                  <p className="truncate text-caption text-ink-3">{w.chapter.name}</p>
                  <MasteryBar value={w.mastery} size="xs" className="mt-2" />
                </div>
                {!p.locked && (
                  <Link to={paths.practice(w.topic.id)} className={buttonClasses('secondary', 'sm')}>
                    Practise<span className="sr-only"> {w.topic.name}</span>
                  </Link>
                )}
              </li>
            ))}
          </CardList>
        </div>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ side cards */

function NextTestCard({ p }: { p: P }) {
  const open = p.testToday && p.openTests > 0 && !p.locked
  return (
    <Card>
      <div className="flex items-start gap-3">
        <IconCircle tone="accent">
          <CalendarDays />
        </IconCircle>
        <div className="min-w-0">
          <h2 className="t-h3 text-ink">{p.isNew ? 'First weekly test' : 'Next weekly test'}</h2>
          <p className="text-sm text-ink-3">Your test day is {WEEKDAY_LONG[p.s.testDay]}</p>
        </div>
      </div>
      <p className="tabular mt-4 font-display text-[28px] font-semibold leading-9 text-ink">{formatWeekdayDate(p.week.testDate)}</p>
      <p className={cn('text-sm font-semibold', p.testToday ? 'text-gold-700' : 'text-primary-700')}>{relativeDay(p.week.testDate)}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tests that day">
        {p.subjects.map((s) => (
          <li key={s}>
            <Badge>{SUBJECT_NAME[s]}</Badge>
          </li>
        ))}
        <li>
          <Badge>Combined</Badge>
        </li>
      </ul>
      <p className="mt-3 text-caption text-ink-3">Each subject test is marked out of 100 in the {p.exam} pattern. Your result updates your plan.</p>
      <Link to={paths.tests} className={buttonClasses(open ? 'primary' : 'secondary', 'md', 'mt-4 w-full')}>
        {open ? 'Take weekly test' : 'Go to tests'}
      </Link>
    </Card>
  )
}

function HistoryCard({ p }: { p: P }) {
  const multi = new Set(p.history.map((h) => h.plan.subject)).size > 1
  return (
    <Card>
      <CardHeader
        title="Plan history"
        subtitle={p.history.length > 1 ? `${pluralize(p.history.length, 'milestone')} so far` : undefined}
        action={
          <Link to={paths.progress} className="text-sm font-semibold text-primary-700 hover:underline">
            Progress
          </Link>
        }
      />
      {p.history.length ? (
        <MilestoneTimeline d={p.d} items={p.history} lastScore={p.lastScore} showSubject={multi} className="mt-4" />
      ) : (
        <EmptyState compact icon={<Target />} title="No milestones yet" body="Your past milestones and results will show here." />
      )}
    </Card>
  )
}

function HowItWorks({ p }: { p: P }) {
  const steps = [
    { icon: BookOpen, text: 'Study the tasks for each day' },
    { icon: ClipboardCheck, text: `Take the weekly test on ${WEEKDAY_LONG[p.s.testDay]}` },
    { icon: Sparkles, text: 'GurukulAI drafts your next plan from the result' },
    { icon: UserCheck, text: 'Your mentor checks it before you see it' },
  ]
  return (
    <section aria-labelledby="how-title" className="rounded-card bg-brand-soft p-4 ring-1 ring-line sm:p-5">
      <h2 id="how-title" className="font-display text-base font-semibold text-ink">
        How your plan works
      </h2>
      <ol className="mt-3 space-y-2.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3 text-sm text-ink-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary-700 shadow-card" aria-hidden>
              <s.icon className="size-4" />
            </span>
            {s.text}
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ------------------------------------------------------------------ new student: starter */

function starterSteps(c: Chapter, prog: P['starterProgress']) {
  const t0 = c.topics[0]
  return [
    { icon: BookOpen, title: 'Read the textbook chapter', meta: prog?.textbookRead ? `${prog.textbookRead}% read` : '35 min', done: (prog?.textbookRead ?? 0) >= 100, to: paths.textbook(c) },
    { icon: PenLine, title: 'Read the short notes', meta: '20 min', done: !!prog?.notesRead, to: paths.notes(c) },
    { icon: PlayCircle, title: 'Watch the video lecture', meta: prog?.videoWatched ? `${prog.videoWatched}% watched` : '25 min', done: (prog?.videoWatched ?? 0) >= 90, to: paths.video(c) },
    { icon: Flag, title: t0 ? `Practise ${t0.name}` : 'Practise the chapter', meta: prog?.practiceDone ? `${prog.practiceDone} questions done` : '30 min', done: (prog?.practiceDone ?? 0) > 0, to: t0 ? paths.practice(t0.id) : paths.chapter(c) },
    { icon: ClipboardCheck, title: 'Take the chapter test', meta: prog?.chapterTestScore != null ? `Scored ${prog.chapterTestScore}` : '40 min', done: prog?.chapterTestScore != null, to: `${paths.chapter(c)}?start=test` },
  ]
}

function StarterView({ p }: { p: P }) {
  const c = p.starterChapter
  const steps = c ? starterSteps(c, p.starterProgress) : []
  const done = steps.filter((s) => s.done).length
  const next = steps.find((s) => !s.done)
  return (
    <div className="space-y-6">
      <section aria-labelledby="plan-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 size-72 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-white/75">Starter plan</span>
          <Badge className="bg-white/15 text-white">Same for every student</Badge>
        </div>
        <h1 id="plan-title" className="relative mt-3 font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
          Start with Chapter 1
        </h1>
        <p className="relative mt-2 max-w-2xl text-white/85">
          {c ? (
            <>
              {SUBJECT_NAME[c.subject]} · <span className="font-semibold text-white">{c.name}</span>.{' '}
            </>
          ) : null}
          Every student begins here. Finish the chapter and its test, and we will find your weak topics and build your own plan, checked by a mentor.
        </p>
        <div className="relative mt-5 flex flex-wrap items-center gap-3">
          {next && !p.locked && (
            <Link to={next.to} className={buttonClasses('inverse', 'md')}>
              {done ? 'Continue' : 'Start Chapter 1'} <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          <p className="text-sm text-white/75">
            <span className="tabular font-semibold text-white">
              {done} of {steps.length}
            </span>{' '}
            steps done
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <Locked locked={p.locked}>
            <Card>
              <CardHeader title="Your first steps" subtitle="Do them in order. Each one ticks itself when you finish it." />
              {c ? (
                <>
                  <ProgressBar value={done} max={steps.length} tone="success" className="mt-3" label={`${done} of ${steps.length} steps done`} />
                  <ol className="mt-2 divide-y divide-line">
                    {steps.map((s, i) => (
                      <li key={s.title} className="flex items-center gap-3 py-3">
                        <span
                          className={cn('tabular flex size-7 shrink-0 items-center justify-center rounded-full text-caption font-bold', s.done ? 'bg-success text-white' : 'border-2 border-line-strong text-ink-3')}
                          aria-label={s.done ? 'Done' : `Step ${i + 1}, not done`}
                        >
                          {s.done ? <Check className="size-4" aria-hidden /> : i + 1}
                        </span>
                        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', s.done ? 'bg-gray-100 text-ink-3' : 'bg-primary-50 text-primary-700')} aria-hidden>
                          <s.icon className="size-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className={cn('font-semibold leading-snug', s.done ? 'text-ink-3 line-through decoration-gray-300' : 'text-ink')}>{s.title}</p>
                          <p className="text-caption text-ink-3">{s.meta}</p>
                        </div>
                        {!s.done && (
                          <Link to={s.to} className="inline-flex h-9 shrink-0 items-center rounded-[10px] bg-primary-50 px-3 text-sm font-semibold text-primary-700 hover:bg-primary-100">
                            Start<span className="sr-only"> {s.title}</span>
                          </Link>
                        )}
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <EmptyState compact icon={<BookOpen />} title="Your syllabus is loading" body="Open Learn to see your chapters." action={<Link to={paths.learn} className={buttonClasses('primary', 'md')}>Open Learn</Link>} />
              )}
            </Card>
          </Locked>
        </div>
        <aside className="min-w-0 space-y-6" aria-label="Test and how it works">
          <NextTestCard p={p} />
          <HowItWorks p={p} />
        </aside>
      </div>
    </div>
  )
}
