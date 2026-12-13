import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowUp, Bookmark, CheckCircle2, Clock, FileQuestion, Lightbulb, MinusCircle, ShieldCheck, XCircle } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type AnswerState, type Question } from '@/data/types'
import { isCorrect } from '@/data/services/loop'
import { findTopic } from '@/data/services/students'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { ChipGroup } from '@/components/ui/misc'
import { OptionTile, type OptionState } from '@/components/common/learning'
import { RichText } from '@/components/common/tex'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { ReportButton } from '../learn/parts'
import { findTest, formatSeconds, LETTERS, latestSubmitted, markingOf, paperOf, plainStem } from './test-data'
import { TestNotFound } from './parts'

/* ------------------------------------------------------------------ data */

type Verdict = 'correct' | 'wrong' | 'skipped'

interface Row {
  n: number
  q: Question
  ans: AnswerState | undefined
  verdict: Verdict
  topic: string
}

function reviewData(d: DB, id: string, studentId: string) {
  const t = findTest(d, id, studentId)
  if (!t) return null
  const a = latestSubmitted(d, t.id, studentId)
  if (!a) return { t, a: null, rows: [] as Row[], marking: markingOf(d, t, studentId) }
  const paper = paperOf(d, t)
  const rows: Row[] = paper.questions.map((q, i) => {
    const ans = a.answers[q.id]
    const v = ans?.value ?? null
    return { n: i + 1, q, ans, verdict: v == null ? 'skipped' : isCorrect(q, v) ? 'correct' : 'wrong', topic: findTopic(d, q.topicId)?.topic.name ?? '' }
  })
  return { t, a, rows, marking: markingOf(d, t, studentId) }
}

type Filter = 'all' | Verdict | 'marked'

const VERDICT: Record<Verdict, { label: string; tone: 'success' | 'danger' | 'neutral'; icon: ReactNode; cell: string }> = {
  correct: { label: 'Correct', tone: 'success', icon: <CheckCircle2 aria-hidden />, cell: 'bg-success text-white' },
  wrong: { label: 'Wrong', tone: 'danger', icon: <XCircle aria-hidden />, cell: 'bg-danger text-white' },
  skipped: { label: 'Skipped', tone: 'neutral', icon: <MinusCircle aria-hidden />, cell: 'border border-dashed border-gray-400 bg-card text-ink-2' },
}

/* ------------------------------------------------------------------ page */

/** ST-18 Answer review: each question with the student's answer, the correct answer, the checked solution and time spent. */
export default function TestReviewPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const h = useDb((d) => reviewData(d, id, user.id), [id, user.id])
  const [filter, setFilter] = useState<Filter>('all')
  usePageMeta({ title: 'Answer review', back: paths.testResult(id) })

  const counts = useMemo(() => {
    const c = { all: 0, correct: 0, wrong: 0, skipped: 0, marked: 0 }
    for (const r of h?.rows ?? []) {
      c.all++
      c[r.verdict]++
      if (r.ans?.marked) c.marked++
    }
    return c
  }, [h])

  if (!h) return <TestNotFound />
  if (!h.a) return <TestNotFound title="Nothing to review yet" body="You can review your answers after you submit this test." />

  const rows = h.rows.filter((r) => (filter === 'all' ? true : filter === 'marked' ? !!r.ans?.marked : r.verdict === filter))
  const options: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'wrong', label: 'Wrong', count: counts.wrong },
    { value: 'skipped', label: 'Skipped', count: counts.skipped },
    { value: 'correct', label: 'Correct', count: counts.correct },
    ...(counts.marked ? [{ value: 'marked' as Filter, label: 'Marked for review', count: counts.marked }] : []),
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="t-h1 text-ink">Answer review</h1>
            <p className="mt-1 text-ink-2">
              {h.t.title} · {h.a.result.score} / {h.a.result.maxScore}
            </p>
          </div>
          <Link to={paths.testResult(h.t.id)} className={buttonClasses('secondary', 'sm', 'self-start sm:self-auto')}>
            Back to result
          </Link>
        </div>

        {h.rows.length === 0 ? (
          <Card>
            <EmptyState icon={<FileQuestion />} title="Question detail is not available" body="This test was taken before question-by-question review was added. Your next tests will show every answer here." />
          </Card>
        ) : (
          <>
            <ChipGroup label="Show" options={options} value={filter} onChange={setFilter} />
            {rows.length === 0 ? (
              <Card>
                <EmptyState compact icon={<CheckCircle2 />} title={filter === 'wrong' ? 'No wrong answers' : filter === 'skipped' ? 'You answered every question' : 'Nothing here'} body="Pick another filter to see the rest." />
              </Card>
            ) : (
              <ol className="space-y-4">
                {rows.map((r) => (
                  <ReviewItem key={r.q.id} r={r} marking={h.marking} studentId={user.id} />
                ))}
              </ol>
            )}
          </>
        )}
      </div>

      {h.rows.length > 0 && (
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <Card>
            <h2 className="t-h3 text-ink">Jump to a question</h2>
            <ul className="mt-4 grid grid-cols-5 gap-2">
              {h.rows.map((r) => (
                <li key={r.q.id}>
                  <a
                    href={`#q-${r.n}`}
                    onClick={() => setFilter('all')}
                    aria-label={`Question ${r.n}: ${VERDICT[r.verdict].label}`}
                    className={cn('tabular flex size-10 items-center justify-center rounded-xl text-sm font-semibold transition-transform hover:scale-105', VERDICT[r.verdict].cell)}
                  >
                    {r.n}
                  </a>
                </li>
              ))}
            </ul>
            <ul className="mt-4 space-y-1.5 text-caption text-ink-2">
              {(['correct', 'wrong', 'skipped'] as Verdict[]).map((v) => (
                <li key={v} className="flex items-center gap-2">
                  <span className={cn('size-4 rounded', VERDICT[v].cell)} aria-hidden />
                  {VERDICT[v].label}
                  <span className="tabular ml-auto font-semibold text-ink">{counts[v]}</span>
                </li>
              ))}
            </ul>
            <a href="#main" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline">
              <ArrowUp className="size-4" aria-hidden /> Back to top
            </a>
          </Card>
        </aside>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ one question */

const VERIFIED: Record<Question['verification'], string | null> = {
  sympy: 'Answer checked by computer algebra',
  agreement: 'Checked by two independent methods',
  unverified: null,
  failed: null,
}

function ReviewItem({ r, marking, studentId }: { r: Row; marking: { correct: number; wrong: number; numericalWrong: number }; studentId: string }) {
  const { q, ans, verdict } = r
  const v = ans?.value ?? null
  const [open, setOpen] = useState(verdict !== 'correct')
  const marks = verdict === 'correct' ? `+${marking.correct}` : verdict === 'wrong' ? (q.type === 'mcq' ? marking.wrong : marking.numericalWrong) : 0
  const tempting = verdict === 'wrong' && q.type === 'mcq' && v != null ? q.distractors?.[v] : undefined

  const optionState = (i: number): OptionState => {
    if (i === q.answer && v === i) return 'correct'
    if (i === q.answer) return 'missed'
    if (v === i) return 'wrong'
    return 'disabled'
  }

  return (
    <li id={`q-${r.n}`} className="scroll-mt-24">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-1 font-display text-lg font-semibold text-ink">
            Question <span className="tabular">{r.n}</span>
          </h2>
          <Badge tone={VERDICT[verdict].tone} icon={VERDICT[verdict].icon}>
            {VERDICT[verdict].label}
          </Badge>
          <Badge tone="neutral">
            <span className="tabular">{typeof marks === 'number' && marks < 0 ? `−${Math.abs(marks)}` : marks}</span> marks
          </Badge>
          {ans?.marked && (
            <Badge tone="review" icon={<Bookmark aria-hidden />}>
              Marked
            </Badge>
          )}
          <span className="ml-auto inline-flex items-center gap-1 text-caption text-ink-3">
            <Clock className="size-3.5" aria-hidden />
            <span className="tabular">{formatSeconds(ans?.timeSec ?? 0)}</span>
          </span>
        </div>
        <p className="mt-1 text-caption text-ink-3">
          {SUBJECT_NAME[q.subject]}
          {r.topic ? ` · ${r.topic}` : ''} · <span className="capitalize">{q.difficulty}</span>
        </p>

        <RichText text={q.stem} className="mt-4 text-body-l leading-8 text-ink" />

        {q.type === 'mcq' && q.options ? (
          <div role="group" aria-label="Options" className="mt-4 space-y-2.5">
            {q.options.map((o, i) => (
              <OptionTile key={i} letter={LETTERS[i]} text={o} state={optionState(i)} />
            ))}
          </div>
        ) : (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className={cn('rounded-2xl border-2 p-4', verdict === 'correct' ? 'border-success bg-success-subtle/50' : verdict === 'wrong' ? 'border-danger bg-danger-subtle/50' : 'border-dashed border-line')}>
              <dt className="text-caption font-semibold text-ink-3">Your answer</dt>
              <dd className="tabular mt-1 font-display text-2xl font-semibold text-ink">
                {v == null ? 'Not answered' : `${v}${q.unit ? ` ${q.unit}` : ''}`}
              </dd>
            </div>
            <div className="rounded-2xl border-2 border-success bg-success-subtle/40 p-4">
              <dt className="text-caption font-semibold text-success-text">Correct answer</dt>
              <dd className="tabular mt-1 font-display text-2xl font-semibold text-ink">
                {q.answer}
                {q.unit ? ` ${q.unit}` : ''}
              </dd>
            </div>
          </dl>
        )}

        {tempting && (
          <div className="mt-4 flex gap-3 rounded-2xl bg-warning-subtle/60 p-4">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-ink">Why option {LETTERS[v!]} looks right</p>
              <RichText text={tempting} className="mt-1 text-sm text-ink-2" />
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-line pt-4">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm font-semibold text-primary-700 hover:underline">
            {open ? 'Hide solution' : 'Show solution'}
          </button>
          {open && (
            <div className="mt-3">
              <ol className="space-y-2">
                {q.solution.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-caption font-bold text-primary-700">{i + 1}</span>
                    <RichText text={s} className="min-w-0 flex-1 text-ink-2" />
                  </li>
                ))}
              </ol>
              {VERIFIED[q.verification] && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-caption font-semibold text-success-text">
                  <ShieldCheck className="size-4" aria-hidden /> {VERIFIED[q.verification]}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {verdict !== 'correct' ? (
            <Link to={paths.practice(q.topicId)} className="text-sm font-semibold text-primary-700 hover:underline">
              Practise {r.topic || 'this topic'}
            </Link>
          ) : (
            <span />
          )}
          <ReportButton target={{ studentId, kind: 'question', itemId: q.id, chapterId: q.chapterId, topicId: q.topicId, preview: plainStem(q.stem).slice(0, 140) }} />
        </div>
      </Card>
    </li>
  )
}
