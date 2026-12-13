import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, CalendarCheck, CalendarDays, CalendarX2, ChartNoAxesColumn, CheckCircle2, ClipboardCheck, Clock, Hourglass, ListChecks, Plus, ShieldCheck, Sparkles, Target, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, WEEKDAY_LONG, type TestStatus } from '@/data/types'
import { createChapterTest, testStatus } from '@/data/services/loop'
import { currentPlan, isLocked, masteryMap, chapterMastery, studentOf } from '@/data/services/students'
import { isSameDay } from '@/data/time'
import { Card, CardHeader, CardList } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState, ProgressBar } from '@/components/ui/feedback'
import { Modal, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { ChipGroup } from '@/components/ui/misc'
import { Locked, TestStatusBadge } from '@/components/common/status'
import { MasteryBar } from '@/components/common/mastery'
import { Sparkline, SUBJECT_COLOR } from '@/components/common/charts'
import { formatDate, formatDayMonth, formatWeekdayDate } from '@/lib/format'
import { cn, pluralize, sleep } from '@/lib/utils'
import { paths } from '../paths'
import {
  chaptersWithQuestions,
  inProgressAttempt,
  latestSubmitted,
  nextCycleDate,
  patternOf,
  plannedQuestionCount,
  secondsLeft,
  weeklySlots,
  type SlotKey,
  type WeeklySlot,
} from './test-data'
import { ScoreChange, SubjectMark } from './parts'

/* ------------------------------------------------------------------ data */

interface PastRow {
  key: string
  date: string
  subject: SlotKey
  score: number | null
  change: number | null
  missed: boolean
  testId?: string
  accuracy?: number
}

function testsData(d: DB, id: string) {
  const s = studentOf(d, id)
  const slots = weeklySlots(d, id)
  const counts: Record<string, number> = {}
  const left: Record<string, number> = {}
  for (const sl of slots) {
    if (!sl.test) continue
    counts[sl.test.id] = plannedQuestionCount(d, sl.test, id)
    const a = inProgressAttempt(d, sl.test.id, id)
    if (a) left[sl.test.id] = secondsLeft(sl.test, a)
  }
  const { active, review } = currentPlan(d, id)

  // Chapter tests
  const chapterTests = d.tests
    .filter((t) => t.studentId === id && t.kind === 'chapter')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((t) => {
      const status = testStatus(d, t)
      const a = inProgressAttempt(d, t.id, id)
      return { t, status, result: latestSubmitted(d, t.id, id)?.result ?? null, left: a ? secondsLeft(t, a) : null, chapter: d.chapters.find((c) => c.id === t.chapterId) ?? null }
    })
  const testedChapters = new Set(chapterTests.map((x) => x.t.chapterId))
  const withQuestions = chaptersWithQuestions(d, id)
  const canTest = new Set(withQuestions.map((x) => x.chapter.id))
  const earlier = d.progress
    .filter((p) => p.studentId === id && p.chapterTestScore != null && !testedChapters.has(p.chapterId))
    .map((p) => ({ score: p.chapterTestScore!, chapter: d.chapters.find((c) => c.id === p.chapterId) }))
    .filter((x): x is { score: number; chapter: NonNullable<typeof x.chapter> } => !!x.chapter)
    .sort((a, b) => a.chapter.subject.localeCompare(b.chapter.subject) || a.chapter.order - b.chapter.order)
  const mm = masteryMap(d, id)
  const pickable = withQuestions.map((x) => ({ ...x, mastery: chapterMastery(x.chapter, mm) }))

  // Past results: the weekly score series (every weekly and combined test), plus missed tests
  const scores = d.weeklyScores.filter((w) => w.studentId === id)
  const rows: PastRow[] = scores.map((w, i) => {
    const att = w.attemptId ? d.attempts.find((a) => a.id === w.attemptId) : undefined
    return { key: `${w.subject}-${w.date}-${i}`, date: w.date, subject: w.subject, score: w.missed ? null : w.score, change: null, missed: !!w.missed, testId: w.testId, accuracy: att?.result?.accuracy }
  })
  const seen = new Set(scores.map((w) => w.testId).filter(Boolean))
  for (const t of d.tests) {
    if (t.studentId !== id || t.kind === 'chapter' || !t.scheduledFor || seen.has(t.id)) continue
    if (testStatus(d, t) === 'missed') rows.push({ key: t.id, date: t.scheduledFor, subject: t.kind === 'combined' ? 'combined' : t.subject!, score: null, change: null, missed: true, testId: t.id })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date))
  const lastBy = new Map<SlotKey, number>()
  for (const r of rows) {
    if (r.score == null) continue
    const prev = lastBy.get(r.subject)
    r.change = prev == null ? null : r.score - prev
    lastBy.set(r.subject, r.score)
  }
  const trend = slots.map((sl) => {
    const series = rows.filter((r) => r.subject === sl.key && r.score != null).map((r) => r.score!)
    const last = rows.filter((r) => r.subject === sl.key && r.score != null).pop()
    return { key: sl.key, label: sl.label, values: series, last: last ?? null }
  })

  return {
    s,
    slots,
    counts,
    left,
    plan: active ?? review,
    chapterTests,
    earlier,
    canTest,
    pickable,
    past: rows.reverse(),
    trend,
    nextCycle: nextCycleDate(d, id),
    pattern: patternOf(d, id),
    locked: isLocked(d, id),
  }
}

type T = ReturnType<typeof testsData>

function daysUntil(iso: string) {
  const a = new Date()
  a.setHours(0, 0, 0, 0)
  const b = new Date(iso)
  b.setHours(0, 0, 0, 0)
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

function whenText(iso: string) {
  const n = daysUntil(iso)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  return formatWeekdayDate(iso)
}

const TABS = ['weekly', 'chapter', 'past'] as const
type Tab = (typeof TABS)[number]

/* ------------------------------------------------------------------ page */

/** ST-14 Tests: weekly tests on the student's test day, chapter tests and past results. */
export default function TestsPage() {
  const user = useUser()
  usePageMeta({ title: 'Tests', hideDesktopTitle: true })
  const h = useDb((d) => testsData(d, user.id), [user.id])
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : 'weekly'
  const setTab = (v: string) => setParams(v === 'weekly' ? {} : { tab: v }, { replace: true })

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="t-h1 text-ink">Tests</h1>
          <p className="mt-1 max-w-xl text-ink-3">
            Weekly tests follow the {EXAM_META[h.s.exam].name} pattern. You are only compared with your own targets.
          </p>
        </div>
        <p className="flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-ink-2 shadow-card">
          <CalendarDays className="size-4 text-primary-600" aria-hidden />
          <span>
            Your test day: <span className="font-semibold text-ink">{WEEKDAY_LONG[h.s.testDay]}</span>
          </span>
          <span aria-hidden className="text-ink-3">
            ·
          </span>
          <Link to="/settings" className="font-semibold text-primary-700 hover:underline" aria-label="Change your weekly test day">
            Change
          </Link>
        </p>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="weekly">Weekly</TabsTrigger>
          <TabsTrigger value="chapter" count={h.chapterTests.length || undefined}>
            Chapter tests
          </TabsTrigger>
          <TabsTrigger value="past">Past results</TabsTrigger>
        </TabsList>

        <TabsContent value="weekly" className="pt-5">
          <WeeklyTab h={h} onPast={() => setTab('past')} />
        </TabsContent>
        <TabsContent value="chapter" className="pt-5">
          <ChapterTab h={h} />
        </TabsContent>
        <TabsContent value="past" className="pt-5">
          <PastTab h={h} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

/* ------------------------------------------------------------------ Weekly */

function WeeklyTab({ h, onPast }: { h: T; onPast: () => void }) {
  const withTest = h.slots.filter((s) => s.test)
  const open = withTest.filter((s) => s.status === 'available' || s.status === 'in_progress')
  const doneToday = withTest.filter((s) => s.status === 'done' && s.test?.scheduledFor && isSameDay(s.test.scheduledFor, new Date()))
  const missedNow = withTest.filter((s) => s.status === 'missed')
  const recent = h.slots.filter((s) => s.recentMissed).map((s) => s.recentMissed!)
  const missedList = missedNow.length ? missedNow.map((s) => s.test!) : recent
  const upcoming = withTest.find((s) => s.status === 'upcoming')
  const subjects = h.slots.filter((s) => s.key !== 'combined')
  const combined = h.slots.find((s) => s.key === 'combined')

  return (
    <div className="space-y-6">
      <WeeklyHero h={h} open={open.length} doneToday={doneToday.length} total={withTest.length} upcomingDate={upcoming?.test?.scheduledFor} missed={missedNow.length > 0} />

      {missedList.length > 0 && (
        <Banner
          tone="warning"
          icon={<CalendarX2 />}
          title={
            missedList.length === 1
              ? `You missed the ${missedList[0].kind === 'combined' ? 'combined' : SUBJECT_NAME[missedList[0].subject!]} weekly test on ${formatWeekdayDate(missedList[0].scheduledFor!)}`
              : `You missed ${missedList.length} weekly tests on ${formatWeekdayDate(missedList[0].scheduledFor!)}`
          }
          action={
            <Button variant="secondary" size="sm" onClick={onPast}>
              See past results
            </Button>
          }
        >
          Your plan stays the same this week. Your next try is on {formatWeekdayDate(upcoming?.test?.scheduledFor ?? h.nextCycle)}.
        </Banner>
      )}

      <Locked locked={h.locked} title="Renew to take tests" body="Your plan has ended. Your scores and past results are saved.">
        <section aria-labelledby="weekly-subjects" className="space-y-4">
          <h2 id="weekly-subjects" className="sr-only">
            This week's tests
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {subjects.map((sl) => (
              <li key={sl.key}>
                <SlotCard h={h} slot={sl} />
              </li>
            ))}
          </ul>
          {combined && <CombinedCard h={h} slot={combined} />}
        </section>
      </Locked>

      <HowItWorks />
    </div>
  )
}

function WeeklyHero({ h, open, doneToday, total, upcomingDate, missed }: { h: T; open: number; doneToday: number; total: number; upcomingDate?: string; missed: boolean }) {
  let title: string
  let body: string
  let chip: string
  if (total === 0) {
    title = 'Your weekly tests are being set up'
    body = `They open every ${WEEKDAY_LONG[h.s.testDay]}, built from the topics you studied that week.`
    chip = `Next: ${formatWeekdayDate(h.nextCycle)}`
  } else if (open > 0) {
    title = 'Your weekly tests are open today'
    body = 'Take each test any time before midnight. Every result updates your topic mastery and shapes your next plan.'
    chip = `${total - open} of ${total} done`
  } else if (doneToday > 0) {
    title = 'All done for this week'
    body = 'Your results are in. A mentor will check your next plan before you see it.'
    chip = `Next: ${formatWeekdayDate(h.nextCycle)}`
  } else if (upcomingDate) {
    const n = daysUntil(upcomingDate)
    title = n === 1 ? 'Weekly tests open tomorrow' : `Weekly tests open ${WEEKDAY_LONG[h.s.testDay]}, ${formatDayMonth(upcomingDate)}`
    body = 'Follow this week’s plan to be ready. The tests come from the topics you studied this week.'
    chip = n === 1 ? 'In 1 day' : `In ${n} days`
  } else if (missed) {
    title = 'This week’s tests were missed'
    body = 'Your plan stays the same. You can try again on your next test day.'
    chip = `Next: ${formatWeekdayDate(h.nextCycle)}`
  } else {
    title = 'No tests open right now'
    body = `Weekly tests open every ${WEEKDAY_LONG[h.s.testDay]}.`
    chip = `Next: ${formatWeekdayDate(h.nextCycle)}`
  }
  const plan = h.plan
  const last = plan ? h.trend.find((x) => x.key === plan.subject)?.last?.score ?? null : null
  const pct = plan && last != null ? Math.max(0, Math.min(100, ((last - plan.from) / Math.max(1, plan.to - plan.from)) * 100)) : 0

  return (
    <section aria-labelledby="weekly-hero" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 right-32 size-64 rounded-full bg-gold-500/25 blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-caption font-semibold ring-1 ring-white/20">
            {open > 0 ? <span className="size-1.5 rounded-full bg-gold-500" aria-hidden /> : <CalendarDays className="size-3.5" aria-hidden />}
            {chip}
          </span>
          <h2 id="weekly-hero" className="mt-3 font-display text-[26px] font-semibold leading-8 sm:text-[32px] sm:leading-10">
            {title}
          </h2>
          <p className="mt-2 max-w-xl text-white/80">{body}</p>
          {h.pattern && (
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="size-4" aria-hidden /> One test per subject, plus a combined test
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ChartNoAxesColumn className="size-4" aria-hidden /> Marks +{h.pattern.marking.correct} / {h.pattern.marking.wrong === 0 ? 'no negative' : `−${Math.abs(h.pattern.marking.wrong)}`}
              </span>
            </p>
          )}
        </div>
        {plan && (
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
              <Target className="size-4 text-gold-500" aria-hidden /> This week’s target
            </p>
            <p className="mt-1 font-display text-xl font-semibold">
              {SUBJECT_NAME[plan.subject]} <span className="tabular">{plan.to}</span> marks
            </p>
            <ProgressBar value={pct} tone="accent" size="sm" className="mt-3 bg-white/20" label={`Last score ${last ?? 'not yet taken'}, target ${plan.to}`} />
            <p className="mt-2 flex justify-between text-caption text-white/70">
              <span>
                Last test <span className="tabular font-semibold text-white">{last ?? '—'}</span>
              </span>
              <span>
                Target <span className="tabular font-semibold text-gold-300">{plan.to}</span>
              </span>
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

function SlotMeta({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm text-ink-2">
      <span className="text-ink-3 [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      {children}
    </li>
  )
}

function SlotAction({ h, slot, block }: { h: T; slot: WeeklySlot; block?: boolean }) {
  const t = slot.test
  if (!t || !slot.status) return null
  const count = h.counts[t.id] ?? 0
  const cls = (v: 'primary' | 'secondary') => buttonClasses(v, 'md', cn(block && 'w-full'))
  switch (slot.status as TestStatus) {
    case 'available':
      return count > 0 ? (
        <Link to={paths.testStart(t.id)} className={cls('primary')}>
          Start test <ArrowRight aria-hidden />
        </Link>
      ) : (
        <Button variant="secondary" disabled block={block}>
          Paper being prepared
        </Button>
      )
    case 'in_progress':
      return (
        <Link to={paths.testAttempt(t.id)} className={cls('primary')}>
          Resume test <ArrowRight aria-hidden />
        </Link>
      )
    case 'upcoming':
      return (
        <Link to={paths.testStart(t.id)} className={cls('secondary')}>
          See instructions
        </Link>
      )
    case 'done':
      return (
        <Link to={paths.testResult(t.id)} className={cls('secondary')}>
          View result
        </Link>
      )
    case 'missed':
      return null
  }
}

function SlotStatusLine({ h, slot }: { h: T; slot: WeeklySlot }) {
  const t = slot.test!
  if (slot.status === 'in_progress') {
    const left = h.left[t.id] ?? 0
    return (
      <p className="flex items-center gap-1.5 text-sm font-semibold text-info-text">
        <Hourglass className="size-4" aria-hidden /> {left > 0 ? `${Math.max(1, Math.round(left / 60))} min left on the timer` : 'Time is up. Open it to submit.'}
      </p>
    )
  }
  if (slot.status === 'missed')
    return (
      <p className="text-sm text-ink-2">
        <span className="font-semibold text-danger-text">Not taken.</span> Your plan stays the same. Next try on {formatWeekdayDate(h.nextCycle)}.
      </p>
    )
  if (slot.status === 'upcoming') return <p className="text-sm text-ink-3">Opens {whenText(t.scheduledFor!).toLowerCase() === 'tomorrow' ? 'tomorrow' : `on ${formatWeekdayDate(t.scheduledFor!)}`}, for the whole day.</p>
  if (slot.status === 'available') return <p className="text-sm text-ink-3">Open until midnight today.</p>
  return null
}

function SlotCard({ h, slot }: { h: T; slot: WeeklySlot }) {
  const t = slot.test
  const isPlan = h.plan?.subject === slot.key
  if (!t || !slot.status) {
    return (
      <Card className="flex h-full flex-col">
        <div className="flex items-center gap-3">
          <SubjectMark subject={slot.key} />
          <p className="font-display text-lg font-semibold text-ink">{slot.label}</p>
        </div>
        <p className="mt-4 text-sm text-ink-3">No test scheduled yet. It is built on your test day from the topics you studied.</p>
      </Card>
    )
  }
  const count = h.counts[t.id] ?? 0
  const result = slot.status === 'done' ? slot : null
  return (
    <Card className={cn('flex h-full flex-col', slot.status === 'available' && 'border-primary-200 ring-4 ring-primary-600/5', slot.status === 'in_progress' && 'border-info/30')}>
      <div className="flex items-start gap-3">
        <SubjectMark subject={slot.key} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold leading-6 text-ink">{slot.label}</p>
          <p className="text-caption text-ink-3">Weekly test</p>
        </div>
        <TestStatusBadge status={slot.status} />
      </div>

      {result ? (
        <DoneScore h={h} slot={slot} />
      ) : (
        <ul className="mt-4 space-y-2">
          <SlotMeta icon={<CalendarDays />}>
            <span className={cn(daysUntil(t.scheduledFor!) === 0 && 'font-semibold text-ink')}>{whenText(t.scheduledFor!)}</span>
            {daysUntil(t.scheduledFor!) !== 0 && <span className="text-ink-3">· {formatDate(t.scheduledFor!, { day: 'numeric', month: 'short' })}</span>}
          </SlotMeta>
          <SlotMeta icon={<Clock />}>{t.durationMin} min</SlotMeta>
          <SlotMeta icon={<ListChecks />}>{count ? pluralize(count, 'question') : 'Questions are being added'}</SlotMeta>
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {isPlan && h.plan && (
          <Badge tone="accent" icon={<Target aria-hidden />}>
            Target {h.plan.to}
          </Badge>
        )}
        {slot.lastScore && slot.status !== 'done' && (
          <Badge tone="neutral">
            Last time <span className="tabular ml-1 font-bold text-ink">{slot.lastScore.score}</span>
          </Badge>
        )}
      </div>

      <div className="mt-auto space-y-3 pt-4">
        <SlotStatusLine h={h} slot={slot} />
        <SlotAction h={h} slot={slot} block />
      </div>
    </Card>
  )
}

function DoneScore({ h, slot, className }: { h: T; slot: WeeklySlot; className?: string }) {
  const tr = h.trend.find((x) => x.key === slot.key)
  const row = h.past.find((r) => r.testId === slot.test?.id)
  const score = row?.score ?? tr?.last?.score ?? null
  return (
    <div className={cn('mt-4 flex items-end justify-between gap-3 rounded-2xl bg-gray-50 px-4 py-3', className)}>
      <div>
        <p className="text-caption font-semibold text-ink-3">Your score</p>
        <p className="tabular font-display text-3xl font-semibold text-ink">
          {score ?? '—'}
          <span className="text-base font-medium text-ink-3">/100</span>
        </p>
      </div>
      <ScoreChange change={row?.change ?? null} className="pb-1.5 text-sm" />
    </div>
  )
}

function CombinedCard({ h, slot }: { h: T; slot: WeeklySlot }) {
  const t = slot.test
  return (
    <Card className="relative overflow-hidden border-navy-950/10 bg-brand-soft sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <SubjectMark subject="combined" size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-xl font-semibold text-ink">Combined test</p>
              {slot.status && <TestStatusBadge status={slot.status} />}
            </div>
            <p className="mt-1 max-w-lg text-sm text-ink-2">All your subjects in one paper, timed like the real exam. It builds stamina and shows how you manage time across sections.</p>
          </div>
        </div>
        {t && slot.status ? (
          <>
            {slot.status === 'done' ? (
              <DoneScore h={h} slot={slot} className="mt-0 bg-white/70 lg:w-56" />
            ) : (
              <ul className="flex flex-wrap gap-x-5 gap-y-2 lg:px-4">
                <SlotMeta icon={<CalendarDays />}>{whenText(t.scheduledFor!)}</SlotMeta>
                <SlotMeta icon={<Clock />}>{t.durationMin >= 60 ? `${t.durationMin / 60} hours` : `${t.durationMin} min`}</SlotMeta>
                <SlotMeta icon={<ListChecks />}>{h.counts[t.id] ? pluralize(h.counts[t.id], 'question') : 'Questions are being added'}</SlotMeta>
              </ul>
            )}
            <div className="space-y-2 lg:w-56">
              {slot.status !== 'done' && slot.status !== 'available' && <SlotStatusLine h={h} slot={slot} />}
              <SlotAction h={h} slot={slot} block />
            </div>
          </>
        ) : (
          <p className="text-sm text-ink-3 lg:w-64">No combined test is scheduled yet.</p>
        )}
      </div>
    </Card>
  )
}

function HowItWorks() {
  const steps = [
    { icon: CalendarCheck, title: 'Take your tests', body: 'On your test day, one per subject plus the combined test.' },
    { icon: Sparkles, title: 'See your result at once', body: 'Your score, and how each topic’s mastery changed.' },
    { icon: ShieldCheck, title: 'Get your next plan', body: 'GurukulAI drafts it and your mentor checks it first.' },
  ]
  return (
    <section aria-labelledby="how-title">
      <h2 id="how-title" className="t-h3 mb-3 text-ink">
        How weekly tests work
      </h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-card border border-line bg-card p-4 shadow-card">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <s.icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-ink">
                <span className="tabular mr-1 text-ink-3">{i + 1}.</span>
                {s.title}
              </p>
              <p className="mt-0.5 text-sm text-ink-3">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-ink-3">If you miss a test, nothing is lost: your plan stays the same and you try again the next week.</p>
    </section>
  )
}

/* ------------------------------------------------------------------ Chapter tests */

function ChapterTab({ h }: { h: T }) {
  const user = useUser()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const start = async (chapterId: string) => {
    setBusy(chapterId)
    await sleep(600)
    const id = createChapterTest(user.id, chapterId)
    setBusy(null)
    setOpen(false)
    toast.success('Your chapter test is ready')
    navigate(paths.testStart(id))
  }

  return (
    <Locked locked={h.locked} title="Renew to take tests" body="Your plan has ended. Your scores and past results are saved.">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-ink-3">A chapter test checks one chapter in about 20 minutes. It updates your topic mastery; your weekly plan changes only after the weekly test.</p>
          <Button leftIcon={<Plus />} onClick={() => setOpen(true)} disabled={!h.pickable.length}>
            New chapter test
          </Button>
        </div>

        {h.chapterTests.length > 0 ? (
          <Card padded={false}>
            <CardHeader title="Your chapter tests" subtitle={pluralize(h.chapterTests.length, 'test')} className="px-4 pt-4 sm:px-5 sm:pt-5" />
            <CardList className="mt-2">
              {h.chapterTests.map(({ t, status, result, left, chapter }) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
                  <SubjectMark subject={t.subject ?? 'chapter'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{chapter?.name ?? t.title}</p>
                    <p className="truncate text-caption text-ink-3">
                      {t.subject ? SUBJECT_NAME[t.subject] : 'Chapter'} · {pluralize(t.questionIds.length, 'question')} · {t.durationMin} min · {formatDayMonth(t.createdAt)}
                    </p>
                  </div>
                  <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
                    {status === 'done' && result ? (
                      <span className="tabular font-display text-xl font-semibold text-ink">
                        {result.score}
                        <span className="text-sm font-medium text-ink-3">/100</span>
                      </span>
                    ) : (
                      <TestStatusBadge status={status} />
                    )}
                    {status === 'done' ? (
                      <Link to={paths.testResult(t.id)} className={buttonClasses('secondary', 'sm')}>
                        View result
                      </Link>
                    ) : status === 'in_progress' ? (
                      <Link to={paths.testAttempt(t.id)} className={buttonClasses('primary', 'sm')}>
                        Resume{left != null && left > 0 ? ` · ${Math.max(1, Math.round(left / 60))} min left` : ''}
                      </Link>
                    ) : (
                      <Link to={paths.testStart(t.id)} className={buttonClasses('primary', 'sm')}>
                        Start
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </CardList>
          </Card>
        ) : (
          <Card>
            <EmptyState
              compact
              icon={<ClipboardCheck />}
              title="No chapter tests yet"
              body="Open a chapter and choose Chapter test, or start one here for any chapter you have studied."
              action={
                <Button leftIcon={<Plus />} onClick={() => setOpen(true)} disabled={!h.pickable.length}>
                  Start a chapter test
                </Button>
              }
            />
          </Card>
        )}

        {h.earlier.length > 0 && (
          <Card padded={false}>
            <CardHeader title="Earlier chapter scores" subtitle="From tests you took before" className="px-4 pt-4 sm:px-5 sm:pt-5" />
            <CardList className="mt-2">
              {h.earlier.map(({ chapter, score }) => (
                <li key={chapter.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <SubjectMark subject={chapter.subject} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{chapter.name}</p>
                    <p className="truncate text-caption text-ink-3">
                      {SUBJECT_NAME[chapter.subject]} · Class {chapter.classLevel}
                    </p>
                  </div>
                  <span className="tabular shrink-0 font-display text-lg font-semibold text-ink">
                    {score}
                    <span className="text-caption font-medium text-ink-3">/100</span>
                  </span>
                  {h.canTest.has(chapter.id) ? (
                    <Button variant="subtle" size="sm" loading={busy === chapter.id} onClick={() => start(chapter.id)} aria-label={`Retake the ${chapter.name} chapter test`}>
                      Retake
                    </Button>
                  ) : (
                    <Link to={paths.chapter(chapter)} className="shrink-0 text-sm font-semibold text-primary-700 hover:underline" aria-label={`Open ${chapter.name}`}>
                      Open
                    </Link>
                  )}
                </li>
              ))}
            </CardList>
          </Card>
        )}
      </div>

      <NewChapterTest open={open} onOpenChange={setOpen} h={h} busy={busy} onStart={start} />
    </Locked>
  )
}

function NewChapterTest({ open, onOpenChange, h, busy, onStart }: { open: boolean; onOpenChange: (v: boolean) => void; h: T; busy: string | null; onStart: (id: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const chosen = picked ?? h.pickable[0]?.chapter.id ?? null
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="New chapter test"
      description="Pick a chapter. You get 10 questions from it, with 2 minutes for each."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            loading={!!busy}
            disabled={!chosen}
            onClick={() => chosen && onStart(chosen)}
          >
            Create test
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="sr-only">Chapter</legend>
        <ul className="space-y-2 pb-2">
          {h.pickable.map(({ chapter, questions, mastery }) => (
            <li key={chapter.id}>
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 transition-colors',
                  chosen === chapter.id ? 'border-primary-600 bg-primary-50/50' : 'border-line hover:border-primary-200',
                )}
              >
                <input type="radio" name="chapter" className="sr-only" checked={chosen === chapter.id} onChange={() => setPicked(chapter.id)} />
                <SubjectMark subject={chapter.subject} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{chapter.name}</span>
                  <span className="block text-caption text-ink-3">
                    {SUBJECT_NAME[chapter.subject]} · {pluralize(questions, 'question')} in the bank
                  </span>
                  <MasteryBar value={mastery} size="xs" className="mt-1.5" />
                </span>
                {chosen === chapter.id && <CheckCircle2 className="size-5 shrink-0 text-primary-600" aria-hidden />}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </Modal>
  )
}

/* ------------------------------------------------------------------ Past results */

function PastTab({ h }: { h: T }) {
  const [filter, setFilter] = useState<'all' | SlotKey>('all')
  const rows = h.past.filter((r) => filter === 'all' || r.subject === filter)
  const groups: { date: string; rows: PastRow[] }[] = []
  for (const r of rows) {
    const g = groups.find((x) => isSameDay(x.date, r.date))
    if (g) g.rows.push(r)
    else groups.push({ date: r.date, rows: [r] })
  }
  const options = [{ value: 'all' as const, label: 'All', count: h.past.length }, ...h.slots.map((s) => ({ value: s.key, label: s.label, count: h.past.filter((r) => r.subject === s.key).length }))]

  if (!h.past.length) {
    return (
      <Card>
        <EmptyState compact icon={<ChartNoAxesColumn />} title="No results yet" body={`Your weekly test results will appear here after your first test day, ${formatWeekdayDate(h.nextCycle)}.`} />
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {h.trend.map((tr) => (
          <li key={tr.key} className="rounded-card border border-line bg-card p-4 shadow-card">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
              <span className="size-2.5 rounded-full" style={{ background: SUBJECT_COLOR[tr.key] }} aria-hidden />
              {tr.label}
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <p className="tabular font-display text-[28px] font-semibold leading-8 text-ink">
                {tr.last?.score ?? '—'}
                {tr.last && <span className="text-sm font-medium text-ink-3">/100</span>}
              </p>
              <Sparkline values={tr.values} color={SUBJECT_COLOR[tr.key]} width={72} height={28} label={`${tr.label} scores: ${tr.values.join(', ') || 'none yet'}`} />
            </div>
            <ScoreChange change={tr.last?.change ?? null} className="mt-1" />
          </li>
        ))}
      </ul>

      <ChipGroup label="Filter by subject" options={options} value={filter} onChange={setFilter} />

      {groups.length === 0 ? (
        <Card>
          <EmptyState compact icon={<ChartNoAxesColumn />} title="No results for this subject yet" />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.date} aria-label={formatWeekdayDate(g.date)}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-3">
                <CalendarDays className="size-4" aria-hidden />
                {formatDate(g.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              </h3>
              <Card padded={false}>
                <CardList>
                  {g.rows.map((r) => (
                    <li key={r.key}>
                      <PastRowView r={r} />
                    </li>
                  ))}
                </CardList>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function PastRowView({ r }: { r: PastRow }) {
  const label = r.subject === 'combined' ? 'Combined test' : `${SUBJECT_NAME[r.subject]} weekly test`
  const inner = (
    <>
      <SubjectMark subject={r.subject} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">{label}</p>
        <p className="truncate text-caption text-ink-3">
          {r.missed ? 'Not taken · plan stayed the same' : r.accuracy != null ? `Accuracy ${Math.round(r.accuracy * 100)}%` : 'Weekly score'}
        </p>
      </div>
      {r.missed ? (
        <Badge tone="danger" icon={<TriangleAlert aria-hidden />}>
          Missed
        </Badge>
      ) : (
        <div className="text-right">
          <p className="tabular font-display text-xl font-semibold leading-6 text-ink">
            {r.score}
            <span className="text-caption font-medium text-ink-3">/100</span>
          </p>
          <ScoreChange change={r.change} />
        </div>
      )}
      {r.testId && !r.missed && <ArrowRight className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />}
    </>
  )
  const cls = 'group flex items-center gap-3 px-4 py-3 sm:px-5'
  return r.testId && !r.missed ? (
    <Link to={paths.testResult(r.testId)} className={cn(cls, 'hover:bg-gray-50')} aria-label={`${label}, ${r.score} out of 100. View result`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

