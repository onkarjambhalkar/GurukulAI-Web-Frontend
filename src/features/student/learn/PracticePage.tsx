import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, CheckCircle2, Flag, Lightbulb, LogOut, Play, ShieldCheck, Sparkles, Target, XCircle } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { db, useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type Difficulty, type Question } from '@/data/types'
import { isCorrect } from '@/data/services/loop'
import { isLocked } from '@/data/services/students'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { EmptyState, ProgressBar, Skeleton } from '@/components/ui/feedback'
import { Modal } from '@/components/ui/overlay'
import { Breadcrumb } from '@/components/ui/misc'
import { OptionTile, Timer, type OptionState } from '@/components/common/learning'
import { MasteryBadge, MasteryBar } from '@/components/common/mastery'
import { Locked } from '@/components/common/status'
import { RichText } from '@/components/common/tex'
import { formatRelative, percent } from '@/lib/format'
import { cn, pluralize, sleep } from '@/lib/utils'
import { paths } from '../paths'
import { answerPractice, buildPracticeSet, chapterOfTopic, chapterQuestions, discardPractice, endPractice, lastPractice, learnPaths, masteryOf, startPractice, topicIdFor, type PracticeDifficulty } from './data'
import { LearnNotFound, ReportButton, SubjectIcon } from './parts'

const LETTERS = ['A', 'B', 'C', 'D']

/* ------------------------------------------------------------------ setup data */

function setupData(d: DB, studentId: string, topicId: string) {
  const found = chapterOfTopic(d, studentId, topicId)
  if (!found) return null
  const { topic, chapter } = found
  const all = chapterQuestions(d, studentId, chapter)
  const inTopic = all.filter((q) => topicIdFor(q, chapter) === topic.id)
  const byDiff: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 }
  for (const q of inTopic) byDiff[q.difficulty]++
  return {
    topic,
    chapter,
    total: all.length,
    inTopic: inTopic.length,
    byDiff,
    mastery: masteryOf(d, studentId, topic.id),
    last: lastPractice(d, studentId, topic.id),
    locked: isLocked(d, studentId),
  }
}

/* ------------------------------------------------------------------ page */

/** ST-12 Practice: choose difficulty and count, then one question at a time with instant feedback. */
export default function PracticePage() {
  const { topic: topicId = '' } = useParams()
  const [params] = useSearchParams()
  const sessionId = params.get('session')
  const user = useUser()
  const h = useDb((d) => setupData(d, user.id, topicId), [user.id, topicId])
  usePageMeta({ title: h ? `Practise ${h.topic.name}` : 'Practice', back: h ? paths.chapter(h.chapter) : paths.learn, hideDesktopTitle: !!h })

  if (!h) return <LearnNotFound title="We could not find this topic" body="The link may be old, or the topic is not part of your syllabus." />
  if (sessionId) return <Session key={sessionId} sessionId={sessionId} topicId={topicId} studentId={user.id} />
  return <Setup h={h} studentId={user.id} />
}

/* ------------------------------------------------------------------ setup */

type S = NonNullable<ReturnType<typeof setupData>>

const COUNTS = [5, 10, 15]

function Setup({ h, studentId }: { h: S; studentId: string }) {
  const navigate = useNavigate()
  const [difficulty, setDifficulty] = useState<PracticeDifficulty>('mixed')
  const available = h.total
  const [count, setCount] = useState(() => (available >= 10 ? 10 : 5))
  const [busy, setBusy] = useState(false)

  async function start() {
    setBusy(true)
    await sleep(450)
    const set = buildPracticeSet(db.get(), studentId, h.chapter, h.topic.id, difficulty, Math.min(count, available))
    const id = startPractice(studentId, h.chapter, h.topic.id, difficulty, set.questions.map((q) => q.id))
    navigate(`${paths.practice(h.topic.id)}?session=${id}`, { replace: false })
  }

  const diffOptions: { value: PracticeDifficulty; label: string; note: string }[] = [
    { value: 'mixed', label: 'Mixed', note: 'Easy to hard. Best for most days' },
    { value: 'easy', label: 'Easy', note: `${h.byDiff.easy} in this topic` },
    { value: 'medium', label: 'Medium', note: `${h.byDiff.medium} in this topic` },
    { value: 'hard', label: 'Hard', note: `${h.byDiff.hard} in this topic` },
  ]

  const body = (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <Card className="p-5 sm:p-7">
        {available === 0 ? (
          <EmptyState
            icon={<Sparkles />}
            title="Practice questions are on the way"
            body={`Our content team is checking questions for ${h.chapter.name}. Until then, read the notes or watch the lecture.`}
            action={
              <Link to={paths.notes(h.chapter)} className={buttonClasses('primary', 'md')}>
                Read the notes
              </Link>
            }
          />
        ) : (
          <>
            <fieldset>
              <legend className="t-h3 text-ink">How hard?</legend>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {diffOptions.map((o) => (
                  <label
                    key={o.value}
                    className={cn(
                      'flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/15',
                      difficulty === o.value ? 'border-primary-600 bg-primary-50/60' : 'border-line hover:border-primary-200',
                    )}
                  >
                    <input type="radio" name="difficulty" value={o.value} checked={difficulty === o.value} onChange={() => setDifficulty(o.value)} className="size-4 accent-primary-600" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{o.label}</span>
                      <span className="block text-caption text-ink-3">{o.note}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="t-h3 text-ink">How many questions?</legend>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {COUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={count === n}
                    disabled={n > available && n !== COUNTS[0]}
                    onClick={() => setCount(n)}
                    className={cn(
                      'tabular h-12 min-w-20 rounded-2xl border-2 px-4 font-display text-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                      count === n ? 'border-primary-600 bg-primary-600 text-white' : 'border-line text-ink hover:border-primary-200',
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-caption text-ink-3">
                About {Math.round(Math.min(count, available) * 1.5)} minutes · {pluralize(available, 'question')} ready for this chapter
                {h.inTopic < Math.min(count, available) ? `, ${h.inTopic} from this topic and the rest from the same chapter` : ''}
              </p>
            </fieldset>

            <div className="mt-7 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-2">You see the answer and the full solution after each question.</p>
              <Button size="lg" onClick={start} loading={busy} rightIcon={<Play />}>
                Start practice
              </Button>
            </div>
          </>
        )}
      </Card>

      <aside className="space-y-4">
        <Card>
          <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Your mastery</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <MasteryBadge value={h.mastery} showPercent />
          </div>
          <MasteryBar value={h.mastery} className="mt-3" hidePercent />
          <p className="mt-3 text-sm text-ink-2">
            {h.mastery == null
              ? 'Not started yet. Your first answers set your level.'
              : h.mastery >= 0.75
                ? 'You are at the target. A few hard questions keep it there.'
                : `Every correct answer moves you towards the 75% target.`}
          </p>
        </Card>
        {h.last && (
          <Card>
            <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Last practice</p>
            <p className="tabular mt-2 font-display text-2xl font-semibold text-ink">
              {h.last.answers.filter((a) => a.correct).length}/{h.last.answers.length}
              <span className="ml-2 text-sm font-medium text-ink-3">correct</span>
            </p>
            <p className="text-caption text-ink-3">{formatRelative(h.last.startedAt)}</p>
            <Link to={learnPaths.practiceSummary(h.topic.id, h.last.id)} className="mt-2 inline-flex text-sm font-semibold text-primary-700 hover:underline">
              See summary
            </Link>
          </Card>
        )}
      </aside>
    </div>
  )

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'Learn', to: paths.learn },
          { label: SUBJECT_NAME[h.chapter.subject], to: paths.subject(h.chapter.subject) },
          { label: h.chapter.name, to: paths.chapter(h.chapter) },
          { label: 'Practice' },
        ]}
      />
      <header className="flex items-start gap-4">
        <SubjectIcon subject={h.chapter.subject} size="lg" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary-700">Practice</p>
          <h1 className="t-h1 text-ink">{h.topic.name}</h1>
          <p className="mt-1 text-ink-2">
            {h.chapter.name} · Class {h.chapter.classLevel}
          </p>
        </div>
      </header>
      {h.locked ? (
        <Locked locked title="Renew to practise" body="Your plan has ended. Your mastery and past practice are saved.">
          {body}
        </Locked>
      ) : (
        body
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ session */

function sessionData(d: DB, sessionId: string, studentId: string) {
  const s = d.practice.find((x) => x.id === sessionId && x.studentId === studentId)
  if (!s) return null
  const byId = new Map(d.questions.map((q) => [q.id, q]))
  const questions = s.questionIds.map((id) => byId.get(id)).filter((q): q is Question => !!q)
  const found = chapterOfTopic(d, studentId, s.topicId)
  return { s, questions, topicName: found?.topic.name ?? '', chapter: found?.chapter ?? null }
}

type Checked = { value: number; correct: boolean }

function Session({ sessionId, topicId, studentId }: { sessionId: string; topicId: string; studentId: string }) {
  const navigate = useNavigate()
  const h = useDb((d) => sessionData(d, sessionId, studentId), [sessionId, studentId])
  const [idx, setIdx] = useState(() => h?.s.answers.length ?? 0)
  const [choice, setChoice] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [numError, setNumError] = useState('')
  const [checked, setChecked] = useState<Checked | null>(null)
  const [hint, setHint] = useState(false)
  const [loadingNext, setLoadingNext] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const qStart = useRef(Date.now())
  const startedAt = useMemo(() => (h ? new Date(h.s.startedAt).getTime() : Date.now()), [h])

  useEffect(() => {
    const tick = () => setElapsed(Math.max(0, Math.round((Date.now() - startedAt) / 1000)))
    tick()
    const i = window.setInterval(tick, 1000)
    return () => window.clearInterval(i)
  }, [startedAt])

  const q = h?.questions[idx]
  const done = h ? idx >= h.questions.length : false
  const finish = useCallback(() => {
    endPractice(sessionId)
    navigate(learnPaths.practiceSummary(topicId, sessionId), { replace: true })
  }, [navigate, sessionId, topicId])

  useEffect(() => {
    if (h && h.s.endedAt) navigate(learnPaths.practiceSummary(topicId, sessionId), { replace: true })
  }, [h, navigate, sessionId, topicId])

  const check = useCallback(() => {
    if (!q || checked) return
    let value: number
    if (q.type === 'mcq') {
      if (choice == null) return
      value = choice
    } else {
      const n = Number(draft.trim().replace('−', '-'))
      if (!draft.trim() || Number.isNaN(n)) {
        setNumError('Enter a number, like 2.5 or -4.')
        return
      }
      value = n
    }
    const timeSec = Math.max(1, Math.round((Date.now() - qStart.current) / 1000))
    answerPractice(sessionId, { questionId: q.id, value, timeSec, hintUsed: hint })
    setChecked({ value, correct: isCorrect(q, value) })
  }, [q, checked, choice, draft, hint, sessionId])

  const next = useCallback(async () => {
    if (!h) return
    if (idx + 1 >= h.questions.length) {
      finish()
      return
    }
    setLoadingNext(true)
    await sleep(380)
    setIdx((i) => i + 1)
    setChoice(null)
    setDraft('')
    setNumError('')
    setChecked(null)
    setHint(false)
    setLoadingNext(false)
    qStart.current = Date.now()
    document.getElementById('main')?.scrollTo?.({ top: 0 })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [h, idx, finish])

  // Keyboard: 1-4 pick an option, Enter checks or goes next.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!q || confirmEnd) return
      const tag = (e.target as HTMLElement)?.tagName
      if (q.type === 'mcq' && !checked && /^[1-4]$/.test(e.key) && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        setChoice(Number(e.key) - 1)
      } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'TEXTAREA') {
        e.preventDefault()
        if (checked) next()
        else check()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [q, checked, check, next, confirmEnd])

  if (!h) return <Navigate to={paths.practice(topicId)} replace />
  if (done && !checked) return <Navigate to={learnPaths.practiceSummary(topicId, sessionId)} replace />

  const answered = h.s.answers.length
  const right = h.s.answers.filter((a) => a.correct).length
  const total = h.questions.length

  function end() {
    if (h!.s.answers.length === 0) {
      discardPractice(sessionId)
      navigate(paths.practice(topicId), { replace: true })
    } else finish()
  }

  const optionState = (i: number): OptionState => {
    if (!checked) return choice === i ? 'selected' : 'default'
    if (i === q!.answer && checked.value === i) return 'correct'
    if (i === q!.answer) return 'missed'
    if (checked.value === i) return 'wrong'
    return 'disabled'
  }
  const tempting = checked && !checked.correct && q?.type === 'mcq' ? q.distractors?.[checked.value] : undefined
  const canCheck = q?.type === 'mcq' ? choice != null : draft.trim().length > 0

  return (
    <div className="mx-auto max-w-3xl">
      {/* top bar */}
      <div className="sticky top-16 z-20 -mx-4 border-b border-line bg-page/90 px-4 py-3 backdrop-blur lg:top-20 lg:mx-0 lg:rounded-2xl lg:border lg:bg-card/95 lg:px-5">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-caption font-semibold text-ink-3">Practice · {h.topicName}</p>
            <p className="tabular font-display text-lg font-semibold text-ink">
              Question {Math.min(idx + 1, total)} <span className="text-ink-3">of {total}</span>
            </p>
          </div>
          <div className="hidden text-right sm:block">
            <p className="text-caption text-ink-3">Accuracy</p>
            <p className="tabular font-semibold text-ink">{answered ? `${percent(right / answered)} · ${right}/${answered}` : '—'}</p>
          </div>
          <Timer seconds={elapsed} countUp />
          <Button variant="secondary" size="sm" leftIcon={<LogOut />} onClick={() => setConfirmEnd(true)}>
            End
          </Button>
        </div>
        <ProgressBar value={answered} max={total} className="mt-2.5" label={`${answered} of ${total} answered`} />
      </div>

      {loadingNext || !q ? (
        <div className="mt-6 space-y-4" aria-busy aria-label="Loading the next question">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-28 w-full rounded-3xl" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <article key={q.id} className="mt-6 motion-safe:animate-fade-in" aria-labelledby="pq-title">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="pq-title" className="sr-only">
              Question {idx + 1}
            </h2>
            <Badge tone="neutral">{q.type === 'mcq' ? 'MCQ' : 'Numerical'}</Badge>
            <Badge tone={q.difficulty === 'hard' ? 'danger' : q.difficulty === 'medium' ? 'warning' : 'success'}>
              <span className="capitalize">{q.difficulty}</span>
            </Badge>
          </div>
          <div className="mt-3 rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
            <RichText text={q.stem} className="text-body-l leading-8 text-ink" />
          </div>

          {q.type === 'mcq' && q.options ? (
            <div role="group" aria-label="Options" className="mt-4 space-y-3">
              {q.options.map((o, i) => (
                <OptionTile key={i} letter={LETTERS[i]} text={o} state={optionState(i)} onClick={() => setChoice(choice === i ? null : i)} shortcut={String(i + 1)} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-3xl border border-line bg-card p-5 shadow-card">
              <label htmlFor="pq-num" className="text-sm font-semibold text-ink">
                Your answer
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id="pq-num"
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft}
                  readOnly={!!checked}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    setNumError('')
                  }}
                  placeholder="0"
                  aria-invalid={!!numError}
                  aria-describedby={numError ? 'pq-num-err' : undefined}
                  className={cn(
                    'tabular h-14 w-full max-w-xs rounded-input border-2 bg-card px-4 font-display text-2xl font-semibold text-ink outline-none transition-[border-color,box-shadow] placeholder:text-gray-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/12',
                    numError ? 'border-danger' : checked ? (checked.correct ? 'border-success' : 'border-danger') : 'border-line-strong',
                  )}
                />
                {q.unit && <span className="font-display text-lg font-semibold text-ink-2">{q.unit}</span>}
              </div>
              {numError && (
                <p id="pq-num-err" role="alert" className="mt-2 text-sm text-danger-text">
                  {numError}
                </p>
              )}
              {checked && !checked.correct && (
                <p className="mt-3 text-sm text-ink-2">
                  Correct answer:{' '}
                  <strong className="tabular text-success-text">
                    {q.answer}
                    {q.unit ? ` ${q.unit}` : ''}
                  </strong>
                </p>
              )}
            </div>
          )}

          {hint && q.hint && !checked && (
            <div className="mt-4 flex gap-3 rounded-2xl bg-info-subtle/70 p-4" role="note">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-info-text" aria-hidden />
              <RichText text={q.hint} className="text-sm text-ink-2" />
            </div>
          )}

          {checked && (
            <section aria-live="polite" className={cn('mt-5 rounded-3xl border-2 p-5 sm:p-6', checked.correct ? 'border-success/50 bg-success-subtle/40' : 'border-danger/40 bg-danger-subtle/40')}>
              <p className={cn('flex items-center gap-2 font-display text-xl font-semibold', checked.correct ? 'text-success-text' : 'text-danger-text')}>
                {checked.correct ? <CheckCircle2 className="size-6" aria-hidden /> : <XCircle className="size-6" aria-hidden />}
                {checked.correct ? (hint ? 'Correct, with a hint' : 'Correct!') : 'Not quite'}
              </p>
              {tempting && (
                <div className="mt-3 flex gap-3 rounded-2xl bg-card/80 p-4">
                  <Lightbulb className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden />
                  <div>
                    <p className="text-sm font-semibold text-ink">Why option {LETTERS[checked.value]} looks right</p>
                    <RichText text={tempting} className="mt-1 text-sm text-ink-2" />
                  </div>
                </div>
              )}
              <h3 className="mt-4 text-sm font-semibold text-ink">Solution</h3>
              <ol className="mt-2 space-y-2">
                {q.solution.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-card text-caption font-bold text-primary-700 ring-1 ring-line">{i + 1}</span>
                    <RichText text={s} className="min-w-0 flex-1 text-ink-2" />
                  </li>
                ))}
              </ol>
              {(q.verification === 'sympy' || q.verification === 'agreement') && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-caption font-semibold text-success-text">
                  <ShieldCheck className="size-4" aria-hidden /> {q.verification === 'sympy' ? 'Answer checked by computer algebra' : 'Checked by two independent methods'}
                </p>
              )}
            </section>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {!checked ? (
              <>
                <Button size="lg" onClick={check} disabled={!canCheck}>
                  Check answer
                </Button>
                {q.hint && !hint && (
                  <Button variant="ghost" size="lg" leftIcon={<Lightbulb />} onClick={() => setHint(true)}>
                    Show a hint
                  </Button>
                )}
              </>
            ) : (
              <Button size="lg" onClick={next} rightIcon={<ArrowRight />}>
                {idx + 1 >= total ? 'See summary' : 'Next question'}
              </Button>
            )}
            <div className="ml-auto">
              <ReportButton
                target={{ studentId, kind: 'question', itemId: q.id, chapterId: q.chapterId, topicId: q.topicId, preview: q.stem.replace(/\$/g, '').slice(0, 140) }}
              />
            </div>
          </div>
          {!checked && <p className="mt-3 hidden text-caption text-ink-3 lg:block">Tip: press 1 to 4 to choose, Enter to check.</p>}
        </article>
      )}

      <Modal
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End this practice?"
        description={answered ? `You answered ${answered} of ${total}. Those answers are saved and already count towards your mastery.` : 'You have not answered any question yet, so nothing will be saved.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmEnd(false)}>
              Keep going
            </Button>
            <Button onClick={end} leftIcon={<Flag />}>
              End practice
            </Button>
          </>
        }
      >
        <p className="flex items-center gap-2 text-sm text-ink-2">
          <Target className="size-4 shrink-0 text-primary-600" aria-hidden />
          Short, regular practice works better than long sessions.
        </p>
      </Modal>
    </div>
  )
}
