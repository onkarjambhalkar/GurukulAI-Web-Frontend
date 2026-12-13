import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BookOpen, ChartColumn, ChevronDown, ChevronUp, ClipboardCheck, Clock, Flag, Gauge, Grid3x3, PenLine, PlayCircle, Sparkles, Target, Trophy } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, WEEKDAY_LONG, type ActivityType, type Chapter, type SubjectId, type WeeklyScore } from '@/data/types'
import { avgMastery, chapterMastery, chaptersOfStudent, currentPlan, masteryMap, minutesByDay, studentOf, subjectsOfStudent, weakTopics } from '@/data/services/students'
import { isSameDay } from '@/data/time'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { ChipGroup, StatTile } from '@/components/ui/misc'
import { Switch } from '@/components/ui/overlay'
import { bandSoft, MasteryBadge, MasteryBar, MasteryLegend } from '@/components/common/mastery'
import { Bars, LineTrend, Sparkline, SUBJECT_COLOR, SERIES } from '@/components/common/charts'
import { BANDS, bandOf, nextMilestone } from '@/lib/mastery'
import { formatDayMonth, formatMinutes, formatWeekdayDate, signed } from '@/lib/format'
import { cn, pluralize } from '@/lib/utils'
import { paths } from '../paths'
import { milestoneItems, MilestoneTimeline, planWeek } from './shared'

type Filter = SubjectId | 'all'

/* ------------------------------------------------------------------ data */

function progressData(d: DB, id: string, filter: Filter) {
  const s = studentOf(d, id)
  const subjects = subjectsOfStudent(d, id)
  const subs = filter === 'all' ? subjects : [filter]
  const map = masteryMap(d, id)
  const chapters = chaptersOfStudent(d, id)
  const { active, review } = currentPlan(d, id)
  const plan = active ?? review
  const all = d.weeklyScores.filter((w) => w.studentId === id)
  const taken = all.filter((w) => !w.missed && w.subject !== 'combined')

  const series = (sub: SubjectId | 'combined') => all.filter((w) => w.subject === sub).sort((a, b) => a.date.localeCompare(b.date))
  const bySubject = subs.map((sub) => ({ subject: sub, list: series(sub) }))
  const combined = filter === 'all' ? series('combined') : []

  const topicValues = chapters.filter((c) => subs.includes(c.subject)).flatMap((c) => c.topics.map((t) => map.get(t.id)?.value))
  const started = topicValues.filter((v): v is number => v != null)

  return {
    d,
    s,
    subjects,
    subs,
    map,
    chapters,
    plan,
    hasScores: taken.length > 0,
    hasMastery: map.size > 0,
    hasActivity: d.activity.some((a) => a.studentId === id),
    nextTest: planWeek(s.testDay).testDate,
    bySubject,
    combined,
    avg: avgMastery(started),
    topicsTotal: topicValues.length,
    topicsStarted: started.length,
    topicsGood: started.filter((v) => v >= 0.6).length,
    weak: weakTopics(d, id, filter === 'all' ? {} : { subject: filter }).map((w) => {
      // A topic in the current plan shows the planner's expected gain, the same number as on My plan.
      const f = active?.focus.find((x) => x.topicId === w.topic.id)
      return { ...w, expectedGain: f?.expectedGain ?? w.expectedGain, inPlan: !!f }
    }),
    week: minutesByDay(d, id, 14),
    history: milestoneItems(d, id, filter === 'all' ? undefined : filter),
  }
}

type PD = ReturnType<typeof progressData>

/** Last two taken scores and the first one, for summaries. */
function trendOf(list: WeeklyScore[]) {
  const taken = list.filter((w) => !w.missed)
  const first = taken[0]
  const last = taken[taken.length - 1]
  const prev = taken[taken.length - 2]
  const best = taken.reduce<WeeklyScore | null>((m, w) => (!m || w.score > m.score ? w : m), null)
  return { taken, first, last, prev, best, missed: list.length - taken.length }
}

/* ------------------------------------------------------------------ page */

/** ST-21 Progress: mastery map, ranked weak topics, weekly score trend, time spent, milestone history. */
export default function ProgressPage() {
  const user = useUser()
  usePageMeta({ title: 'Progress', hideDesktopTitle: true })
  const [params, setParams] = useSearchParams()
  const subjects = useDb((d) => subjectsOfStudent(d, user.id), [user.id])
  const raw = params.get('subject') as SubjectId | null
  const filter: Filter = raw && subjects.includes(raw) ? raw : 'all'
  const p = useDb((d) => progressData(d, user.id, filter), [user.id, filter])
  const setFilter = (v: Filter) => setParams(v === 'all' ? {} : { subject: v }, { replace: true, preventScrollReset: true })

  const first = user.name.split(' ')[0]

  if (!p.hasScores && !p.hasMastery && !p.hasActivity) {
    return (
      <div className="space-y-6">
        <h1 className="t-h1 text-ink">Your progress</h1>
        <Card>
          <EmptyState
            icon={<ChartColumn />}
            title="Not enough data yet"
            body={`Your progress fills in as you study. Start Chapter 1, and take your first weekly test on ${formatWeekdayDate(p.nextTest)}.`}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to={paths.plan} className={buttonClasses('primary', 'md')}>
                  Open my starter plan
                </Link>
                <Link to={paths.tests} className={buttonClasses('secondary', 'md')}>
                  See tests
                </Link>
              </div>
            }
          />
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="t-h1 text-ink">Your progress</h1>
          <p className="mt-1 max-w-2xl text-ink-2">{headline(p, first)}</p>
        </div>
        <ChipGroup
          label="Subject"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all' as Filter, label: 'All subjects' }, ...subjects.map((s) => ({ value: s as Filter, label: SUBJECT_NAME[s] }))]}
          className="-mx-4 w-[calc(100%+2rem)] px-4 sm:mx-0 sm:w-auto sm:px-0"
        />
      </header>

      {!p.hasScores && (
        <Banner
          tone="info"
          icon={<Sparkles />}
          title="Not enough data for trends yet"
          action={
            <Link to={paths.tests} className={buttonClasses('secondary', 'sm')}>
              See tests
            </Link>
          }
        >
          Your score trend and milestones appear after your first weekly test on {formatWeekdayDate(p.nextTest)}. Your mastery map already fills in as you practise.
        </Banner>
      )}

      <StatRow p={p} filter={filter} />

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <ScoreTrend p={p} filter={filter} className="order-1 lg:order-none" />
          <MasteryMap p={p} filter={filter} onPickSubject={setFilter} className="order-4 lg:order-none" />
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <WeakTopics p={p} filter={filter} className="order-2 lg:order-none" />
          <TimeSpent p={p} className="order-3 lg:order-none" />
          <History p={p} filter={filter} className="order-5 lg:order-none" />
        </div>
      </div>
    </div>
  )
}

function headline(p: PD, first: string) {
  if (!p.hasScores) return `${first}, here is what we know so far from your practice.`
  const ups = p.bySubject
    .map((x) => ({ subject: x.subject, ...trendOf(x.list) }))
    .filter((x) => x.first && x.last && x.taken.length > 1)
    .map((x) => ({ subject: x.subject, change: x.last!.score - x.first!.score, since: x.first!.date }))
    .sort((a, b) => b.change - a.change)
  const top = ups[0]
  if (!top) return `${first}, your first weekly test is in. The trend line starts after your second.`
  if (top.change <= 0) return `${first}, scores have been steady. Your weak topics below are the quickest way to add marks.`
  return `${first}, your ${SUBJECT_NAME[top.subject]} score is up ${top.change} marks since ${formatDayMonth(top.since)}. Keep going.`
}

/* ------------------------------------------------------------------ stats */

function StatRow({ p, filter }: { p: PD; filter: Filter }) {
  const lasts = p.bySubject.map((x) => trendOf(x.list)).filter((t) => t.last)
  const avgLast = lasts.length ? Math.round(lasts.reduce((s, t) => s + t.last!.score, 0) / lasts.length) : null
  const prevs = lasts.filter((t) => t.prev)
  const avgPrev = prevs.length === lasts.length && prevs.length ? Math.round(prevs.reduce((s, t) => s + t.prev!.score, 0) / prevs.length) : null
  const change = avgLast != null && avgPrev != null ? avgLast - avgPrev : null

  const thisWeek = p.week.slice(7).reduce((s, x) => s + x.minutes, 0)
  const lastWeek = p.week.slice(0, 7).reduce((s, x) => s + x.minutes, 0)
  const timeChange = thisWeek - lastWeek

  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <li>
        <StatTile
          className="h-full"
          label={filter === 'all' ? 'Last weekly tests (average)' : 'Last weekly test'}
          value={
            avgLast != null ? (
              <>
                {avgLast}
                <span className="text-base font-medium text-ink-3">/100</span>
              </>
            ) : (
              '—'
            )
          }
          delta={change == null ? (avgLast == null ? 'No test yet' : 'First result') : change === 0 ? 'Same as the week before' : `${signed(change)} from the week before`}
          trend={change == null || change === 0 ? 'none' : change > 0 ? 'up' : 'down'}
          icon={<ClipboardCheck />}
        />
      </li>
      <li>
        <StatTile
          className="h-full"
          label="Average mastery"
          value={p.avg != null ? `${Math.round(p.avg * 100)}%` : '—'}
          delta={p.avg != null ? BANDS[bandOf(p.avg)].label : 'Not started'}
          icon={<Gauge />}
        />
      </li>
      <li>
        <StatTile
          className="h-full"
          label="Topics at Good or better"
          value={
            <>
              {p.topicsGood}
              <span className="text-base font-medium text-ink-3"> of {p.topicsStarted}</span>
            </>
          }
          delta={`${p.topicsStarted} of ${p.topicsTotal} topics started`}
          icon={<Trophy />}
        />
      </li>
      <li>
        <StatTile
          className="h-full"
          label="Study time, last 7 days"
          value={thisWeek ? formatMinutes(thisWeek) : '0 min'}
          delta={lastWeek || thisWeek ? (timeChange === 0 ? 'Same as the week before' : `${timeChange > 0 ? 'Up' : 'Down'} ${formatMinutes(Math.abs(timeChange))} on the week before`) : 'No study logged yet'}
          trend={timeChange === 0 || (!lastWeek && !thisWeek) ? 'none' : timeChange > 0 ? 'up' : 'down'}
          icon={<Clock />}
        />
      </li>
    </ul>
  )
}

/* ------------------------------------------------------------------ score trend */

function ScoreTrend({ p, filter, className }: { p: PD; filter: Filter; className?: string }) {
  const lines = p.bySubject.filter((x) => x.list.length)
  const dates: string[] = []
  for (const x of [...lines.flatMap((l) => l.list), ...p.combined]) if (!dates.some((dt) => isSameDay(dt, x.date))) dates.push(x.date)
  dates.sort()
  const rows = dates.map((dt) => {
    const row: Record<string, string | number | null> = { label: formatDayMonth(dt) }
    for (const l of lines) {
      const w = l.list.find((x) => isSameDay(x.date, dt))
      row[l.subject] = w && !w.missed ? w.score : null
    }
    if (p.combined.length) {
      const w = p.combined.find((x) => isSameDay(x.date, dt))
      row.combined = w && !w.missed ? w.score : null
    }
    return row
  })

  const planForFilter = p.plan && (filter === 'all' || p.plan.subject === filter) ? p.plan : null
  const single = filter !== 'all' ? trendOf(p.bySubject[0]?.list ?? []) : null
  const target = planForFilter
    ? { value: planForFilter.to, label: filter === 'all' ? `${SUBJECT_NAME[planForFilter.subject]} milestone ${planForFilter.to}` : `Milestone target ${planForFilter.to}` }
    : single?.last
      ? { value: nextMilestone(single.last.score), label: `Next milestone ${nextMilestone(single.last.score)}` }
      : undefined

  const trends = lines.map((l) => ({ subject: l.subject, ...trendOf(l.list) }))
  const takenCount = Math.max(0, ...trends.map((t) => t.taken.length))
  const missed = trends.reduce((s, t) => s + t.missed, 0)
  const summary =
    trends
      .filter((t) => t.first && t.last)
      .map((t) => `${SUBJECT_NAME[t.subject]} went from ${t.first!.score} to ${t.last!.score} over ${pluralize(t.taken.length, 'test')}, best ${t.best!.score}.`)
      .join(' ') +
    (target ? (planForFilter ? ` The dashed line is your ${SUBJECT_NAME[planForFilter.subject]} target of ${target.value}.` : ` The dashed line is your next milestone, ${target.value}.`) : '')

  return (
    <Card className={className}>
      <CardHeader title="Weekly test scores" subtitle="Each subject test is out of 100" />
      {takenCount >= 2 ? (
        <>
          <LineTrend
            className="mt-4"
            data={rows}
            xKey="label"
            lines={[
              ...lines.map((l) => ({ key: l.subject, label: SUBJECT_NAME[l.subject], color: SUBJECT_COLOR[l.subject] })),
              ...(p.combined.length ? [{ key: 'combined', label: 'Combined', color: SUBJECT_COLOR.combined, dashed: true }] : []),
            ]}
            target={target}
            yDomain={[0, 'auto']}
            height={260}
            summary={summary}
          />
          <ul className={cn('mt-4 grid gap-2', trends.length > 1 ? 'sm:grid-cols-3' : 'sm:grid-cols-1')}>
            {trends
              .filter((t) => t.last)
              .map((t) => {
                const change = t.first && t.last ? t.last.score - t.first.score : 0
                return (
                  <li key={t.subject} className="flex items-center gap-3 rounded-xl bg-gray-50 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-caption font-semibold text-ink-3">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: SUBJECT_COLOR[t.subject] }} aria-hidden />
                        {SUBJECT_NAME[t.subject]}
                      </p>
                      <p className="tabular mt-0.5 font-display text-xl font-semibold text-ink">
                        {t.last!.score}
                        <span className={cn('ml-1.5 text-caption font-semibold', change > 0 ? 'text-success-text' : change < 0 ? 'text-danger-text' : 'text-ink-3')}>
                          {change > 0 ? '▲' : change < 0 ? '▼' : '•'} {signed(change)}
                          <span className="sr-only"> since {formatDayMonth(t.first!.date)}</span>
                        </span>
                      </p>
                    </div>
                    <Sparkline values={t.taken.map((w) => w.score)} color={SUBJECT_COLOR[t.subject]} width={84} label={`${SUBJECT_NAME[t.subject]} scores: ${t.taken.map((w) => w.score).join(', ')}`} />
                  </li>
                )
              })}
          </ul>
          <p className="mt-3 text-sm text-ink-2">
            {summary}
            {missed > 0 && <span className="text-ink-3"> {pluralize(missed, 'missed test')} {missed === 1 ? 'is' : 'are'} left out of the lines.</span>}
          </p>
        </>
      ) : takenCount === 1 ? (
        <EmptyState
          compact
          icon={<ChartColumn />}
          title="One test so far"
          body={`${trends
            .filter((t) => t.last)
            .map((t) => `${SUBJECT_NAME[t.subject]} ${t.last!.score}`)
            .join(', ')}. The trend line starts after your next weekly test on ${formatWeekdayDate(p.nextTest)}.`}
        />
      ) : (
        <EmptyState
          compact
          icon={<ChartColumn />}
          title="Not enough data yet"
          body={`Your score trend appears after your first weekly test on ${formatWeekdayDate(p.nextTest)}.`}
          action={
            <Link to={paths.tests} className={buttonClasses('secondary', 'sm')}>
              See tests
            </Link>
          }
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ weak topics */

function WeakTopics({ p, filter, className }: { p: PD; filter: Filter; className?: string }) {
  const [all, setAll] = useState(false)
  const list = all ? p.weak : p.weak.slice(0, 6)
  return (
    <Card className={className}>
      <CardHeader title="Weak topics" subtitle={p.weak.length ? `${p.weak.length} ranked by the marks you can gain` : undefined} />
      {p.weak.length ? (
        <>
          <ol className="mt-2 divide-y divide-line">
            {list.map((w, i) => (
              <li key={w.topic.id} className="flex items-start gap-3 py-3">
                <span className="tabular mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-caption font-bold text-ink-2" aria-label={`Rank ${i + 1}`}>
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 font-semibold leading-snug text-ink">
                      {w.topic.name}
                      {w.inPlan && (
                        <Badge tone="primary" className="ml-2 h-5 px-2 align-[1px]">
                          In your plan
                        </Badge>
                      )}
                    </p>
                    <span className="tabular shrink-0 text-sm font-semibold text-success-text">
                      +{w.expectedGain.toFixed(1)}
                      <span className="sr-only"> marks possible</span>
                    </span>
                  </div>
                  <p className="truncate text-caption text-ink-3">
                    {filter === 'all' && `${SUBJECT_NAME[w.chapter.subject]} · `}
                    {w.chapter.name} · priority {w.priority.toFixed(1)}
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <MasteryBar value={w.mastery} size="xs" className="flex-1" />
                    <Link
                      to={paths.practice(w.topic.id)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                    >
                      <Flag className="size-4" aria-hidden /> Practise
                      <span className="sr-only"> {w.topic.name}</span>
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {p.weak.length > 6 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 inline-flex h-10 items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline" aria-expanded={all}>
              {all ? (
                <>
                  Show fewer <ChevronUp className="size-4" aria-hidden />
                </>
              ) : (
                <>
                  Show all {p.weak.length} <ChevronDown className="size-4" aria-hidden />
                </>
              )}
            </button>
          )}
        </>
      ) : (
        <EmptyState
          compact
          icon={<Sparkles />}
          title={p.topicsStarted ? 'No weak topics here' : 'No weak topics yet'}
          body={p.topicsStarted ? 'Every topic you have started is at Good or better. Start a new chapter to keep growing.' : 'Practise a topic or take a chapter test and we will rank the topics that need work.'}
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ mastery map */

function TopicCell({ topicId, name, value }: { topicId: string; name: string; value: number | null }) {
  const b = bandOf(value)
  const pct = value == null ? null : Math.round(value * 100)
  return (
    <Link
      to={paths.practice(topicId)}
      title={`${name}: ${BANDS[b].label}${pct != null ? ` ${pct}%` : ''}`}
      aria-label={`${name}, ${BANDS[b].label}${pct != null ? ` ${pct}%` : ''}. Practise`}
      className={cn(
        'group inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-caption font-semibold transition-[box-shadow,transform] hover:-translate-y-px hover:shadow-card',
        bandSoft[b],
        b === 'none' && 'border border-dashed border-gray-300 bg-card',
      )}
    >
      <span className="min-w-0 truncate">{name}</span>
      <span className="tabular shrink-0 opacity-80">{pct != null ? `${pct}%` : 'New'}</span>
    </Link>
  )
}

function ChapterRow({ c, p }: { c: Chapter; p: PD }) {
  const m = chapterMastery(c, p.map)
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link to={paths.chapter(c)} className="min-w-0 font-semibold text-ink hover:text-primary-700 hover:underline">
          {c.name}
        </Link>
        <Badge>Class {c.classLevel}</Badge>
        <span className="ml-auto">
          <MasteryBadge value={m} showPercent />
        </span>
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {c.topics.map((t) => (
          <li key={t.id} className="max-w-full">
            <TopicCell topicId={t.id} name={t.name} value={p.map.get(t.id)?.value ?? null} />
          </li>
        ))}
      </ul>
    </li>
  )
}

function MasteryMap({ p, filter, onPickSubject, className }: { p: PD; filter: Filter; onPickSubject: (s: Filter) => void; className?: string }) {
  const [showAll, setShowAll] = useState(false)
  const legend = (
    <div className="mt-3 rounded-xl bg-gray-50 px-3 py-2.5">
      <MasteryLegend />
      <p className="mt-1.5 text-caption text-ink-3">Weak under 40% · Developing 40–59% · Good 60–74% · Mastered 75% and above</p>
    </div>
  )

  if (filter === 'all') {
    return (
      <Card className={className}>
        <CardHeader title="Mastery map" subtitle="Each square is a chapter. Pick a subject to see every topic." />
        {legend}
        <div className="mt-2 divide-y divide-line">
          {p.subjects.map((sub) => {
            const chs = p.chapters.filter((c) => c.subject === sub)
            const values = chs.map((c) => chapterMastery(c, p.map))
            const startedCount = values.filter((v) => v != null).length
            const avg = avgMastery(chs.flatMap((c) => c.topics.map((t) => p.map.get(t.id)?.value)))
            return (
              <section key={sub} aria-labelledby={`map-${sub}`} className="py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h3 id={`map-${sub}`} className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                    <span className="size-2.5 rounded-full" style={{ background: SUBJECT_COLOR[sub] }} aria-hidden />
                    {SUBJECT_NAME[sub]}
                  </h3>
                  <span className="text-caption text-ink-3">
                    {startedCount} of {chs.length} chapters started
                  </span>
                  <button type="button" onClick={() => onPickSubject(sub)} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-primary-700 hover:bg-primary-50">
                    <Grid3x3 className="size-4" aria-hidden /> See topics<span className="sr-only"> in {SUBJECT_NAME[sub]}</span>
                  </button>
                </div>
                <MasteryBar value={avg} size="sm" className="mt-2 max-w-md" />
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`${SUBJECT_NAME[sub]} chapters`}>
                  {chs.map((c, i) => {
                    const v = values[i]
                    const b = bandOf(v)
                    const pct = v == null ? null : Math.round(v * 100)
                    return (
                      <li key={c.id}>
                        <Link
                          to={paths.chapter(c)}
                          title={`${c.name}: ${BANDS[b].label}${pct != null ? ` ${pct}%` : ''}`}
                          aria-label={`${c.name}, Class ${c.classLevel}, ${BANDS[b].label}${pct != null ? ` ${pct}%` : ''}`}
                          className={cn(
                            'tabular flex size-10 items-center justify-center rounded-lg text-caption font-bold transition-transform hover:-translate-y-px hover:shadow-card',
                            bandSoft[b],
                            b === 'none' && 'border border-dashed border-gray-300 bg-card text-ink-3',
                          )}
                        >
                          {pct ?? '–'}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </Card>
    )
  }

  const chs = p.chapters.filter((c) => c.subject === filter)
  const started = chs.filter((c) => chapterMastery(c, p.map) != null)
  const list = showAll ? chs : started
  return (
    <Card className={className}>
      <CardHeader title={`${SUBJECT_NAME[filter]} mastery map`} subtitle="Every topic by chapter. Tap a topic to practise it." />
      {legend}
      <div className="mt-3 flex items-center justify-between gap-3 border-b border-line pb-3">
        <p className="text-sm text-ink-2">
          <span className="tabular font-semibold text-ink">{started.length}</span> of {chs.length} chapters started
        </p>
        {started.length < chs.length && <Switch checked={showAll} onCheckedChange={setShowAll} label="Show all chapters" />}
      </div>
      {list.length ? (
        <ul className="divide-y divide-line">
          {list.map((c) => (
            <ChapterRow key={c.id} c={c} p={p} />
          ))}
        </ul>
      ) : (
        <EmptyState
          compact
          icon={<BookOpen />}
          title={`No ${SUBJECT_NAME[filter]} chapters started`}
          body="Open a chapter and practise a topic. Its mastery shows here."
          action={
            <Link to={paths.subject(filter)} className={buttonClasses('secondary', 'sm')}>
              Open {SUBJECT_NAME[filter]}
            </Link>
          }
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ time spent */

const ACTIVITY: Partial<Record<ActivityType, { label: string; icon: typeof BookOpen; fill: string }>> = {
  textbook: { label: 'Textbook', icon: BookOpen, fill: 'bg-primary-600' },
  notes: { label: 'Notes', icon: PenLine, fill: 'bg-gold-500' },
  video: { label: 'Videos', icon: PlayCircle, fill: 'bg-info' },
  practice: { label: 'Practice', icon: Flag, fill: 'bg-success' },
  test: { label: 'Tests', icon: ClipboardCheck, fill: 'bg-review' },
}

function TimeSpent({ p, className }: { p: PD; className?: string }) {
  const [range, setRange] = useState<7 | 14>(7)
  const days = p.week.slice(14 - range)
  const total = days.reduce((s, x) => s + x.minutes, 0)
  const active = days.filter((x) => x.minutes > 0).length
  const data = days.map((x) => ({
    label: range === 7 ? x.date.toLocaleDateString('en-IN', { weekday: 'short' }) : formatDayMonth(x.date),
    minutes: x.minutes,
  }))
  const best = days.reduce((m, x) => (x.minutes > m.minutes ? x : m), days[0])

  const since = new Date(days[0].date)
  const byType = new Map<ActivityType, number>()
  for (const a of p.d.activity) if (a.studentId === p.s.userId && new Date(a.at) >= since) byType.set(a.type, (byType.get(a.type) ?? 0) + a.minutes)
  const parts = (Object.keys(ACTIVITY) as ActivityType[]).map((k) => ({ k, minutes: byType.get(k) ?? 0, ...ACTIVITY[k]! })).filter((x) => x.minutes > 0)
  const partsTotal = parts.reduce((s, x) => s + x.minutes, 0)

  return (
    <Card className={className}>
      <CardHeader
        title="Time spent"
        subtitle="All subjects"
        action={
          <div role="group" aria-label="Period" className="inline-flex rounded-xl bg-gray-100 p-1">
            {([7, 14] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                onClick={() => setRange(r)}
                className={cn('h-8 rounded-lg px-3 text-sm font-semibold transition-colors', range === r ? 'bg-card text-ink shadow-card' : 'text-ink-2 hover:text-ink')}
              >
                {r} days
              </button>
            ))}
          </div>
        }
      />
      {total > 0 ? (
        <>
          <p className="mt-4">
            <span className="tabular font-display text-[28px] font-semibold leading-9 text-ink">{formatMinutes(total)}</span>
            <span className="ml-2 text-sm text-ink-3">in the last {range} days</span>
          </p>
          <p className="text-sm text-ink-2">
            Active on <span className="tabular font-semibold">{active}</span> of {range} days · about <span className="tabular font-semibold">{formatMinutes(total / Math.max(1, active))}</span> a study day
          </p>
          <Bars
            className="mt-4"
            data={data}
            xKey="label"
            bars={[{ key: 'minutes', label: 'Minutes', color: SERIES[0] }]}
            height={180}
            unit=" min"
            summary={`${formatMinutes(total)} studied in the last ${range} days, on ${active} of ${range} days. Longest day: ${formatWeekdayDate(best.date)} with ${formatMinutes(best.minutes)}.`}
          />
          {parts.length > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-caption font-semibold uppercase tracking-wider text-ink-3">Where the time went</p>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                {parts.map((x) => (
                  <span key={x.k} className={cn('h-full border-r-2 border-card last:border-r-0', x.fill)} style={{ width: `${(x.minutes / partsTotal) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {parts.map((x) => (
                  <li key={x.k} className="flex items-center gap-2">
                    <span className={cn('size-2.5 shrink-0 rounded-sm', x.fill)} aria-hidden />
                    <span className="text-ink-2">{x.label}</span>
                    <span className="tabular ml-auto font-semibold text-ink">{formatMinutes(x.minutes)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          compact
          icon={<Clock />}
          title={`No study time in the last ${range} days`}
          body="Read a chapter, watch a video or practise a topic and your time shows here."
          action={
            <Link to={paths.learn} className={buttonClasses('secondary', 'sm')}>
              Start learning
            </Link>
          }
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ milestone history */

function History({ p, filter, className }: { p: PD; filter: Filter; className?: string }) {
  const multi = new Set(p.history.map((h) => h.plan.subject)).size > 1
  const met = p.history.filter((h) => h.kind === 'met').length
  return (
    <Card className={className}>
      <CardHeader
        title="Milestone history"
        subtitle={p.history.length ? `${pluralize(met, 'milestone')} reached` : undefined}
        action={
          <Link to={paths.plan} className="text-sm font-semibold text-primary-700 hover:underline">
            My plan
          </Link>
        }
      />
      {p.history.length ? (
        <MilestoneTimeline d={p.d} items={p.history} showSubject={filter === 'all' || multi} className="mt-4" />
      ) : (
        <EmptyState
          compact
          icon={<Target />}
          title="No milestones yet"
          body={`Your first milestone is set after your first weekly test on ${WEEKDAY_LONG[p.s.testDay]}.`}
        />
      )}
    </Card>
  )
}
