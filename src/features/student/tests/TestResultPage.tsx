import type { ReactNode } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { ArrowRight, CheckCircle2, CircleDashed, Clock, Flag, Hourglass, ListChecks, MinusCircle, PartyPopper, Sparkles, Target, TrendingUp, XCircle } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type AttemptResult, type TopicResult } from '@/data/types'
import { findTopic } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { buttonClasses } from '@/components/ui/button'
import { Banner } from '@/components/ui/feedback'
import { IconCircle } from '@/components/ui/misc'
import { MasteryBadge } from '@/components/common/mastery'
import { MilestoneStepper } from '@/components/common/learning'
import { PlanStatusBadge } from '@/components/common/status'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatDate, formatTime, percent } from '@/lib/format'
import { bandOf } from '@/lib/mastery'
import { cn, pluralize } from '@/lib/utils'
import { paths } from '../paths'
import { findTest, formatSeconds, inProgressAttempt, KIND_LABEL, latestSubmitted, markingOf, milestonePlanFor, planOutcome, testSubjectLabel, type PlanOutcome } from './test-data'
import { ScoreChange, SubjectMark, TestNotFound } from './parts'

/* ------------------------------------------------------------------ data */

function resultData(d: DB, id: string, studentId: string) {
  const t = findTest(d, id, studentId)
  if (!t) return null
  const a = latestSubmitted(d, t.id, studentId)
  if (!a) return { t, a: null, inProgress: !!inProgressAttempt(d, t.id, studentId) } as const
  const r = a.result
  const topics = r.byTopic
    .map((tr) => {
      const found = findTopic(d, tr.topicId)
      return found ? { ...tr, name: found.topic.name, chapterName: found.chapter.name, subject: found.chapter.subject } : null
    })
    .filter((x): x is TopicRow => !!x)
    .sort((x, y) => delta(x) - delta(y))
  const tested = r.milestone ? milestonePlanFor(d, studentId, a) : null
  return {
    t,
    a,
    inProgress: false,
    r,
    topics,
    label: testSubjectLabel(d, t),
    marking: markingOf(d, t, studentId),
    outcome: planOutcome(d, studentId, t, a),
    tested,
  } as const
}

type TopicRow = TopicResult & { name: string; chapterName: string; subject: keyof typeof SUBJECT_NAME }
type H = Extract<NonNullable<ReturnType<typeof resultData>>, { r: AttemptResult }>

const delta = (t: TopicResult) => (t.masteryAfter ?? 0) - (t.masteryBefore ?? t.masteryAfter ?? 0)

/* ------------------------------------------------------------------ page */

/** ST-17 Test result: score, accuracy, subject and topic breakdown, mastery change and what happens to the plan. */
export default function TestResultPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const location = useLocation()
  const justSubmitted = !!(location.state as { submitted?: boolean } | null)?.submitted
  const h = useDb((d) => resultData(d, id, user.id), [id, user.id])
  usePageMeta({ title: h && h.a ? `${h.t.title} result` : 'Result', back: paths.tests, hideDesktopTitle: !!h?.a })

  if (!h) return <TestNotFound />
  if (!h.a) {
    if (h.inProgress) return <Navigate to={paths.testAttempt(h.t.id)} replace />
    return <TestNotFound title="No result yet" body="You have not taken this test yet. Results appear here as soon as you submit." />
  }

  return (
    <div className="space-y-6">
      {justSubmitted && (
        <Banner tone="success" title="Test submitted">
          Your answers are saved and your mastery is updated. {h.r.planUpdate === 'pending_review' ? 'A mentor will check your next plan.' : ''}
        </Banner>
      )}
      <ScoreHero h={h as H} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <AnswerSplit h={h as H} />
          {h.r.bySubject.length > 1 && <SubjectBreakdown h={h as H} />}
          <TopicTable h={h as H} />
        </div>
        <aside className="space-y-6 lg:sticky lg:top-24">
          {h.r.milestone && <MilestoneCard h={h as H} />}
          <PlanCard outcome={h.outcome} isChapter={h.t.kind === 'chapter'} />
          <Card>
            <div className="grid gap-2">
              <Link to={paths.testReview(h.t.id)} className={buttonClasses('primary', 'lg', 'w-full')}>
                Review answers
              </Link>
              <Link to={paths.tests} className={buttonClasses('secondary', 'md', 'w-full')}>
                Back to tests
              </Link>
            </div>
            <p className="mt-3 text-caption text-ink-3">You are compared only with your own target. There is no rank or percentile.</p>
          </Card>
        </aside>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ hero */

function ScoreHero({ h }: { h: H }) {
  const { t, r, a } = h
  const change = r.previousScore != null ? r.score - r.previousScore : null
  const attempted = r.correct + r.wrong
  return (
    <section aria-labelledby="result-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-8">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 size-72 rounded-full bg-gold-500/20 blur-3xl" />
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-caption font-semibold">{KIND_LABEL[t.kind]}</span>
            <span className="text-caption text-white/75">
              {formatDate(a.submittedAt ?? a.startedAt)} · {formatTime(a.submittedAt ?? a.startedAt)}
            </span>
          </div>
          <h1 id="result-title" className="mt-3 font-display text-2xl font-semibold sm:text-3xl">
            {t.kind === 'combined' ? 'Combined weekly test' : t.kind === 'weekly' ? `${h.label} weekly test` : h.label}
          </h1>
          <div className="mt-4 flex items-end gap-4">
            <p className="tabular font-display text-6xl font-bold leading-none sm:text-7xl">
              {r.score}
              <span className="text-2xl font-semibold text-white/70 sm:text-3xl"> / {r.maxScore}</span>
            </p>
            <div className="pb-1.5">
              <ScoreChange change={change} onDark className="text-sm" />
              {r.previousScore != null && <p className="tabular text-caption text-white/70">Last week {r.previousScore}</p>}
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 sm:gap-3 md:w-[420px]">
          <HeroStat icon={<Target />} label="Accuracy" value={attempted ? percent(r.accuracy) : '—'} />
          <HeroStat icon={<Clock />} label="Time" value={formatSeconds(r.timeSec)} />
          <HeroStat icon={<ListChecks />} label="Attempted" value={`${attempted}/${attempted + r.skipped}`} />
        </dl>
      </div>
    </section>
  )
}

function HeroStat({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/12 p-3 ring-1 ring-white/15 backdrop-blur-sm">
      <dt className="flex items-center gap-1.5 text-caption text-white/75 [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="tabular mt-1 font-display text-lg font-semibold sm:text-xl">{value}</dd>
    </div>
  )
}

/* ------------------------------------------------------------------ correct / wrong / skipped */

function AnswerSplit({ h }: { h: H }) {
  const { r, marking } = h
  const total = r.correct + r.wrong + r.skipped
  const items = [
    { key: 'correct', label: 'Correct', n: r.correct, icon: <CheckCircle2 />, bar: 'bg-success', text: 'text-success-text', note: `+${r.correct * marking.correct} marks` },
    { key: 'wrong', label: 'Wrong', n: r.wrong, icon: <XCircle />, bar: 'bg-danger', text: 'text-danger-text', note: marking.wrong < 0 ? `−${r.wrong * Math.abs(marking.wrong)} marks` : 'No negative' },
    { key: 'skipped', label: 'Skipped', n: r.skipped, icon: <MinusCircle />, bar: 'bg-gray-300', text: 'text-ink-3', note: '0 marks' },
  ]
  return (
    <Card>
      <CardHeader title="How you answered" subtitle={total ? `${pluralize(total, 'question')} in this test` : 'Question-level detail is not available for this test'} />
      {total > 0 && (
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-gray-100" aria-hidden>
          {items.map((i) => (i.n > 0 ? <div key={i.key} className={i.bar} style={{ width: `${(i.n / total) * 100}%` }} /> : null))}
        </div>
      )}
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {items.map((i) => (
          <li key={i.key} className="rounded-2xl border border-line p-4">
            <p className={cn('flex items-center gap-1.5 text-sm font-semibold [&_svg]:size-4', i.text)}>
              {i.icon}
              {i.label}
            </p>
            <p className="tabular mt-1 font-display text-3xl font-semibold text-ink">{i.n}</p>
            <p className="tabular text-caption text-ink-3">{i.note}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ------------------------------------------------------------------ subjects (combined) */

function SubjectBreakdown({ h }: { h: H }) {
  return (
    <Card>
      <CardHeader title="By subject" subtitle="Each subject is scored out of 100" />
      <ul className="mt-4 space-y-4">
        {h.r.bySubject.map((s) => (
          <li key={s.subject} className="flex items-center gap-3">
            <SubjectMark subject={s.subject} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-ink">{SUBJECT_NAME[s.subject]}</span>
                <span className="tabular text-sm font-semibold text-ink">
                  {s.score}
                  <span className="font-normal text-ink-3"> / {s.max}</span>
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-gray-100" role="meter" aria-valuenow={s.score} aria-valuemin={0} aria-valuemax={s.max} aria-label={`${SUBJECT_NAME[s.subject]} score`}>
                <div className="h-full rounded-full" style={{ width: `${(s.score / s.max) * 100}%`, backgroundColor: SUBJECT_COLOR[s.subject] }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ------------------------------------------------------------------ topics */

function TopicTable({ h }: { h: H }) {
  if (!h.topics.length) {
    return (
      <Card>
        <CardHeader title="Topics in this test" />
        <p className="mt-3 text-sm text-ink-3">Topic detail is not available for this test. Your next tests will show how each topic changed.</p>
      </Card>
    )
  }
  const up = h.topics.filter((t) => delta(t) > 0.005).length
  const down = h.topics.filter((t) => delta(t) < -0.005).length
  return (
    <Card padded={false}>
      <div className="p-5 pb-3 sm:p-6 sm:pb-3">
        <CardHeader
          title="Topics in this test"
          subtitle={`${pluralize(up, 'topic')} improved${down ? `, ${down} dropped` : ''}. Topics that need work come first.`}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <caption className="sr-only">Score and mastery change for each topic</caption>
          <thead>
            <tr className="border-y border-line bg-gray-50 text-left text-caption font-semibold text-ink-3">
              <th scope="col" className="px-5 py-2.5 sm:px-6">
                Topic
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center">
                Right · Wrong · Left
              </th>
              <th scope="col" className="px-3 py-2.5">
                Mastery before → after
              </th>
              <th scope="col" className="px-5 py-2.5 text-right sm:px-6">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {h.topics.map((t) => {
              const dlt = delta(t)
              const weak = bandOf(t.masteryAfter) === 'weak' || dlt < -0.005
              return (
                <tr key={t.topicId} className="align-middle">
                  <th scope="row" className="px-5 py-3 text-left font-normal sm:px-6">
                    <span className="block font-semibold text-ink">{t.name}</span>
                    <span className="block text-caption text-ink-3">{t.chapterName}</span>
                  </th>
                  <td className="tabular px-3 py-3 text-center text-ink-2">
                    <span className="text-success-text">{t.correct}</span> · <span className="text-danger-text">{t.wrong}</span> · <span className="text-ink-3">{t.skipped}</span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <MasteryBadge value={t.masteryBefore} />
                      <ArrowRight className="size-4 shrink-0 text-ink-3" aria-label="to" />
                      <MasteryBadge value={t.masteryAfter} showPercent />
                      {Math.abs(dlt) > 0.005 && (
                        <span className={cn('tabular text-caption font-semibold', dlt > 0 ? 'text-success-text' : 'text-danger-text')}>
                          {dlt > 0 ? '+' : '−'}
                          {Math.round(Math.abs(dlt) * 100)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right sm:px-6">
                    {weak ? (
                      <Link to={paths.practice(t.topicId)} className="inline-flex h-9 items-center gap-1 rounded-[10px] px-2.5 text-sm font-semibold text-primary-700 hover:bg-primary-50">
                        Practise <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-caption font-semibold text-success-text">
                        <TrendingUp className="size-4" aria-hidden /> On track
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line px-5 py-3 sm:px-6">
        <p className="text-caption text-ink-3">Mastery changes with every answer. Hard questions count a little more, and a wrong answer after a hint counts less.</p>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ milestone */

function MilestoneCard({ h }: { h: H }) {
  const m = h.r.milestone!
  const steps = [...new Set([m.from, m.to, m.met ? m.to + 10 : m.to].filter((n) => n > 0))].sort((a, b) => a - b)
  return (
    <Card className={cn('relative overflow-hidden', m.met ? 'border-success/40' : 'border-warning/40')}>
      <div className="flex items-start gap-3">
        <IconCircle tone={m.met ? 'success' : 'warning'}>{m.met ? <PartyPopper /> : <Flag />}</IconCircle>
        <div className="min-w-0">
          <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">{SUBJECT_NAME[m.subject]} milestone</p>
          <h2 className="t-h3 text-ink">{m.met ? `You reached ${m.to} marks` : `${m.to - h.r.score} marks short of ${m.to}`}</h2>
        </div>
      </div>
      <MilestoneStepper steps={steps} current={m.met ? m.to : m.from} reached={steps.filter((s) => s <= (m.met ? m.to : m.from))} className="mt-5" />
      <p className="mt-4 text-sm text-ink-2">
        {m.met
          ? `Target was ${m.from} → ${m.to}. Your next milestone is ${m.to} → ${m.to + 10}.`
          : `Target was ${m.from} → ${m.to}. Your next plan works on the topics that held you back, with the same target.`}
      </p>
      {h.tested && (
        <Link to={paths.milestone(h.tested.id)} className={buttonClasses(m.met ? 'primary' : 'secondary', 'md', 'mt-4 w-full')}>
          {m.met ? 'Celebrate and see what is next' : 'See what happens next'}
        </Link>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ plan */

function PlanCard({ outcome, isChapter }: { outcome: PlanOutcome; isChapter: boolean }) {
  if (outcome.kind === 'pending') {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <IconCircle tone="review">
            <Hourglass />
          </IconCircle>
          <div className="min-w-0">
            <h2 className="t-h3 text-ink">Your new plan is being checked</h2>
            <p className="mt-1 text-sm text-ink-2">
              {outcome.reviewer ? `${outcome.reviewer} is` : 'A mentor is'} checking your {SUBJECT_NAME[outcome.plan.subject]} plan {outcome.plan.from} → {outcome.plan.to}. You will get a notification when it is ready, usually within a day.
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3">
          <span className="text-sm text-ink-2">Until then, keep your current plan.</span>
          <PlanStatusBadge status="under_review" />
        </div>
        <Link to={paths.plan} className={buttonClasses('secondary', 'md', 'mt-4 w-full')}>
          See my plan
        </Link>
      </Card>
    )
  }
  if (outcome.kind === 'ready') {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <IconCircle tone="success">
            <Sparkles />
          </IconCircle>
          <div className="min-w-0">
            <h2 className="t-h3 text-ink">Your plan is updated</h2>
            <p className="mt-1 text-sm text-ink-2">
              {SUBJECT_NAME[outcome.plan.subject]} {outcome.plan.from} → {outcome.plan.to}
              {outcome.plan.approvedByName ? `, approved by ${outcome.plan.approvedByName}` : ''}.
            </p>
          </div>
        </div>
        <Link to={paths.plan} className={buttonClasses('primary', 'md', 'mt-4 w-full')}>
          See my plan
        </Link>
      </Card>
    )
  }
  return (
    <Card>
      <div className="flex items-start gap-3">
        <IconCircle tone="neutral">
          <CircleDashed />
        </IconCircle>
        <div className="min-w-0">
          <h2 className="t-h3 text-ink">Your plan stays the same</h2>
          <p className="mt-1 text-sm text-ink-2">
            {isChapter
              ? 'Chapter tests update your topic mastery. Your plan changes after your weekly test.'
              : 'This test updates your mastery. Your subject plans change after each subject weekly test.'}
          </p>
        </div>
      </div>
      {outcome.plan && (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-gray-50 px-4 py-3">
          <span className="text-sm font-semibold text-ink">
            {SUBJECT_NAME[outcome.plan.subject]} {outcome.plan.from} → {outcome.plan.to}
          </span>
          <PlanStatusBadge status={outcome.plan.status} />
        </div>
      )}
      <Link to={paths.plan} className={buttonClasses('secondary', 'md', 'mt-4 w-full')}>
        See my plan
      </Link>
    </Card>
  )
}

