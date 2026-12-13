import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, BellRing, CalendarCheck, CheckCircle2, ClipboardList, Clock, FileText, Info, Target, Trophy } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME } from '@/data/types'
import { lastScores, subscriptionOf } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { buttonClasses } from '@/components/ui/button'
import { ProgressBar } from '@/components/ui/feedback'
import { Avatar } from '@/components/ui/misc'
import { MilestoneStepper } from '@/components/common/learning'
import { SubscriptionBadge } from '@/components/common/status'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatDate, formatMinutes } from '@/lib/format'
import { cn, initialsOf } from '@/lib/utils'
import { milestoneSteps } from '@/features/student/journey/shared'
import { alertsFor, mondayOf, shortMinutes, planProgress, summarySentence, useChild, weekSummary, weekKey, type ChildInfo, type ParentAlert } from './data'
import { Change, MoreLink, NoChild, ParentHeader } from './parts'

function overviewData(d: DB, child: ChildInfo) {
  const w = weekSummary(d, child.id, mondayOf())
  return {
    w,
    sentence: summarySentence(d, child, w),
    plan: planProgress(d, child.id),
    scores: lastScores(d, child.id),
    sub: subscriptionOf(d, child.id),
    alerts: alertsFor(d, child),
    testDay: d.students.find((s) => s.userId === child.id)?.testDay,
    lastReport: weekKey(mondayOf(new Date(Date.now() - 7 * 86400000))),
  }
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** PA-01 Overview: one plain-words summary of the child's week, four numbers, the milestone and alerts. */
export default function OverviewPage() {
  usePageMeta({ title: 'Overview', hideDesktopTitle: true })
  const { parent, children, child, setChild } = useChild()
  const o = useDb((d) => (child ? overviewData(d, child) : null), [child?.id])

  if (!child || !o) return <NoChild />
  const physicsLike = o.plan.plan?.subject
  const lastMain = o.scores.find((s) => s.subject === physicsLike) ?? o.scores[0]

  return (
    <div className="space-y-6">
      <ParentHeader title={`${greeting()}, ${parent.name.split(' ')[0]}`} subtitle={`Here is how ${child.first}'s week is going.`} children={children} child={child} onChild={setChild} />

      {/* Child card and summary sentence */}
      <section aria-label={`${child.first}'s week`} className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 size-64 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-3">
          <Avatar initials={initialsOf(child.name)} size="lg" className="bg-white/15 text-white ring-2 ring-white/25" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-semibold">{child.name}</p>
            <p className="text-sm text-white/75">
              Class {child.classLevel} · {child.examName} · {child.group}
            </p>
          </div>
          <Link to="/parent/subscription" className="rounded-full focus-visible:ring-2 focus-visible:ring-white">
            <SubscriptionBadge status={o.sub.status} daysLeft={o.sub.daysLeft} />
          </Link>
        </div>
        <p className="relative mt-5 max-w-3xl font-display text-[22px] font-medium leading-8 sm:text-[26px] sm:leading-9">{o.sentence}</p>
        {o.testDay && (
          <p className="relative mt-3 flex items-center gap-2 text-sm text-white/75">
            <CalendarCheck className="size-4" aria-hidden /> Weekly tests every {({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' } as const)[o.testDay]}
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* Four numbers */}
          <section aria-label="This week in numbers" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Tile to="/parent/activity" icon={<Clock />} label="Study time" value={formatMinutes(o.w.minutes)} foot={o.w.minutes ? `About ${formatMinutes(Math.round(o.w.minutes / Math.max(1, o.w.daysSoFar)))} a day` : 'Nothing yet this week'} />
            <Tile to="/parent/activity" icon={<CalendarCheck />} label="Days active" value={`${o.w.activeDays} / 7`} foot={<DayDots days={o.w.days.map((x) => (x.future ? null : x.minutes > 0))} />} />
            <Tile
              to="/parent/plan"
              icon={<ClipboardList />}
              label="Plan tasks done"
              value={o.plan.total ? `${o.plan.pct}%` : '—'}
              foot={o.plan.total ? `${o.plan.done} of ${o.plan.total} tasks` : o.plan.review ? 'Plan being checked' : 'No plan yet'}
            />
            <Tile
              to={lastMain?.last.attemptId ? `/parent/results/${lastMain.last.attemptId}` : '/parent/results'}
              icon={<Trophy />}
              label={lastMain ? `Last test · ${SUBJECT_NAME[lastMain.subject]}` : 'Last weekly test'}
              value={lastMain ? `${lastMain.last.score}` : '—'}
              suffix={lastMain ? `/ ${lastMain.last.max}` : undefined}
              foot={lastMain ? <Change value={o.scores.length && lastMain.change !== undefined ? lastMain.change : null} /> : 'First test on test day'}
            />
          </section>

          <MilestoneCard o={o} first={child.first} />
          <WeekBars o={o} />
          <ScoresCard o={o} />
        </div>

        <aside className="min-w-0 space-y-6" aria-label="Alerts and reports">
          <Alerts alerts={o.alerts} first={child.first} />
          <Link to={`/parent/reports/${o.lastReport}`} className="group block rounded-card border border-line bg-card p-5 shadow-card transition-shadow hover:shadow-raised">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gold-50 text-gold-700">
                <FileText className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-ink">Last week's report</p>
                <p className="mt-0.5 text-sm text-ink-3">One page: study time, test scores, plan progress and one tip. Download or share it.</p>
                <p className="mt-3">
                  <MoreLink>Open report</MoreLink>
                </p>
              </div>
            </div>
          </Link>
        </aside>
      </div>
    </div>
  )
}

type O = ReturnType<typeof overviewData>

function Tile({ to, icon, label, value, suffix, foot }: { to: string; icon: ReactNode; label: string; value: string; suffix?: string; foot?: ReactNode }) {
  return (
    <Link to={to} className="group flex flex-col rounded-card border border-line bg-card p-4 shadow-card transition-shadow hover:shadow-raised sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium leading-snug text-ink-3">{label}</p>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 [&_svg]:size-5" aria-hidden>
          {icon}
        </span>
      </div>
      <p className="mt-2 flex items-baseline gap-1">
        <span className="tabular font-display text-[30px] font-semibold leading-none tracking-tight text-ink sm:text-[34px]">{value}</span>
        {suffix && <span className="tabular text-sm font-semibold text-ink-3">{suffix}</span>}
      </p>
      <div className="mt-auto pt-2.5 text-caption text-ink-3">{foot}</div>
    </Link>
  )
}

function DayDots({ days }: { days: (boolean | null)[] }) {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return (
    <span className="flex gap-1" role="img" aria-label={`Studied on ${days.filter(Boolean).length} days`}>
      {days.map((x, i) => (
        <span key={i} title={names[i]} className={cn('size-2.5 rounded-full', x === null ? 'border border-dashed border-line-strong' : x ? 'bg-success' : 'bg-gray-200')} />
      ))}
    </span>
  )
}

function MilestoneCard({ o, first }: { o: O; first: string }) {
  const p = o.plan.plan
  if (!p) {
    return (
      <Card>
        <CardHeader title="Milestone" subtitle={o.plan.review ? 'A mentor is checking the first study plan.' : `The first plan starts after ${first}'s first weekly test.`} />
      </Card>
    )
  }
  const { steps, current } = milestoneSteps(p)
  const last = o.plan.lastScore
  const within = last == null ? 0 : Math.max(0, Math.min(p.to - p.from, last - p.from))
  const left = last == null ? p.to - p.from : Math.max(0, p.to - last)
  return (
    <Link to="/parent/plan" className="block rounded-card border border-line bg-card p-5 shadow-card transition-shadow hover:shadow-raised sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-3">
            <Target className="size-4 text-primary-600" aria-hidden /> Current milestone · {SUBJECT_NAME[p.subject]}
          </p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {p.from} → {p.to} marks
          </p>
        </div>
        <p className="text-right text-sm text-ink-2">
          {last != null ? (
            <>
              Last score <span className="tabular font-semibold text-ink">{last}</span>
              <span className="block text-caption text-ink-3">{left === 0 ? 'Target reached' : `${left} ${left === 1 ? 'mark' : 'marks'} to go`}</span>
            </>
          ) : (
            'No test yet'
          )}
        </p>
      </div>
      <ProgressBar value={within} max={p.to - p.from} size="md" className="mt-4" label={`${within} of ${p.to - p.from} marks gained towards ${p.to}`} />
      <MilestoneStepper steps={steps} current={current} className="mt-5" />
      {p.approvedByName && (
        <p className="mt-1 flex items-center gap-2 text-caption text-ink-3">
          <CheckCircle2 className="size-4 text-success" aria-hidden /> Plan approved by mentor {p.approvedByName}
          {p.approvedAt ? ` on ${formatDate(p.approvedAt, { day: 'numeric', month: 'short' })}` : ''}
        </p>
      )}
    </Link>
  )
}

function WeekBars({ o }: { o: O }) {
  const max = Math.max(60, ...o.w.days.map((x) => x.minutes))
  const today = new Date().toDateString()
  return (
    <Card>
      <CardHeader title="Study time this week" subtitle={`${formatMinutes(o.w.minutes)} in total`} action={<Link to="/parent/activity" className="text-sm font-semibold text-primary-700 hover:underline">Daily activity</Link>} />
      <ol className="mt-5 grid h-40 grid-cols-7 items-end gap-2 sm:gap-4" aria-label="Minutes studied per day">
        {o.w.days.map((x) => {
          const isToday = x.date.toDateString() === today
          return (
            <li key={x.date.toISOString()} className="flex h-full flex-col items-center justify-end gap-1.5">
              <span className="tabular text-[11px] font-semibold text-ink-3">{x.future ? '' : x.minutes ? shortMinutes(x.minutes) : '0'}</span>
              <span
                className={cn('w-full max-w-10 rounded-t-lg', x.future ? 'h-1 bg-gray-100' : x.minutes ? (isToday ? 'bg-primary-600' : 'bg-primary-300') : 'h-1 bg-gray-200')}
                style={x.minutes ? { height: `${Math.max(6, (x.minutes / max) * 100)}%` } : undefined}
                aria-hidden
              />
              <span className={cn('text-caption font-semibold', isToday ? 'text-primary-700' : 'text-ink-3')}>
                {x.date.toLocaleDateString('en-IN', { weekday: 'short' })}
                <span className="sr-only">: {x.future ? 'not yet' : formatMinutes(x.minutes)}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function ScoresCard({ o }: { o: O }) {
  return (
    <Card>
      <CardHeader title="Last weekly test" subtitle={o.scores[0] ? formatDate(o.scores[0].last.date, { weekday: 'long', day: 'numeric', month: 'short' }) : undefined} action={<Link to="/parent/results" className="text-sm font-semibold text-primary-700 hover:underline">All results</Link>} />
      {o.scores.length ? (
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {o.scores.map((s) => (
            <li key={s.subject}>
              <Link to={s.last.attemptId ? `/parent/results/${s.last.attemptId}` : '/parent/results'} className="block rounded-2xl border border-line p-4 transition-colors hover:border-primary-200 hover:bg-primary-50/40">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
                  <span className="size-2.5 rounded-full" style={{ background: SUBJECT_COLOR[s.subject] }} aria-hidden />
                  {SUBJECT_NAME[s.subject]}
                </p>
                <p className="mt-1.5 flex items-baseline gap-1">
                  <span className="tabular font-display text-[28px] font-semibold leading-none text-ink">{s.last.score}</span>
                  <span className="tabular text-sm text-ink-3">/ {s.last.max}</span>
                </p>
                <Change value={s.change} className="mt-1.5" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-2xl bg-gray-50 p-4 text-sm text-ink-2">No weekly test yet. Scores show here after the first one.</p>
      )}
    </Card>
  )
}

const ALERT_ICON = { danger: AlertTriangle, warning: AlertTriangle, info: Info }
const ALERT_TONE = {
  danger: 'border-danger/30 bg-danger-subtle/60 [&_.ic]:bg-danger-subtle [&_.ic]:text-danger-text',
  warning: 'border-warning/30 bg-warning-subtle/50 [&_.ic]:bg-warning-subtle [&_.ic]:text-warning-text',
  info: 'border-info/25 bg-info-subtle/50 [&_.ic]:bg-info-subtle [&_.ic]:text-info-text',
}

function Alerts({ alerts, first }: { alerts: ParentAlert[]; first: string }) {
  return (
    <section aria-labelledby="alerts-title">
      <h2 id="alerts-title" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <BellRing className="size-5 text-primary-600" aria-hidden /> Alerts
        {alerts.length > 0 && <span className="tabular rounded-full bg-primary-50 px-2 py-0.5 text-caption text-primary-700">{alerts.length}</span>}
      </h2>
      {alerts.length ? (
        <ul className="mt-3 space-y-3">
          {alerts.map((a) => {
            const Icon = ALERT_ICON[a.tone]
            return (
              <li key={a.kind + a.title} className={cn('rounded-card border p-4', ALERT_TONE[a.tone])}>
                <div className="flex items-start gap-3">
                  <span className="ic flex size-9 shrink-0 items-center justify-center rounded-xl" aria-hidden>
                    <Icon className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{a.title}</p>
                    <p className="mt-0.5 text-sm text-ink-2">{a.body}</p>
                    <Link
                      to={a.to}
                      className={cn(
                        a.kind === 'expired' || a.kind === 'expiring' ? buttonClasses('primary', 'sm', 'mt-3') : 'mt-2 inline-flex text-sm font-semibold text-primary-700 hover:underline',
                      )}
                    >
                      {a.cta}
                    </Link>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 flex items-start gap-3 rounded-card border border-line bg-card p-4 text-sm text-ink-2 shadow-card">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          Nothing needs your attention. {first} is studying regularly and the plan is on track.
        </p>
      )}
    </section>
  )
}
