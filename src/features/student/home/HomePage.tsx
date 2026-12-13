import { Link } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Flag,
  Hourglass,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, WEEKDAY_LONG, type ChapterProgress, type PlanTask } from '@/data/types'
import { currentPlan, isLocked, lastScores, scoreSeries, studentOf, weakTopics, findChapter, subscriptionOf } from '@/data/services/students'
import { testStatus, toggleTask } from '@/data/services/loop'
import { weekdayOf, nextWeekday, isSameDay } from '@/data/time'
import { Card, CardHeader, CardList } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState, ProgressBar } from '@/components/ui/feedback'
import { MasteryBar } from '@/components/common/mastery'
import { TaskItem } from '@/components/common/learning'
import { Locked, PlanStatusBadge } from '@/components/common/status'
import { formatDate, formatMinutes, formatWeekdayDate, signed } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths, taskPath } from '../paths'

/* ------------------------------------------------------------------ data */

function homeData(d: DB, id: string) {
  const s = studentOf(d, id)
  const { active, review } = currentPlan(d, id)
  const plan = active ?? review
  const today = weekdayOf()
  const testToday = s.testDay === today
  const nextTest = nextWeekday(s.testDay)

  const series = plan ? scoreSeries(d, id, plan.subject).filter((x) => !x.missed) : []
  const lastScore = series[series.length - 1]?.score ?? null

  // Today's tasks; if the plan has none today, the next day that has some.
  let taskDay = today
  let tasks: PlanTask[] = []
  if (active) {
    tasks = active.tasks.filter((t) => t.day === today)
    if (!tasks.length) {
      const order: (typeof today)[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      const start = order.indexOf(today)
      for (let i = 1; i < 7 && !tasks.length; i++) {
        const day = order[(start + i) % 7]
        tasks = active.tasks.filter((t) => t.day === day)
        if (tasks.length) taskDay = day
      }
    }
  }

  const weeklyTests = d.tests.filter((t) => t.studentId === id && (t.kind === 'weekly' || t.kind === 'combined'))
  const openTests = weeklyTests.filter((t) => testStatus(d, t) === 'available')
  const missed = weeklyTests
    .filter((t) => testStatus(d, t) === 'missed' && t.scheduledFor && Date.now() - new Date(t.scheduledFor).getTime() < 8 * 86400000)
    .sort((a, b) => (b.scheduledFor ?? '').localeCompare(a.scheduledFor ?? ''))[0]

  const continueItems = d.progress
    .filter((p): p is ChapterProgress & { lastOpened: NonNullable<ChapterProgress['lastOpened']> } => p.studentId === id && !!p.lastOpened)
    .sort((a, b) => b.lastOpened.at.localeCompare(a.lastOpened.at))
    .slice(0, 3)
    .map((p) => ({ p, chapter: findChapter(d, p.chapterId) }))
    .filter((x) => x.chapter)

  const scores = lastScores(d, id)
  const lastDate = scores.reduce<string | null>((m, x) => (!m || x.last.date > m ? x.last.date : m), null)
  const lastSet = scores.filter((x) => lastDate && isSameDay(x.last.date, lastDate))

  return {
    s,
    plan,
    active,
    review,
    today,
    testToday,
    nextTest,
    lastScore,
    tasks,
    taskDay,
    openTests,
    missed,
    continueItems,
    weak: weakTopics(d, id, { limit: 5 }),
    lastSet,
    lastDate,
    isNew: !d.weeklyScores.some((w) => w.studentId === id),
    locked: isLocked(d, id),
    sub: subscriptionOf(d, id),
    mentorName: d.users.find((u) => u.id === (active?.approvedBy ?? s.mentorId))?.name,
    d,
  }
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function daysUntil(iso: string) {
  const a = new Date()
  a.setHours(0, 0, 0, 0)
  const b = new Date(iso)
  b.setHours(0, 0, 0, 0)
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

/* ------------------------------------------------------------------ page */

/** ST-05 Home: milestone, today's tasks, continue learning, weak topics, last weekly test, quick links. */
export default function HomePage() {
  const user = useUser()
  usePageMeta({ title: 'Home', hideDesktopTitle: true })
  const h = useDb((d) => homeData(d, user.id), [user.id])
  const first = user.name.split(' ')[0]
  const days = daysUntil(h.nextTest)
  const testLine = h.testToday ? 'Your weekly test is today' : days === 1 ? 'Your weekly test is tomorrow' : `Weekly test on ${WEEKDAY_LONG[h.s.testDay]}`

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-3">{formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="t-h1 mt-0.5 text-ink">
            {greeting()}, {first}
          </h1>
        </div>
        <p className="flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold text-ink-2 shadow-card">
          <CalendarDays className="size-4 text-primary-600" aria-hidden />
          {testLine}
        </p>
      </header>

      {h.missed && !h.testToday && (
        <Banner
          tone="warning"
          icon={<TriangleAlert />}
          title={`You missed the weekly test on ${formatWeekdayDate(h.missed.scheduledFor!)}`}
          action={
            <Link to={paths.tests} className={buttonClasses('secondary', 'sm')}>
              See tests
            </Link>
          }
        >
          Your plan stays the same this week. The next test is on {formatWeekdayDate(h.nextTest)}.
        </Banner>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------------------------------------------------------------- left */}
        <div className="min-w-0 space-y-6">
          <MilestoneCard h={h} days={days} />

          <Locked locked={h.locked}>
            <TodayTasks h={h} />
          </Locked>

          <Locked locked={h.locked} compact>
            <ContinueLearning h={h} />
          </Locked>
        </div>

        {/* ---------------------------------------------------------------- right */}
        <div className="min-w-0 space-y-6">
          <Locked locked={h.locked} compact>
            <WeakTopics h={h} />
          </Locked>
          <LastWeeklyTest h={h} />
          <QuickLinks h={h} />
        </div>
      </div>
    </div>
  )
}

type H = ReturnType<typeof homeData>

/* ------------------------------------------------------------------ 1 Milestone card */

function MilestoneCard({ h, days }: { h: H; days: number }) {
  const plan = h.plan
  if (!plan) {
    return (
      <Card className="bg-brand-soft">
        <EmptyState
          compact
          icon={<Sparkles />}
          title="Your plan is being prepared"
          body="Open your syllabus and start Chapter 1 while we set things up."
          action={
            <Link to={paths.learn} className={buttonClasses('primary', 'md')}>
              Start learning
            </Link>
          }
        />
      </Card>
    )
  }
  const starter = plan.source === 'starter' && h.isNew
  const score = h.lastScore ?? plan.from
  const pct = Math.max(0, Math.min(100, ((score - plan.from) / Math.max(1, plan.to - plan.from)) * 100))
  const toGo = Math.max(0, plan.to - score)

  return (
    <section aria-labelledby="milestone-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 right-24 size-64 rounded-full bg-gold-500/25 blur-3xl" />

      <div className="relative flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-white/75">{starter ? 'Starter plan' : `${SUBJECT_NAME[plan.subject]} milestone`}</span>
        <PlanStatusBadge status={plan.status} className="bg-white/15 text-white" />
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-caption font-semibold text-white ring-1 ring-white/20">
          <CalendarDays className="size-3.5" aria-hidden />
          {h.testToday ? 'Test today' : `Test in ${days} ${days === 1 ? 'day' : 'days'}`}
        </span>
      </div>

      {starter ? (
        <div className="relative mt-4 max-w-xl">
          <h2 id="milestone-title" className="font-display text-[28px] font-semibold leading-9 sm:text-[32px] sm:leading-10">
            Start with Chapter 1
          </h2>
          <p className="mt-2 text-white/80">Every student begins here. Take your first chapter test and we will find your weak topics and build your own plan.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={paths.learn} className={buttonClasses('inverse', 'md')}>
              Open Chapter 1 <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <h2 id="milestone-title" className="relative mt-3 font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
            {SUBJECT_NAME[plan.subject]} <span className="tabular">{plan.from}</span>
            <ArrowRight className="mx-2 inline size-7 align-[-4px] text-gold-500" aria-label="to" />
            <span className="tabular">{plan.to}</span> marks
          </h2>

          <div className="relative mt-5">
            <div className="flex items-end justify-between text-sm">
              <span>
                <span className="block text-caption text-white/65">Last weekly test</span>
                <span className="tabular font-display text-2xl font-semibold">{h.lastScore ?? '—'}</span>
              </span>
              <span className="text-right">
                <span className="block text-caption text-white/65">Target</span>
                <span className="tabular font-display text-2xl font-semibold text-gold-500">{plan.to}</span>
              </span>
            </div>
            <ProgressBar value={pct} tone="accent" size="md" className="mt-2 bg-white/20" label={`${Math.round(pct)}% of the way to ${plan.to} marks`} />
            <p className="mt-2 text-sm text-white/80">{toGo === 0 ? 'Target reached. Keep it up in the next test.' : `${toGo} more ${toGo === 1 ? 'mark' : 'marks'} to reach your target.`}</p>
          </div>
        </>
      )}

      {h.review && (
        <div className="relative mt-5 flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15">
          <Hourglass className="mt-0.5 size-5 shrink-0 text-gold-500" aria-hidden />
          <p className="text-sm text-white/90">
            <span className="font-semibold text-white">A mentor is checking your new plan</span> ({SUBJECT_NAME[h.review.subject]} {h.review.from} → {h.review.to}). Keep following this plan until it is approved.
          </p>
        </div>
      )}

      <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
        <p className="flex items-center gap-2 text-sm text-white/75">
          {h.active?.approvedByName || h.mentorName ? (
            <>
              <ShieldCheck className="size-4 text-white/80" aria-hidden /> Approved by {h.active?.approvedByName ?? h.mentorName}
            </>
          ) : (
            <>
              <Sparkles className="size-4 text-white/80" aria-hidden /> Made for you by GurukulAI
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {h.openTests.length > 0 && !h.locked && (
            <Link to={paths.tests} className={cn(buttonClasses('primary', 'sm'), 'bg-gold-500 text-navy-950 hover:bg-gold-300')}>
              Take weekly test
            </Link>
          )}
          <Link to={paths.plan} className={buttonClasses('inverse', 'sm')}>
            See my plan
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 2 Today's tasks */

function TodayTasks({ h }: { h: H }) {
  const done = h.tasks.filter((t) => t.done).length
  const minutes = h.tasks.filter((t) => !t.done).reduce((s, t) => s + t.minutes, 0)
  const isToday = h.taskDay === h.today
  return (
    <Card>
      <CardHeader
        title={isToday ? "Today's tasks" : `Next tasks · ${WEEKDAY_LONG[h.taskDay]}`}
        subtitle={h.tasks.length ? `${done} of ${h.tasks.length} done${minutes ? ` · ${formatMinutes(minutes)} left` : ''}` : undefined}
        action={
          <Link to={paths.plan} className="text-sm font-semibold text-primary-700 hover:underline">
            Full week
          </Link>
        }
      />
      {h.tasks.length ? (
        <>
          <ProgressBar value={done} max={h.tasks.length} tone="success" size="xs" className="mt-3" label="Tasks done" />
          <CardList className="mt-1">
            {h.tasks.map((t) => (
              <li key={t.id}>
                <TaskItem
                  title={t.title}
                  type={t.type}
                  done={t.done}
                  minutes={t.minutes}
                  meta={t.chapterId ? h.d.chapters.find((c) => c.id === t.chapterId)?.name : undefined}
                  onToggle={() => h.active && toggleTask(h.active.id, t.id)}
                  startTo={taskPath(h.d, t)}
                />
              </li>
            ))}
          </CardList>
        </>
      ) : (
        <EmptyState
          compact
          icon={<ClipboardCheck />}
          title="No tasks today"
          body="Take a break, or practise one of your weak topics."
          action={
            h.weak[0] && (
              <Link to={paths.practice(h.weak[0].topic.id)} className={buttonClasses('secondary', 'sm')}>
                Practise {h.weak[0].topic.name}
              </Link>
            )
          }
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ 3 Continue learning */

const KIND = {
  textbook: { icon: BookOpen, label: 'Textbook', verb: 'Continue reading', to: paths.textbook },
  notes: { icon: PenLine, label: 'Notes', verb: 'Open notes', to: paths.notes },
  video: { icon: PlayCircle, label: 'Video', verb: 'Resume video', to: paths.video },
} as const

function ContinueLearning({ h }: { h: H }) {
  if (!h.continueItems.length) return null
  return (
    <section aria-labelledby="continue-title">
      <h2 id="continue-title" className="t-h3 mb-3 text-ink">
        Continue learning
      </h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {h.continueItems.map(({ p, chapter }) => {
          const k = KIND[p.lastOpened.kind]
          const pct = p.lastOpened.kind === 'textbook' ? p.textbookRead : p.lastOpened.kind === 'video' ? p.videoWatched : p.notesRead ? 100 : 30
          return (
            <li key={p.chapterId}>
              <Link
                to={k.to(chapter!)}
                className="group flex h-full flex-col rounded-card border border-line bg-card p-4 shadow-card transition-[box-shadow,border-color] hover:border-primary-200 hover:shadow-raised"
              >
                <span className="flex items-center gap-2 text-caption font-semibold text-ink-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                    <k.icon className="size-4" aria-hidden />
                  </span>
                  {k.label} · {SUBJECT_NAME[chapter!.subject]}
                </span>
                <span className="mt-3 line-clamp-2 font-semibold text-ink">{chapter!.name}</span>
                <span className="mt-auto pt-3">
                  <ProgressBar value={pct} size="xs" label={`${pct}% done`} />
                  <span className="mt-2 flex items-center justify-between text-caption">
                    <span className="tabular text-ink-3">{pct}% done</span>
                    <span className="flex items-center gap-1 font-semibold text-primary-700">
                      {k.verb} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ------------------------------------------------------------------ 4 Weak topics */

function WeakTopics({ h }: { h: H }) {
  return (
    <Card>
      <CardHeader
        title="Weak topics"
        subtitle={h.weak.length ? 'Ranked by marks you can gain' : undefined}
        action={
          h.weak.length ? (
            <Link to={paths.progress} className="text-sm font-semibold text-primary-700 hover:underline">
              See all
            </Link>
          ) : undefined
        }
      />
      {h.weak.length ? (
        <CardList className="mt-2">
          {h.weak.map((w) => (
            <li key={w.topic.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{w.topic.name}</p>
                <p className="truncate text-caption text-ink-3">
                  {SUBJECT_NAME[w.chapter.subject]} · {w.chapter.name}
                </p>
                <MasteryBar value={w.mastery} size="xs" className="mt-2" />
              </div>
              <Link
                to={paths.practice(w.topic.id)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
              >
                <Flag className="size-4" aria-hidden /> Practise
              </Link>
            </li>
          ))}
        </CardList>
      ) : (
        <EmptyState compact icon={<Sparkles />} title="No weak topics yet" body="Take a chapter test and we will find the topics that need work." />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ 5 Last weekly test */

function LastWeeklyTest({ h }: { h: H }) {
  const resultTo = h.lastSet.find((x) => x.last.testId)?.last.testId
  return (
    <Card>
      <CardHeader
        title="Last weekly test"
        subtitle={h.lastDate ? formatWeekdayDate(h.lastDate) : undefined}
        action={
          resultTo ? (
            <Link to={paths.testResult(resultTo)} className="text-sm font-semibold text-primary-700 hover:underline">
              View result
            </Link>
          ) : undefined
        }
      />
      {h.lastSet.length ? (
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {h.lastSet.map((x) => {
            const up = x.change > 0
            const down = x.change < 0
            return (
              <li key={x.subject} className="rounded-xl bg-gray-50 px-3 py-3">
                <p className="truncate text-caption font-semibold text-ink-3">{SUBJECT_NAME[x.subject]}</p>
                <p className="tabular mt-1 font-display text-2xl font-semibold text-ink">
                  {x.last.score}
                  <span className="text-sm font-medium text-ink-3">/{x.last.max}</span>
                </p>
                <p className={cn('tabular mt-0.5 text-caption font-semibold', up ? 'text-success-text' : down ? 'text-danger-text' : 'text-ink-3')}>
                  {up ? '▲' : down ? '▼' : '•'} {x.change === 0 ? 'Same' : signed(x.change)}
                  <span className="sr-only"> marks from the week before</span>
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState compact icon={<ClipboardCheck />} title="No weekly test yet" body={`Your first weekly test is on ${formatWeekdayDate(h.nextTest)}.`} />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ 6 Quick links */

function QuickLinks({ h }: { h: H }) {
  const topWeak = h.weak[0]
  const items = [
    { label: 'Videos', icon: PlayCircle, to: paths.learn, tone: 'bg-primary-50 text-primary-700' },
    { label: 'Notes', icon: PenLine, to: paths.learn, tone: 'bg-gold-50 text-gold-700' },
    { label: 'Practice', icon: Flag, to: topWeak ? paths.practice(topWeak.topic.id) : paths.learn, tone: 'bg-success-subtle text-success-text' },
    { label: 'Tests', icon: ClipboardCheck, to: paths.tests, tone: 'bg-info-subtle text-info-text' },
    { label: 'Score', icon: ChartColumn, to: paths.progress, tone: 'bg-review-subtle text-review' },
  ]
  return (
    <Card>
      <h2 className="t-h3 text-ink">Quick links</h2>
      <ul className="mt-4 grid grid-cols-5 gap-1">
        {items.map((it) => (
          <li key={it.label}>
            <Link to={it.to} className="group flex flex-col items-center gap-2 rounded-xl py-2 text-caption font-semibold text-ink-2 hover:bg-gray-50 hover:text-ink">
              <span className={cn('flex size-11 items-center justify-center rounded-2xl transition-transform group-hover:-translate-y-0.5', it.tone)}>
                <it.icon className="size-5" aria-hidden />
              </span>
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
      {h.sub.status !== 'active' && h.sub.status !== 'none' && (
        <p className="mt-3 border-t border-line pt-3 text-caption text-ink-3">
          <Badge tone={h.sub.status === 'expired' ? 'danger' : 'warning'} dot className="mr-1.5">
            {h.sub.status === 'expired' ? 'Plan ended' : 'Plan ending'}
          </Badge>
          <Link to={paths.billing} className="font-semibold text-primary-700 hover:underline">
            Renew now
          </Link>
        </p>
      )}
    </Card>
  )
}
