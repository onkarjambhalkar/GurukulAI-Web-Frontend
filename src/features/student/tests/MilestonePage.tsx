import { useMemo, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowRight, CalendarDays, Hourglass, Sparkles, Target, Trophy, X } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, WEEKDAY_LONG } from '@/data/types'
import { studentOf, weakTopics } from '@/data/services/students'
import { buttonClasses } from '@/components/ui/button'
import { Logo } from '@/components/ui/misc'
import { MasteryBadge } from '@/components/common/mastery'
import { MilestoneStepper } from '@/components/common/learning'
import { PlanStatusBadge } from '@/components/common/status'
import { formatWeekdayDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { nextCycleDate, nextPlanAfter } from './test-data'
import { TestNotFound } from './parts'

/* ------------------------------------------------------------------ data */

function milestoneData(d: DB, planId: string, studentId: string) {
  const plan = d.plans.find((p) => p.id === planId && p.studentId === studentId)
  if (!plan) return null
  const score = plan.resultScore ?? null
  const met = score != null && score >= plan.to
  const next = nextPlanAfter(d, plan)
  const weak = weakTopics(d, studentId, { subject: plan.subject, limit: 3 })
  const attempt = d.attempts
    .filter((a) => a.studentId === studentId && a.result?.milestone?.subject === plan.subject && a.result.milestone.from === plan.from && a.result.milestone.to === plan.to && a.result.score === score)
    .sort((x, y) => (y.submittedAt ?? '').localeCompare(x.submittedAt ?? ''))[0]
  return { plan, score, met, next, weak, testDay: studentOf(d, studentId).testDay, nextTest: nextCycleDate(d, studentId), testId: attempt?.testId }
}

/* ------------------------------------------------------------------ page */

/** ST-20 Milestone outcome: a full-screen card after the weekly test, achieved or not yet. */
export default function MilestonePage() {
  const { planId = '' } = useParams()
  const user = useUser()
  const h = useDb((d) => milestoneData(d, planId, user.id), [planId, user.id])
  usePageMeta({ title: h ? (h.met ? 'Milestone reached' : 'Milestone outcome') : 'Milestone' })

  if (!h) return <TestNotFound fullScreen title="We could not find this milestone" body="The link may be old. Your plans are on the My plan page." />

  const { plan, score, met, next, weak } = h
  const subject = SUBJECT_NAME[plan.subject]
  const pending = score == null
  const steps = [...new Set([plan.from, plan.to, plan.to + 10])].filter((n) => n > 0)
  const nextTo = met ? plan.to + 10 : plan.to

  return (
    <main id="main" tabIndex={-1} className="relative flex min-h-dvh flex-col overflow-hidden bg-navy-950 text-white outline-none">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-brand-gradient opacity-90" />
      <div aria-hidden className="pointer-events-none absolute -left-40 top-1/4 size-[520px] rounded-full bg-primary-500/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[420px] rounded-full bg-gold-500/25 blur-3xl" />
      {met && <Confetti />}

      <header className="relative flex items-center justify-between px-4 py-4 sm:px-8">
        <Logo onDark variant="full" className="h-8" />
        <Link to={paths.home} aria-label="Close and go home" className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20">
          <X className="size-5" aria-hidden />
        </Link>
      </header>

      <div className="relative flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-6">
        <section aria-labelledby="ms-title" className="w-full max-w-xl motion-safe:animate-pop-in">
          <div className="text-center">
            <span
              className={cn(
                'mx-auto flex size-20 items-center justify-center rounded-3xl shadow-raised [&_svg]:size-10',
                met ? 'bg-gold-gradient text-navy-950' : pending ? 'bg-white/15 text-white' : 'bg-white text-primary-700',
              )}
              aria-hidden
            >
              {met ? <Trophy /> : pending ? <Hourglass /> : <Target />}
            </span>
            <p className="mt-5 text-sm font-semibold uppercase tracking-[0.14em] text-gold-300">
              {subject} · {plan.from} → {plan.to}
            </p>
            <h1 id="ms-title" className="mt-2 font-display text-3xl font-bold sm:text-4xl">
              {pending ? 'This milestone is still on' : met ? 'Milestone reached!' : 'Not this time, but close'}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-white/80">
              {pending
                ? `Your ${WEEKDAY_LONG[h.testDay]} weekly test decides it. Keep working through this week's plan.`
                : met
                  ? `You scored ${score} in ${subject}, past your target of ${plan.to}. That is real progress.`
                  : `You scored ${score}. ${plan.to - score!} more marks would have reached ${plan.to}. Your next plan works on what held you back.`}
            </p>
          </div>

          {!pending && (
            <div className="mt-7 grid grid-cols-3 gap-2 text-center sm:gap-3">
              <Stat label="Your score" value={score!} highlight />
              <Stat label="Target" value={plan.to} />
              <Stat label={met ? 'Next target' : 'Target again'} value={nextTo} />
            </div>
          )}

          <div className="mt-7 rounded-3xl bg-white/10 p-5 ring-1 ring-white/15 backdrop-blur-sm sm:p-6">
            <MilestoneStepper steps={steps} current={met ? plan.to + 10 : plan.to} reached={met ? [plan.from, plan.to] : [plan.from]} onDark />
            <div className="mt-5 border-t border-white/15 pt-4">
              {next ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-caption text-white/70">Your next plan</p>
                    <p className="font-semibold">
                      {subject} {next.from} → {next.to}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-0.5 py-0.5">
                    <PlanStatusBadge status={next.status} />
                  </span>
                  {next.status === 'under_review' && <p className="w-full text-sm text-white/75">A mentor is checking it. You will get a notification when it is ready.</p>}
                </div>
              ) : (
                <p className="flex items-center gap-2 text-sm text-white/80">
                  <CalendarDays className="size-4 shrink-0" aria-hidden />
                  Next weekly test: {formatWeekdayDate(h.nextTest)}
                </p>
              )}
            </div>
          </div>

          {!pending && weak.length > 0 && (
            <div className="mt-4 rounded-3xl bg-white p-5 text-ink shadow-raised sm:p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <Sparkles className="size-5 text-primary-600" aria-hidden />
                {met ? 'To reach ' + nextTo + ', work on' : 'Topics that held you back'}
              </h2>
              <ul className="mt-3 divide-y divide-line">
                {weak.map((w) => (
                  <li key={w.topic.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{w.topic.name}</p>
                      <p className="truncate text-caption text-ink-3">{w.chapter.name}</p>
                    </div>
                    <MasteryBadge value={w.mastery} />
                    <Link to={paths.practice(w.topic.id)} aria-label={`Practise ${w.topic.name}`} className="flex size-9 items-center justify-center rounded-[10px] text-primary-700 hover:bg-primary-50">
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link to={paths.plan} className={cn(buttonClasses('primary', 'lg', 'w-full'), 'bg-gold-500 text-navy-950 hover:bg-gold-300')}>
              {met ? 'Start next milestone' : 'See my next plan'}
            </Link>
            {weak[0] ? (
              <Link to={paths.practice(weak[0].topic.id)} className={buttonClasses('inverse', 'lg', 'w-full')}>
                Revise weak topics
              </Link>
            ) : h.testId ? (
              <Link to={paths.testResult(h.testId)} className={buttonClasses('inverse', 'lg', 'w-full')}>
                See test result
              </Link>
            ) : (
              <Link to={paths.home} className={buttonClasses('inverse', 'lg', 'w-full')}>
                Go home
              </Link>
            )}
          </div>
          {h.testId && weak[0] && (
            <p className="mt-4 text-center">
              <Link to={paths.testResult(h.testId)} className="text-sm font-semibold text-white/80 underline-offset-4 hover:text-white hover:underline">
                See the full test result
              </Link>
            </p>
          )}
        </section>
      </div>
    </main>
  )
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={cn('rounded-2xl p-3 ring-1 sm:p-4', highlight ? 'bg-white text-navy-950 ring-white' : 'bg-white/10 ring-white/15')}>
      <p className={cn('text-caption', highlight ? 'text-ink-3' : 'text-white/70')}>{label}</p>
      <p className="tabular font-display text-3xl font-bold sm:text-4xl">{value}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ confetti */

const COLORS = ['#F2A727', '#FFFFFF', '#B794FF', '#F7C867', '#6D1DF9']

/** A short burst of falling paper. Hidden for people who prefer less motion. */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 12) * 0.12,
        duration: 2.6 + ((i * 7) % 10) / 6,
        drift: ((i % 7) - 3) * 30,
        size: 6 + (i % 4) * 2,
        color: COLORS[i % COLORS.length],
        round: i % 3 === 0,
      })),
    [],
  )
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={cn('absolute top-0 block', p.round ? 'rounded-full' : 'rounded-[2px]')}
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.round ? p.size : p.size * 1.6,
              backgroundColor: p.color,
              animation: `confetti-fall ${p.duration}s cubic-bezier(0.3, 0.6, 0.5, 1) ${p.delay}s 2 both`,
              '--drift': `${p.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
