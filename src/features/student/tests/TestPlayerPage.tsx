import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useBlocker, useNavigate, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, Bookmark, Delete, Eraser, LayoutGrid, LogOut, Send, WifiOff, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { db, useDb, type DB } from '@/data/db'
import { EXAM_META, type AnswerState, type Attempt, type Question } from '@/data/types'
import { saveAnswer, submitAttempt } from '@/data/services/loop'
import { isLocked, studentOf } from '@/data/services/students'
import { Badge } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Spinner } from '@/components/ui/feedback'
import { Modal } from '@/components/ui/overlay'
import { Avatar, Logo } from '@/components/ui/misc'
import { Locked } from '@/components/common/status'
import { OptionTile, PaletteCell, PaletteLegend, PALETTE_META, Timer, type PaletteState } from '@/components/common/learning'
import { RichText } from '@/components/common/tex'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatClock } from '@/lib/format'
import { cn, initialsOf, pluralize, sleep } from '@/lib/utils'
import { paths } from '../paths'
import { findTest, inProgressAttempt, LETTERS, latestSubmitted, markingOf, paletteCounts, paletteState, paperOf, secondsLeft, sectionIndexOf, type Paper } from './test-data'
import { TestNotFound } from './parts'

/* ------------------------------------------------------------------ data */

function playerData(d: DB, id: string, studentId: string) {
  const t = findTest(d, id, studentId)
  if (!t) return null
  const s = studentOf(d, studentId)
  return {
    t,
    attempt: inProgressAttempt(d, t.id, studentId),
    submitted: !!latestSubmitted(d, t.id, studentId),
    paper: paperOf(d, t),
    marking: markingOf(d, t, studentId),
    classLine: `Class ${s.classLevel} · ${EXAM_META[s.exam].name}`,
    locked: isLocked(d, studentId),
  }
}

type PH = NonNullable<ReturnType<typeof playerData>> & { attempt: Attempt }

/* ------------------------------------------------------------------ page */

/**
 * ST-16 Test player: full-screen, like the computer-based exam.
 * Every action autosaves through saveAnswer; the countdown comes from the attempt's start time,
 * so a refresh or a return later continues the same timer.
 */
export default function TestPlayerPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const h = useDb((d) => playerData(d, id, user.id), [id, user.id])
  usePageMeta({ title: h ? h.t.title : 'Test' })

  if (!h) return <TestNotFound fullScreen />
  if (!h.attempt) {
    if (h.submitted) return <Navigate to={paths.testResult(h.t.id)} replace />
    if (h.locked) {
      return (
        <main id="main" className="flex min-h-dvh items-center justify-center bg-page p-4">
          <div className="w-full max-w-md">
            <Locked locked title="Renew to take tests" body="Your plan has ended. Your scores and past results are saved.">
              <div className="h-72 rounded-3xl border border-line bg-card" />
            </Locked>
          </div>
        </main>
      )
    }
    return <Navigate to={paths.testStart(h.t.id)} replace />
  }
  if (!h.paper.questions.length) {
    return <TestNotFound fullScreen title="This paper has no questions yet" body="We are adding checked questions for these topics. Your timer has not been used up by this; please try again later." />
  }
  return <Player key={h.attempt.id} h={h as PH} />
}

/* ------------------------------------------------------------------ player */

const ORDER: PaletteState[] = ['answered', 'not_answered', 'not_visited', 'marked', 'answered_marked']

function sanitize(s: string) {
  let out = ''
  for (const ch of s) {
    if (/\d/.test(ch)) out += ch
    else if (ch === '.' && !out.includes('.')) out += out === '' || out === '-' ? `${out}0.` : '.'
    else if ((ch === '-' || ch === '−') && out === '') out = '-'
  }
  return out.slice(0, 12)
}

const toDraft = (v: number | null | undefined) => (v == null ? '' : String(v))

function Player({ h }: { h: PH }) {
  const user = useUser()
  const navigate = useNavigate()
  const { t, attempt, paper, marking } = h
  const qs = paper.questions
  const storeKey = `gk.test.${attempt.id}.q`

  const [idx, setIdx] = useState(() => {
    const saved = Number(sessionStorage.getItem(storeKey))
    return Number.isInteger(saved) && saved >= 0 && saved < qs.length ? saved : 0
  })
  const q = qs[idx]
  const ans: AnswerState | undefined = attempt.answers[q.id]
  const counts = paletteCounts(paper, attempt.answers)
  const answered = counts.answered + counts.answered_marked
  const secIdx = sectionIndexOf(paper, idx)

  /* ---------------------------------------------------------------- timer */
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(i)
  }, [])
  const left = secondsLeft(t, attempt, now)

  /* ---------------------------------------------------------------- time spent per question */
  const enteredAt = useRef(Date.now())
  const curQ = useRef(q.id)
  const flush = useCallback(() => {
    const qid = curQ.current
    const secs = Math.floor((Date.now() - enteredAt.current) / 1000)
    if (secs <= 0) return
    enteredAt.current += secs * 1000
    const prev = db.get().attempts.find((a) => a.id === attempt.id)?.answers[qid]?.timeSec ?? 0
    saveAnswer(attempt.id, qid, { timeSec: prev + secs })
  }, [attempt.id])

  useEffect(() => {
    curQ.current = q.id
    enteredAt.current = Date.now()
    sessionStorage.setItem(storeKey, String(idx))
    if (!db.get().attempts.find((a) => a.id === attempt.id)?.answers[q.id]?.visited) saveAnswer(attempt.id, q.id, { visited: true })
  }, [q.id, idx, attempt.id, storeKey])

  useEffect(() => {
    const i = window.setInterval(flush, 15000)
    const onHide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      window.clearInterval(i)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  /* ---------------------------------------------------------------- navigation */
  const goTo = useCallback(
    (n: number) => {
      const next = Math.max(0, Math.min(qs.length - 1, n))
      if (next === idx) return
      flush()
      setIdx(next)
    },
    [flush, idx, qs.length],
  )

  const [confirm, setConfirm] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [submitting, setSubmitting] = useState<null | 'manual' | 'auto'>(null)
  const submittingRef = useRef(false)

  const answer = (value: number | null) => saveAnswer(attempt.id, q.id, { value, visited: true })
  const next = () => (idx < qs.length - 1 ? goTo(idx + 1) : setConfirm(true))
  const saveNext = () => {
    if (ans?.marked) saveAnswer(attempt.id, q.id, { marked: false })
    next()
  }
  const markNext = () => {
    saveAnswer(attempt.id, q.id, { marked: true, visited: true })
    next()
  }
  const prev = () => goTo(idx - 1)

  /* ---------------------------------------------------------------- numerical draft */
  const [draft, setDraft] = useState(() => toDraft(ans?.value))
  useEffect(() => {
    setDraft(toDraft(db.get().attempts.find((a) => a.id === attempt.id)?.answers[q.id]?.value))
  }, [q.id, attempt.id])
  const onDraft = (raw: string) => {
    const s = sanitize(raw)
    setDraft(s)
    if (s === '') answer(null)
    else if (s !== '-' && Number.isFinite(Number(s))) answer(Number(s))
  }
  const clear = () => {
    saveAnswer(attempt.id, q.id, { value: null })
    setDraft('')
  }

  /* ---------------------------------------------------------------- leaving */
  const allowLeave = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowLeave.current && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (allowLeave.current) return
      flush()
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [flush])

  /* ---------------------------------------------------------------- submit */
  const doSubmit = useCallback(
    async (mode: 'manual' | 'auto') => {
      if (submittingRef.current) return
      submittingRef.current = true
      setSubmitting(mode)
      flush()
      allowLeave.current = true
      await sleep(mode === 'auto' ? 1500 : 800)
      submitAttempt(attempt.id)
      sessionStorage.removeItem(storeKey)
      toast.success(mode === 'auto' ? 'Time is up. Your test was submitted.' : 'Test submitted', { description: 'Your score is ready.' })
      navigate(paths.testResult(t.id), { replace: true, state: { submitted: true } })
    },
    [attempt.id, flush, navigate, storeKey, t.id],
  )

  const timeUp = left === 0
  useEffect(() => {
    if (timeUp) {
      setConfirm(false)
      setSheet(false)
      if (blocker.state === 'blocked') blocker.reset()
      void doSubmit('auto')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp])

  /* ---------------------------------------------------------------- time announcements */
  const [announce, setAnnounce] = useState('')
  const prevLeft = useRef(left)
  useEffect(() => {
    const before = prevLeft.current
    prevLeft.current = left
    for (const m of [10, 5, 1]) {
      if (before > m * 60 && left <= m * 60 && left > 0) {
        setAnnounce(`${m} ${m === 1 ? 'minute' : 'minutes'} left`)
        if (m === 5) toast.warning('5 minutes left', { description: 'The test submits itself at 00:00.' })
        if (m === 1) toast.warning('1 minute left')
      }
    }
  }, [left])

  /* ---------------------------------------------------------------- online / offline */
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => {
      setOnline(true)
      toast.success('You are back online', { description: 'Your answers are synced.' })
    }
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  /* ---------------------------------------------------------------- keyboard */
  const dialogOpen = confirm || sheet || blocker.state === 'blocked' || !!submitting
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) {
        if (e.key === 'Enter') {
          e.preventDefault()
          saveNext()
        }
        return
      }
      const k = e.key.toLowerCase()
      if (q.type === 'mcq' && q.options) {
        const i = '1234'.includes(k) && k.length === 1 ? Number(k) - 1 : 'abcd'.includes(k) && k.length === 1 ? 'abcd'.indexOf(k) : -1
        if (i >= 0 && i < q.options.length) {
          e.preventDefault()
          answer(i)
          return
        }
      } else if (/^[0-9.]$/.test(e.key) || e.key === '-') {
        e.preventDefault()
        onDraft(draft + e.key)
        return
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        onDraft(draft.slice(0, -1))
        return
      }
      if (k === 'n') saveNext()
      else if (k === 'p' || e.key === 'ArrowLeft') prev()
      else if (e.key === 'ArrowRight') goTo(idx + 1)
      else if (k === 'm') markNext()
      else if (k === 'c') clear()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const isLast = idx === qs.length - 1

  return (
    <div className={cn('flex h-dvh flex-col bg-page', !online && 'pt-9')}>
      {/* ---------------------------------------------------------------- top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-card px-2 sm:gap-3 sm:px-4 lg:h-16 lg:px-5">
        <IconButton label="Leave the test" onClick={() => navigate(paths.tests)} className="lg:hidden">
          <X />
        </IconButton>
        <Logo variant="mark" className="hidden size-9 lg:block" />
        <div className="min-w-0 flex-1 lg:border-l lg:border-line lg:pl-4">
          <p className="truncate font-display text-base font-semibold leading-5 text-ink lg:text-lg">{t.title}</p>
          <p className="truncate text-caption text-ink-3">
            <span className="tabular">
              Question {idx + 1} of {qs.length}
            </span>
            <span className="hidden sm:inline"> · {answered} answered</span>
          </p>
        </div>
        <Timer seconds={left} className={cn('shrink-0 px-2.5 sm:px-3', left <= 300 && 'ring-1 ring-warning/40')} />
        <Button size="sm" className="lg:hidden" onClick={() => setConfirm(true)}>
          Submit
        </Button>
        <div className="hidden items-center gap-3 border-l border-line pl-4 lg:flex">
          <Avatar initials={initialsOf(user.name)} size="sm" />
          <div className="min-w-0 max-w-44">
            <p className="truncate text-sm font-semibold leading-5 text-ink">{user.name}</p>
            <p className="truncate text-caption text-ink-3">{h.classLine}</p>
          </div>
          <Button variant="secondary" size="sm" leftIcon={<LogOut />} onClick={() => navigate(paths.tests)} className="ml-1">
            Leave
          </Button>
        </div>
      </header>

      {!online && (
        <div role="status" className="flex shrink-0 items-center gap-3 border-b border-warning/30 bg-warning-subtle px-4 py-2.5 text-sm text-warning-text lg:px-6">
          <WifiOff className="size-5 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">You are offline.</span> Keep going: your answers are kept on this device and will sync when you are back online.
          </p>
        </div>
      )}

      {/* ---------------------------------------------------------------- section tabs */}
      {paper.sections.length > 1 && (
        <nav aria-label="Sections" className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-card px-2 sm:px-4 lg:px-5">
          {paper.sections.map((s, i) => {
            const active = i === secIdx
            const done = s.questions.filter((x) => attempt.answers[x.id]?.value != null).length
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => goTo(s.start)}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  '-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors',
                  active ? 'border-primary-600 text-primary-700' : 'border-transparent text-ink-3 hover:text-ink',
                )}
              >
                {t.kind === 'combined' && s.subject && <span className="size-2 rounded-full" style={{ background: SUBJECT_COLOR[s.subject] }} aria-hidden />}
                {s.label}
                <span className={cn('tabular rounded-full px-1.5 text-caption', active ? 'bg-primary-50 text-primary-700' : 'bg-gray-100 text-ink-2')}>
                  {done}/{s.questions.length}
                  <span className="sr-only"> answered</span>
                </span>
              </button>
            )
          })}
        </nav>
      )}

      <div className="flex min-h-0 flex-1">
        {/* ---------------------------------------------------------------- question */}
        <main id="main" className="flex min-w-0 flex-1 flex-col outline-none">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 lg:py-8">
              <QuestionView key={q.id} q={q} n={idx + 1} ans={ans} marking={marking} draft={draft} onDraft={onDraft} onAnswer={answer} />
            </div>
          </div>

          {/* ---------------------------------------------------------------- actions */}
          <div className="shrink-0 border-t border-line bg-card px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            {/* phones */}
            <div className="space-y-2 sm:hidden">
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Button variant="secondary" size="sm" onClick={markNext} leftIcon={<Bookmark />} className="px-2">
                  Mark<span className="sr-only"> for review</span> &amp; next
                </Button>
                <Button variant="secondary" size="sm" onClick={clear} leftIcon={<Eraser />} disabled={ans?.value == null}>
                  Clear<span className="sr-only"> response</span>
                </Button>
                <Button variant="subtle" size="sm" onClick={() => setSheet(true)} leftIcon={<LayoutGrid />} aria-label={`Question palette, ${answered} of ${qs.length} answered`}>
                  <span className="tabular">
                    {answered}/{qs.length}
                  </span>
                </Button>
              </div>
              <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="secondary" onClick={prev} disabled={idx === 0} leftIcon={<ArrowLeft />}>
                  Previous
                </Button>
                <Button onClick={saveNext} rightIcon={isLast ? <Send /> : <ArrowRight />}>
                  {isLast ? 'Save and finish' : 'Save and next'}
                </Button>
              </div>
            </div>
            {/* tablets and computers */}
            <div className="hidden items-center gap-2 sm:flex">
              <Button variant="secondary" onClick={markNext} leftIcon={<Bookmark />}>
                Mark for review and next <Key>M</Key>
              </Button>
              <Button variant="ghost" onClick={clear} leftIcon={<Eraser />} disabled={ans?.value == null}>
                Clear response <Key>C</Key>
              </Button>
              <Button variant="subtle" onClick={() => setSheet(true)} leftIcon={<LayoutGrid />} className="lg:hidden" aria-label={`Question palette, ${answered} of ${qs.length} answered`}>
                <span className="tabular">
                  {answered}/{qs.length}
                </span>
              </Button>
              <span className="flex-1" />
              <Button variant="secondary" onClick={prev} disabled={idx === 0} leftIcon={<ArrowLeft />}>
                Previous <Key>P</Key>
              </Button>
              <Button onClick={saveNext} rightIcon={isLast ? <Send /> : <ArrowRight />}>
                {isLast ? 'Save and finish' : 'Save and next'} <Key onDark>N</Key>
              </Button>
            </div>
          </div>
        </main>

        {/* ---------------------------------------------------------------- palette (desktop) */}
        <aside aria-label="Question palette" className="hidden w-[340px] shrink-0 flex-col border-l border-line bg-card lg:flex">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <PalettePanel paper={paper} answers={attempt.answers} counts={counts} idx={idx} onPick={goTo} />
          </div>
          <div className="space-y-3 border-t border-line p-5">
            <p className="text-caption leading-5 text-ink-3">
              Keys: <Key>1</Key>–<Key>4</Key> pick · <Key>N</Key> next · <Key>P</Key> previous · <Key>M</Key> mark · <Key>C</Key> clear
            </p>
            <Button block size="lg" onClick={() => setConfirm(true)} leftIcon={<Send />}>
              Submit test
            </Button>
          </div>
        </aside>
      </div>

      {/* ---------------------------------------------------------------- palette (phones and tablets) */}
      <Modal
        open={sheet}
        onOpenChange={setSheet}
        title="Question palette"
        description={`${answered} of ${qs.length} answered · ${formatClock(left)} left`}
        footer={
          <Button
            block
            size="lg"
            leftIcon={<Send />}
            onClick={() => {
              setSheet(false)
              setConfirm(true)
            }}
          >
            Submit test
          </Button>
        }
      >
        <PalettePanel
          paper={paper}
          answers={attempt.answers}
          counts={counts}
          idx={idx}
          onPick={(n) => {
            goTo(n)
            setSheet(false)
          }}
        />
      </Modal>

      <SubmitDialog open={confirm} onOpenChange={setConfirm} paper={paper} answers={attempt.answers} counts={counts} left={left} combined={t.kind === 'combined'} busy={submitting === 'manual'} onSubmit={() => doSubmit('manual')} />

      <Modal
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.state === 'blocked' && blocker.reset()}
        title="Leave the test?"
        description="The timer keeps running while you are away."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => blocker.state === 'blocked' && blocker.reset()}>
              Stay in the test
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                flush()
                if (blocker.state === 'blocked') blocker.proceed()
              }}
            >
              Leave
            </Button>
          </>
        }
      >
        <p className="pb-2 text-ink-2">
          Your {pluralize(answered, 'answer')} {answered === 1 ? 'is' : 'are'} saved on this device. You can resume from Tests while time is left (<span className="tabular font-semibold">{formatClock(left)}</span>). At 00:00 the test submits itself.
        </p>
      </Modal>

      <Modal open={submitting === 'auto'} onOpenChange={() => {}} title="Time is up" description="We are submitting the answers you saved." size="sm" hideClose>
        <div className="flex items-center gap-3 pb-6 pt-2 text-ink-2">
          <Spinner className="text-primary-600" />
          <span>
            Submitting {pluralize(answered, 'answer')}…
          </span>
        </div>
      </Modal>

      <div aria-live="assertive" className="sr-only">
        {announce}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ pieces */

function Key({ children, onDark }: { children: ReactNode; onDark?: boolean }) {
  return (
    <kbd
      className={cn(
        'hidden rounded-md border px-1.5 font-sans text-[11px] font-semibold leading-5 lg:inline-block',
        onDark ? 'border-white/30 text-white/85' : 'border-line-strong bg-gray-50 text-ink-2',
      )}
    >
      {children}
    </kbd>
  )
}

function QuestionView({
  q,
  n,
  ans,
  marking,
  draft,
  onDraft,
  onAnswer,
}: {
  q: Question
  n: number
  ans: AnswerState | undefined
  marking: { correct: number; wrong: number; numericalWrong: number }
  draft: string
  onDraft: (s: string) => void
  onAnswer: (v: number | null) => void
}) {
  const wrong = q.type === 'mcq' ? marking.wrong : marking.numericalWrong
  const state = paletteState(ans)
  return (
    <article aria-labelledby="q-title" className="motion-safe:animate-fade-in">
      <div className="flex flex-wrap items-center gap-2">
        <h1 id="q-title" className="mr-1 font-display text-xl font-semibold text-ink">
          Question <span className="tabular">{n}</span>
        </h1>
        <Badge tone="neutral">{q.type === 'mcq' ? 'MCQ · one correct' : 'Numerical value'}</Badge>
        <Badge tone="success">
          <span className="tabular">+{marking.correct}</span>
          <span className="sr-only"> marks if correct</span>
        </Badge>
        <Badge tone={wrong < 0 ? 'danger' : 'neutral'}>
          {wrong < 0 ? (
            <>
              <span className="tabular">−{Math.abs(wrong)}</span>
              <span className="sr-only"> mark if wrong</span>
            </>
          ) : (
            'No negative'
          )}
        </Badge>
        {(state === 'marked' || state === 'answered_marked') && (
          <Badge tone="review" icon={<Bookmark aria-hidden />}>
            Marked for review
          </Badge>
        )}
      </div>

      <div className="mt-4 rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
        <RichText text={q.stem} className="text-body-l leading-8 text-ink" />
      </div>

      {q.type === 'mcq' && q.options ? (
        <div role="group" aria-label="Options" className="mt-4 space-y-3">
          {q.options.map((o, i) => (
            <OptionTile key={i} letter={LETTERS[i]} text={o} state={ans?.value === i ? 'selected' : 'default'} onClick={() => onAnswer(ans?.value === i ? null : i)} shortcut={String(i + 1)} />
          ))}
        </div>
      ) : (
        <NumericAnswer draft={draft} onDraft={onDraft} unit={q.unit} saved={ans?.value ?? null} />
      )}
    </article>
  )
}

const PAD = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '−', '0', '.']

function NumericAnswer({ draft, onDraft, unit, saved }: { draft: string; onDraft: (s: string) => void; unit?: string; saved: number | null }) {
  const press = (k: string) => {
    if (k === '−') onDraft(draft.startsWith('-') ? draft.slice(1) : `-${draft}`)
    else onDraft(draft + k)
  }
  return (
    <div className="mt-4 rounded-3xl border border-line bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <label htmlFor="num-answer" className="text-sm font-semibold text-ink">
            Your answer
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="num-answer"
              inputMode="decimal"
              autoComplete="off"
              value={draft}
              onChange={(e) => onDraft(e.target.value)}
              placeholder="0"
              aria-describedby="num-help"
              className="tabular h-14 w-full min-w-0 rounded-input border-2 border-line-strong bg-card px-4 font-display text-2xl font-semibold text-ink outline-none transition-[border-color,box-shadow] placeholder:text-gray-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/12"
            />
            {unit && <span className="shrink-0 font-display text-lg font-semibold text-ink-2">{unit}</span>}
          </div>
          <p id="num-help" className="mt-2 text-caption text-ink-3">
            Type a number or use the keypad. Use a point for decimals, like 2.5.
          </p>
          <p className="mt-1 text-caption font-semibold" aria-live="polite">
            {saved != null ? <span className="text-success-text">Saved: {saved}{unit ? ` ${unit}` : ''}</span> : <span className="text-ink-3">No answer saved yet</span>}
          </p>
        </div>
        <div className="grid w-full max-w-[260px] grid-cols-3 gap-2 self-center sm:self-start" role="group" aria-label="Number keypad">
          {PAD.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              aria-label={k === '−' ? 'Change sign' : k === '.' ? 'Decimal point' : k}
              className="tabular flex h-12 items-center justify-center rounded-xl border border-line bg-gray-50 font-display text-xl font-semibold text-ink transition-colors hover:border-primary-300 hover:bg-primary-50 active:scale-[0.97]"
            >
              {k === '−' ? '±' : k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onDraft('')}
            className="flex h-11 items-center justify-center rounded-xl border border-line text-sm font-semibold text-ink-2 hover:bg-gray-50"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => onDraft(draft.slice(0, -1))}
            aria-label="Delete last digit"
            className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold text-ink-2 hover:bg-gray-50"
          >
            <Delete className="size-5" aria-hidden /> Delete
          </button>
        </div>
      </div>
    </div>
  )
}

/** Legend with counts + every question by section. The legend is drawn with the shared cells, read out as a list. */
function PalettePanel({ paper, answers, counts, idx, onPick }: { paper: Paper; answers: Record<string, AnswerState>; counts: Record<PaletteState, number>; idx: number; onPick: (n: number) => void }) {
  return (
    <div className="space-y-5">
      <div>
        <div inert aria-hidden>
          <PaletteLegend counts={counts} />
        </div>
        <ul className="sr-only">
          {ORDER.map((s) => (
            <li key={s}>
              {PALETTE_META[s].label}: {counts[s]}
            </li>
          ))}
        </ul>
      </div>
      {paper.sections.map((s) => (
        <section key={s.key} aria-label={s.label}>
          <h3 className="mb-2.5 flex items-center justify-between border-t border-line pt-4 text-caption font-semibold uppercase tracking-wide text-ink-3">
            <span>{s.label}</span>
            <span className="tabular normal-case tracking-normal">{pluralize(s.questions.length, 'question')}</span>
          </h3>
          <ul className="grid grid-cols-6 gap-2.5 sm:grid-cols-8 lg:grid-cols-6">
            {s.questions.map((x, j) => {
              const n = s.start + j
              return (
                <li key={x.id} className="flex justify-center">
                  <PaletteCell n={n + 1} state={paletteState(answers[x.id])} current={n === idx} onClick={() => onPick(n)} />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

function SubmitDialog({
  open,
  onOpenChange,
  paper,
  answers,
  counts,
  left,
  combined,
  busy,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  paper: Paper
  answers: Record<string, AnswerState>
  counts: Record<PaletteState, number>
  left: number
  combined: boolean
  busy: boolean
  onSubmit: () => void
}) {
  const total = paper.questions.length
  const answered = counts.answered + counts.answered_marked
  const open_ = total - answered
  return (
    <Modal
      open={open}
      onOpenChange={(v) => !busy && onOpenChange(v)}
      title="Submit your test?"
      description="You cannot change your answers after you submit."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            Back to test
          </Button>
          <Button onClick={onSubmit} loading={busy} leftIcon={<Send />}>
            {busy ? 'Submitting' : 'Submit test'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-gray-50 px-4 py-3">
          <p className="text-caption font-semibold text-ink-3">Answered</p>
          <p className="tabular font-display text-2xl font-semibold text-ink">
            {answered}
            <span className="text-base font-medium text-ink-3">/{total}</span>
          </p>
        </div>
        <div className={cn('rounded-2xl px-4 py-3', left <= 300 ? 'bg-warning-subtle' : 'bg-gray-50')}>
          <p className="text-caption font-semibold text-ink-3">Time left</p>
          <p className={cn('tabular font-display text-2xl font-semibold', left <= 300 ? 'text-warning-text' : 'text-ink')}>{formatClock(left)}</p>
        </div>
      </div>

      <ul className="mt-3 divide-y divide-line rounded-2xl border border-line px-3">
        {ORDER.map((s) => (
          <li key={s} className="flex items-center gap-3 py-2">
            <span inert aria-hidden>
              <PaletteCell n={counts[s]} state={s} size="sm" />
            </span>
            <span className="flex-1 text-sm text-ink-2">{PALETTE_META[s].label}</span>
            <span className="tabular font-semibold text-ink">{counts[s]}</span>
          </li>
        ))}
      </ul>

      {combined && paper.sections.length > 1 && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Answers by section</caption>
            <thead className="bg-gray-50 text-caption font-semibold text-ink-3">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">
                  Section
                </th>
                <th scope="col" className="px-2 py-2 text-center">
                  Answered
                </th>
                <th scope="col" className="px-2 py-2 text-center">
                  Marked
                </th>
                <th scope="col" className="px-2 py-2 text-center">
                  Left
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {paper.sections.map((sec) => {
                const c = paletteCounts(paper, answers, sec.questions)
                return (
                  <tr key={sec.key}>
                    <th scope="row" className="px-3 py-2 text-left font-semibold text-ink">
                      {sec.label}
                    </th>
                    <td className="tabular px-2 py-2 text-center">{c.answered + c.answered_marked}</td>
                    <td className="tabular px-2 py-2 text-center">{c.marked + c.answered_marked}</td>
                    <td className="tabular px-2 py-2 text-center">{c.not_answered + c.not_visited + c.marked}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className={cn('mt-3 pb-1 text-sm', open_ > 0 ? 'text-warning-text' : 'text-ink-3')} role={open_ > 0 ? 'status' : undefined}>
        {open_ > 0
          ? `${pluralize(open_, 'question')} ${open_ === 1 ? 'has' : 'have'} no answer. ${counts.marked > 0 ? 'Questions marked for review without an answer are not counted. ' : ''}You can go back while time is left.`
          : 'Every question has an answer. Answered questions that are marked for review are counted too.'}
      </p>
    </Modal>
  )
}

