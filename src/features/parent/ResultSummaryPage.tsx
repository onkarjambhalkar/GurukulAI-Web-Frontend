import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowDownRight, ArrowUpRight, Clock, Flag, ListChecks, Lock, Minus, Target, Trophy } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME } from '@/data/types'
import { findTopic } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { buttonClasses } from '@/components/ui/button'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatDate, formatMinutes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { childrenOf, topicChange } from './data'
import { useUser } from '@/data/session'
import { Change } from './parts'

function summaryData(d: DB, parentId: string, attemptId: string) {
  const a = d.attempts.find((x) => x.id === attemptId && x.status === 'submitted')
  if (!a?.result) return null
  const kids = childrenOf(d, parentId)
  const child = kids.find((k) => k.id === a.studentId)
  if (!child) return null
  const test = d.tests.find((t) => t.id === a.testId)
  const res = a.result
  const topics = res.byTopic
    .map((t) => {
      const ft = findTopic(d, t.topicId)
      return { ...t, name: ft?.topic.name ?? 'Topic', chapter: ft?.chapter.name ?? '', change: topicChange(t.masteryBefore, t.masteryAfter) }
    })
    .filter((t) => t.name)
  return {
    a,
    res,
    child,
    title: test?.title ?? 'Weekly test',
    subject: test?.subject,
    date: a.submittedAt ?? a.startedAt,
    change: res.previousScore != null ? res.score - res.previousScore : null,
    improved: topics.filter((t) => t.change.dir === 'up'),
    dropped: topics.filter((t) => t.change.dir === 'down'),
    same: topics.filter((t) => t.change.dir === 'same'),
  }
}

/** PA-04 Test summary for parents: score, subject split and topics that improved or dropped. No question-level detail. */
export default function ResultSummaryPage() {
  const { id = '' } = useParams()
  const parent = useUser()
  const s = useDb((d) => summaryData(d, parent.id, id), [parent.id, id])
  usePageMeta({ title: s ? s.title : 'Test summary', back: '/parent/results', hideDesktopTitle: true })

  if (!s) {
    return (
      <Card>
        <EmptyState
          icon={<ListChecks />}
          title="This result is not available"
          body="It may belong to a test that is still in progress, or the link is incorrect."
          action={
            <Link to="/parent/results" className={buttonClasses('secondary', 'md')}>
              Back to results
            </Link>
          }
        />
      </Card>
    )
  }

  const { res, child } = s
  const answered = res.correct + res.wrong
  const total = answered + res.skipped
  const m = res.milestone
  const sentence = [
    `${child.first} scored ${res.score} out of ${res.maxScore}`,
    s.change == null ? '' : s.change > 0 ? `, ${s.change} more than the last test` : s.change < 0 ? `, ${-s.change} less than the last test` : ', the same as the last test',
    m ? (m.met ? `, and reached the ${m.to}-mark milestone.` : `. The target was ${m.to}: ${m.to - res.score} marks to go.`) : '.',
  ].join('')

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section aria-labelledby="sum-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
        <p className="relative text-sm font-semibold text-white/75">
          {child.name} · {formatDate(s.date, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
        <h1 id="sum-title" className="relative mt-1 font-display text-2xl font-semibold sm:text-3xl">
          {s.title}
        </h1>
        <div className="relative mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
          <p className="flex items-baseline gap-2">
            <span className="tabular font-display text-[64px] font-semibold leading-none">{res.score}</span>
            <span className="tabular text-xl font-semibold text-white/70">/ {res.maxScore}</span>
          </p>
          <div className="pb-2">
            <Change value={s.change} onDark className="text-sm" />
            {res.previousScore != null && <p className="tabular text-caption text-white/70">Last test: {res.previousScore}</p>}
          </div>
        </div>
        <p className="relative mt-4 max-w-2xl text-lg text-white/90">{sentence}</p>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Fact icon={<ListChecks />} label="Questions answered" value={`${answered} of ${total}`} />
        <Fact icon={<Target />} label="Answers right" value={answered ? `${Math.round((res.correct / answered) * 100)}%` : '—'} note="of those answered" />
        <Fact icon={<Clock />} label="Time taken" value={formatMinutes(res.timeSec / 60)} className="col-span-2 sm:col-span-1" />
      </div>

      {m && (
        <Card className={cn(m.met ? 'border-success/30 bg-success-subtle/40' : '')}>
          <div className="flex items-start gap-4">
            <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl', m.met ? 'bg-success text-white' : 'bg-warning-subtle text-warning-text')}>
              {m.met ? <Trophy className="size-6" aria-hidden /> : <Flag className="size-6" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold text-ink">{m.met ? `Milestone reached: ${m.to} marks` : `Milestone ${m.from} → ${m.to}: not yet`}</p>
              <p className="mt-0.5 text-sm text-ink-2">
                {m.met
                  ? `${child.first} moves on to the next step. A mentor checks the new plan before it starts.`
                  : `The plan stays focused on the same topics for another week. Most students reach it within two tries.`}
              </p>
              <ProgressBar value={Math.max(0, Math.min(m.to - m.from, res.score - m.from))} max={m.to - m.from} tone={m.met ? 'success' : 'primary'} className="mt-3" label={`${res.score} of ${m.to}`} />
            </div>
          </div>
        </Card>
      )}

      {res.bySubject.length > 1 && (
        <Card>
          <CardHeader title="By subject" />
          <ul className="mt-4 space-y-4">
            {res.bySubject.map((b) => (
              <li key={b.subject}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    <span className="size-2.5 rounded-full" style={{ background: SUBJECT_COLOR[b.subject] }} aria-hidden />
                    {SUBJECT_NAME[b.subject]}
                  </span>
                  <span className="tabular text-ink-2">
                    <span className="font-semibold text-ink">{b.score}</span> / {b.max}
                  </span>
                </div>
                <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                  <span className="block h-full rounded-full" style={{ width: `${Math.max(0, (b.score / b.max) * 100)}%`, background: SUBJECT_COLOR[b.subject] }} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <TopicCard title="Topics that improved" tone="up" items={s.improved} empty={s.improved.length + s.dropped.length + s.same.length ? 'No topic moved up in this test.' : 'Topic details are not available for this test.'} />
        <TopicCard title="Topics that dropped" tone="down" items={s.dropped} empty={s.improved.length + s.dropped.length + s.same.length ? 'Nothing dropped. Good sign.' : 'Topic details are not available for this test.'} />
      </div>

      <p className="flex items-start gap-3 rounded-card border border-line bg-card p-4 text-sm text-ink-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
        You see scores and topics, not individual answers. This keeps practice private and stress-free. {child.first} can show you the full review from the student app.
      </p>
    </div>
  )
}

function Fact({ icon, label, value, note, className }: { icon: ReactNode; label: string; value: string; note?: string; className?: string }) {
  return (
    <div className={cn('rounded-card border border-line bg-card p-4 shadow-card', className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600 [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <p className="mt-3 text-sm text-ink-3">{label}</p>
      <p className="tabular font-display text-2xl font-semibold text-ink">{value}</p>
      {note && <p className="text-caption text-ink-3">{note}</p>}
    </div>
  )
}

type TopicRow = { topicId: string; name: string; chapter: string; change: { text: string; dir: 'up' | 'down' | 'same' } }

function TopicCard({ title, tone, items, empty }: { title: string; tone: 'up' | 'down'; items: TopicRow[]; empty: string }) {
  const Icon = tone === 'up' ? ArrowUpRight : ArrowDownRight
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
        <span className={cn('flex size-7 items-center justify-center rounded-lg', tone === 'up' ? 'bg-success-subtle text-success-text' : 'bg-danger-subtle text-danger-text')}>
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
      </h2>
      {items.length ? (
        <ul className="mt-3 divide-y divide-line">
          {items.map((t) => (
            <li key={t.topicId} className="flex items-start justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block font-semibold leading-snug text-ink">{t.name}</span>
                <span className="block text-caption text-ink-3">{t.chapter}</span>
              </span>
              <span className={cn('shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-caption font-semibold', tone === 'up' ? 'bg-success-subtle text-success-text' : 'bg-danger-subtle text-danger-text')}>{t.change.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-3">
          <Minus className="size-4" aria-hidden /> {empty}
        </p>
      )}
    </Card>
  )
}
