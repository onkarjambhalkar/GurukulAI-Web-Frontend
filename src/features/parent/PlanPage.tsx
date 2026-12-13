import { CheckCircle2, Hourglass, MessageSquareQuote, PartyPopper, RotateCcw, Target, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, WEEKDAYS, WEEKDAY_LONG, type Plan } from '@/data/types'
import { findTopic, scoreSeries, studentOf } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { MilestoneStepper, TaskItem } from '@/components/common/learning'
import { MasteryBadge } from '@/components/common/mastery'
import { PlanStatusBadge } from '@/components/common/status'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { milestoneSteps } from '@/features/student/journey/shared'
import { planProgress, useChild, type ChildInfo } from './data'
import { NoChild, ParentHeader } from './parts'

function planData(d: DB, child: ChildInfo) {
  const pp = planProgress(d, child.id)
  const s = studentOf(d, child.id)
  const p = pp.plan
  const focus = (p?.focus ?? []).map((f) => {
    const ft = findTopic(d, f.topicId)
    return { ...f, name: ft?.topic.name ?? 'Topic', chapter: ft?.chapter.name ?? '', weightage: ft?.chapter.weightage ?? 0 }
  })
  const latest = p ? scoreSeries(d, child.id, p.subject).filter((x) => !x.missed).pop() : undefined
  const met = !!(p && latest && latest.score >= p.to && new Date(latest.date) >= new Date(p.weekStart))
  const history = pp.history.filter((h) => h.status === 'completed')
  return { ...pp, testDay: s.testDay, focus, met, latest, history, chapterName: (id?: string) => (id ? d.chapters.find((c) => c.id === id)?.name : undefined) }
}

/** PA-05 Study plan and target: milestone, focus topics, this week's tasks (done or not) and the mentor's approval. View only. */
export default function PlanPage() {
  usePageMeta({ title: 'Plan', hideDesktopTitle: true })
  const { children, child, setChild } = useChild()
  const p = useDb((d) => (child ? planData(d, child) : null), [child?.id])
  if (!child || !p) return <NoChild />

  const plan = p.plan

  if (!plan) {
    return (
      <div className="space-y-6">
        <ParentHeader title="Study plan and target" children={children} child={child} onChild={setChild} />
        <Card>
          <EmptyState
            icon={p.review ? <Hourglass /> : <Target />}
            title={p.review ? 'The first plan is being checked' : 'No study plan yet'}
            body={p.review ? `A mentor is reviewing ${child.first}'s first plan. It usually takes less than a day, and it shows here as soon as it is approved.` : `The first plan is made after ${child.first}'s first weekly test.`}
          />
        </Card>
      </div>
    )
  }

  const { steps, current } = milestoneSteps(plan)
  const last = p.lastScore
  const gained = last == null ? 0 : Math.max(0, Math.min(plan.to - plan.from, last - plan.from))

  return (
    <div className="space-y-6">
      <ParentHeader title="Study plan and target" subtitle={`What ${child.first} is working on this week. Only the mentor and ${child.first} can change it.`} children={children} child={child} onChild={setChild} />

      <StateBanner plan={plan} met={p.met} review={p.review} first={child.first} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink-3">Current milestone · {SUBJECT_NAME[plan.subject]}</p>
                <p className="mt-1 font-display text-[32px] font-semibold leading-10 text-ink">
                  {plan.from} → {plan.to} <span className="text-lg text-ink-3">marks</span>
                </p>
              </div>
              <PlanStatusBadge status={plan.status} />
            </div>
            <ProgressBar value={gained} max={plan.to - plan.from} size="md" className="mt-4" label={`${gained} of ${plan.to - plan.from} marks gained`} />
            <p className="mt-2 text-sm text-ink-2">
              {last == null ? 'No weekly test yet for this plan.' : last >= plan.to ? `Last score ${last}: target reached.` : `Last score ${last}: ${plan.to - last} ${plan.to - last === 1 ? 'mark' : 'marks'} to go. Next test on ${WEEKDAY_LONG[p.testDay]}.`}
            </p>
            <MilestoneStepper steps={steps} current={current} className="mt-5" />
          </Card>

          <Card>
            <CardHeader title="This week's tasks" subtitle={`${p.done} of ${p.total} done · started ${formatDate(plan.weekStart, { weekday: 'short', day: 'numeric', month: 'short' })}`} />
            <ProgressBar value={p.done} max={Math.max(1, p.total)} tone="success" className="mt-3" label={`${p.done} of ${p.total} tasks done`} />
            <div className="mt-4 space-y-4">
              {orderedDays(p.testDay).map((day) => {
                const tasks = plan.tasks.filter((t) => t.day === day)
                if (!tasks.length) return null
                return (
                  <div key={day}>
                    <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">{WEEKDAY_LONG[day]}</p>
                    <ul className="divide-y divide-line">
                      {tasks.map((t) => (
                        <li key={t.id}>
                          <TaskItem readOnly title={t.title} type={t.type} done={t.done} minutes={t.minutes} meta={t.done ? 'Done' : 'Not done yet'} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
            <p className="mt-3 border-t border-line pt-3 text-caption text-ink-3">Tasks are ticked by {child.first} in the student app. You can follow along here.</p>
          </Card>
        </div>

        <aside className="min-w-0 space-y-6" aria-label="Focus and mentor">
          {plan.approvedByName && (
            <Card className="bg-primary-50/50">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
                  <MessageSquareQuote className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">Approved by mentor {plan.approvedByName}</p>
                  {plan.approvedAt && <p className="text-caption text-ink-3">{formatDate(plan.approvedAt, { weekday: 'long', day: 'numeric', month: 'short' })}</p>}
                  <p className="mt-2 text-sm text-ink-2">
                    {plan.reviewNote ?? `Every plan is made from ${child.first}'s test results and checked by a mentor before it starts.`}
                  </p>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Focus topics" subtitle="Where the next marks come from" />
            <ul className="mt-3 divide-y divide-line">
              {p.focus.map((f, i) => (
                <li key={f.topicId} className="flex items-start gap-3 py-3">
                  <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-caption font-bold text-ink-2">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-ink">{f.name}</p>
                    <p className="text-caption text-ink-3">{f.chapter}</p>
                    <p className="mt-1 text-caption text-ink-2">Carries about {f.weightage} marks in the exam. Could add {Math.max(1, Math.round(f.expectedGain))} marks this week.</p>
                  </div>
                  <MasteryBadge value={f.mastery} />
                </li>
              ))}
              {!p.focus.length && <li className="py-3 text-sm text-ink-3">Revision of all topics this week.</li>}
            </ul>
          </Card>

          {p.history.length > 0 && (
            <Card>
              <CardHeader title="Milestones so far" />
              <ol className="mt-3 space-y-3">
                {p.history.map((h) => (
                  <HistoryRow key={h.id} h={h} />
                ))}
              </ol>
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
}

function orderedDays(testDay: (typeof WEEKDAYS)[number]) {
  const i = WEEKDAYS.indexOf(testDay)
  return [...WEEKDAYS.slice(i + 1), ...WEEKDAYS.slice(0, i + 1)]
}

function HistoryRow({ h }: { h: Plan }) {
  const met = h.resultScore != null && h.resultScore >= h.to
  return (
    <li className="flex items-center gap-3">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', met ? 'bg-success text-white' : 'bg-warning-subtle text-warning-text')}>
        {met ? <CheckCircle2 className="size-4" aria-hidden /> : <RotateCcw className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">
          {SUBJECT_NAME[h.subject]} {h.from} → {h.to}
        </p>
        <p className="text-caption text-ink-3">{formatDate(h.weekStart, { day: 'numeric', month: 'short' })}</p>
      </div>
      <span className="tabular text-right text-sm">
        <span className="font-semibold text-ink">{h.resultScore ?? '—'}</span>
        <span className="block text-caption text-ink-3">{met ? 'Reached' : 'Not yet'}</span>
      </span>
    </li>
  )
}

function StateBanner({ plan, met, review, first }: { plan: Plan; met: boolean; review: Plan | null; first: string }) {
  let icon: ReactNode
  let title: string
  let body: string
  let tone: string
  if (met) {
    icon = <PartyPopper className="size-5" aria-hidden />
    title = `Target reached: ${plan.to} marks!`
    body = `${first} reached this milestone. The next plan is being prepared and a mentor checks it before it starts.`
    tone = 'border-success/30 bg-success-subtle/60 text-success-text'
  } else if (review) {
    icon = <Hourglass className="size-5" aria-hidden />
    title = 'A new plan is being checked'
    body = `A mentor is reviewing ${first}'s next plan (${SUBJECT_NAME[review.subject]} ${review.from} → ${review.to}). Until then, this week's plan carries on.`
    tone = 'border-review/25 bg-review-subtle/60 text-review'
  } else if (plan.status === 'reinforcing') {
    icon = <RotateCcw className="size-5" aria-hidden />
    title = 'Same target, one more week'
    body = `The last test fell a little short, so ${first} keeps working on the same topics with extra practice. This is normal.`
    tone = 'border-warning/30 bg-warning-subtle/60 text-warning-text'
  } else if (plan.status === 'advanced') {
    icon = <TrendingUp className="size-5" aria-hidden />
    title = 'Moved ahead early'
    body = `${first} did well, so the plan moved on to harder topics.`
    tone = 'border-success/30 bg-success-subtle/60 text-success-text'
  } else return null
  return (
    <div className={cn('flex items-start gap-3 rounded-card border p-4', tone)} role="status">
      <span className="mt-0.5">{icon}</span>
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-sm text-ink-2">{body}</p>
      </div>
    </div>
  )
}
