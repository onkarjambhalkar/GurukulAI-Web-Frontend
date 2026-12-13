import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowRight, CheckCircle2, Clock, Lightbulb, ListChecks, RotateCcw, Target, TrendingDown, TrendingUp, XCircle } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import type { Question } from '@/data/types'
import { weakTopics } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { buttonClasses } from '@/components/ui/button'
import { MasteryBadge, MasteryBar, MasteryRing } from '@/components/common/mastery'
import { RichText } from '@/components/common/tex'
import { formatClock, percent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { chapterOfTopic } from './data'
import { LearnNotFound } from './parts'

function summaryData(d: DB, studentId: string, topicId: string, sessionId: string) {
  const s = d.practice.find((x) => x.id === sessionId && x.studentId === studentId)
  const found = chapterOfTopic(d, studentId, topicId)
  if (!s || !found) return null
  const byId = new Map(d.questions.map((q) => [q.id, q]))
  const rows = s.answers.map((a, i) => ({ n: i + 1, a, q: byId.get(a.questionId) })).filter((r): r is { n: number; a: typeof r.a; q: Question } => !!r.q)
  const correct = s.answers.filter((a) => a.correct).length
  const timeSec = s.answers.reduce((x, a) => x + a.timeSec, 0)
  const nextTopic = weakTopics(d, studentId, { subject: found.chapter.subject, limit: 6 }).find((w) => w.topic.id !== topicId) ?? null
  return { s, ...found, rows, correct, timeSec, nextTopic }
}

/** ST-13 Practice summary: attempted, correct, accuracy, time and topic mastery before → after. */
export default function PracticeSummaryPage() {
  const { topic: topicId = '', sessionId = '' } = useParams()
  const user = useUser()
  const h = useDb((d) => summaryData(d, user.id, topicId, sessionId), [user.id, topicId, sessionId])
  usePageMeta({ title: 'Practice summary', back: h ? paths.chapter(h.chapter) : paths.learn, hideDesktopTitle: !!h })

  if (!h) return <LearnNotFound title="We could not find this practice" body="The link may be old. Start a new practice from the chapter page." />

  const attempted = h.s.answers.length
  const acc = attempted ? h.correct / attempted : 0
  const before = h.s.masteryBefore
  const after = h.s.masteryAfter
  const delta = after != null ? after - (before ?? 0) : 0
  const great = acc >= 0.8

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-raised sm:p-8" aria-labelledby="ps-title">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex size-28 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20">
            <div className="text-center">
              <p className="tabular font-display text-4xl font-bold leading-none">{percent(acc)}</p>
              <p className="mt-1 text-caption text-white/75">accuracy</p>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gold-300">Practice complete</p>
            <h1 id="ps-title" className="mt-1 font-display text-2xl font-semibold sm:text-3xl">
              {great ? 'Excellent work!' : acc >= 0.5 ? 'Good effort. Keep going' : 'Every attempt helps you learn'}
            </h1>
            <p className="mt-1 text-white/80">
              {h.topic.name} · {h.chapter.name}
            </p>
          </div>
        </div>
        <dl className="relative mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <Stat icon={<ListChecks />} label="Attempted" value={`${attempted}/${h.s.count}`} />
          <Stat icon={<CheckCircle2 />} label="Correct" value={String(h.correct)} />
          <Stat icon={<Clock />} label="Time" value={formatClock(h.timeSec)} />
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <Card>
          <CardHeader title="Topic mastery" subtitle={h.topic.name} />
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <MasteryRing value={after} size={88} stroke={8} />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <MasteryBadge value={before} />
                <ArrowRight className="size-4 text-ink-3" aria-label="to" />
                <MasteryBadge value={after} showPercent />
                {Math.abs(delta) > 0.004 && (
                  <span className={cn('tabular inline-flex items-center gap-1 text-sm font-semibold', delta > 0 ? 'text-success-text' : 'text-danger-text')}>
                    {delta > 0 ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
                    {delta > 0 ? '+' : '−'}
                    {Math.round(Math.abs(delta) * 100)} points
                  </span>
                )}
              </div>
              <MasteryBar value={after} hidePercent />
              <p className="text-sm text-ink-2">
                {after != null && after >= 0.75
                  ? 'You are at the 75% target for this topic. Nice.'
                  : delta > 0
                    ? 'Your mastery went up. A couple more sessions like this reach the 75% target.'
                    : 'Mastery dipped a little. Read the solutions below, then try an easier set.'}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <div className="grid gap-2">
            <Link to={paths.practice(h.topic.id)} className={buttonClasses('primary', 'lg', 'w-full')}>
              <RotateCcw className="size-5" aria-hidden /> Practise again
            </Link>
            {h.nextTopic ? (
              <Link to={paths.practice(h.nextTopic.topic.id)} className={buttonClasses('secondary', 'md', 'w-full')}>
                Next topic: {h.nextTopic.topic.name}
              </Link>
            ) : (
              <Link to={paths.home} className={buttonClasses('secondary', 'md', 'w-full')}>
                Back to home
              </Link>
            )}
            <Link to={paths.chapter(h.chapter)} className={buttonClasses('ghost', 'md', 'w-full')}>
              Back to chapter
            </Link>
          </div>
          {h.nextTopic && (
            <p className="mt-3 flex items-start gap-2 text-caption text-ink-3">
              <Target className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {h.nextTopic.topic.name} is your next weakest topic in this subject.
            </p>
          )}
        </Card>
      </div>

      <Card padded={false}>
        <div className="p-5 pb-2 sm:p-6 sm:pb-2">
          <CardHeader title="Your answers" subtitle="Open any question to see the solution again" />
        </div>
        {h.rows.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-ink-3">No questions were answered in this practice.</p>
        ) : (
          <ol className="divide-y divide-line">
            {h.rows.map((r) => (
              <AnswerRow key={r.q.id} n={r.n} q={r.q} correct={r.a.correct} timeSec={r.a.timeSec} hint={!!r.a.hintUsed} />
            ))}
          </ol>
        )}
      </Card>
    </div>
  )
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/12 p-3 ring-1 ring-white/15">
      <dt className="flex items-center gap-1.5 text-caption text-white/75 [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="tabular mt-1 font-display text-xl font-semibold">{value}</dd>
    </div>
  )
}

function AnswerRow({ n, q, correct, timeSec, hint }: { n: number; q: Question; correct: boolean; timeSec: number; hint: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="px-5 py-3 sm:px-6">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 text-left">
        {correct ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label="Correct" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-label="Wrong" />}
        <span className="min-w-0 flex-1">
          <span className="tabular text-caption font-semibold text-ink-3">Q{n}</span>
          <RichText as="span" text={q.stem} className="line-clamp-2 block text-sm text-ink" />
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="tabular text-caption text-ink-3">{formatClock(timeSec)}</span>
          {hint && (
            <span className="inline-flex items-center gap-1 text-caption text-info-text">
              <Lightbulb className="size-3.5" aria-hidden /> Hint
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="ml-8 mt-3 rounded-2xl bg-gray-50 p-4">
          <p className="text-sm font-semibold text-ink">
            Answer:{' '}
            <span className="tabular text-success-text">
              {q.type === 'mcq' && q.options ? <RichText as="span" text={`${['A', 'B', 'C', 'D'][q.answer]}. ${q.options[q.answer]}`} /> : `${q.answer}${q.unit ? ` ${q.unit}` : ''}`}
            </span>
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-2">
            {q.solution.map((s, i) => (
              <li key={i}>
                <RichText as="span" text={s} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </li>
  )
}
