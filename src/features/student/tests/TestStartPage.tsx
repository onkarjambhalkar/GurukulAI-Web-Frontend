import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeftRight, ArrowRight, Bookmark, CalendarDays, CalendarX2, CheckCircle2, Clock, Hourglass, Keyboard, ListChecks, PlayCircle, Save, Send, Timer as TimerIcon, Trophy, WifiOff } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { startAttempt, testStatus } from '@/data/services/loop'
import { isLocked, studentOf, subjectsOfStudent } from '@/data/services/students'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { Banner } from '@/components/ui/feedback'
import { Checkbox } from '@/components/ui/field'
import { Locked, TestStatusBadge } from '@/components/common/status'
import { PaletteCell, PALETTE_META, type PaletteState } from '@/components/common/learning'
import { formatClock, formatWeekdayDate } from '@/lib/format'
import { cn, sleep } from '@/lib/utils'
import { paths } from '../paths'
import { findTest, inProgressAttempt, KIND_LABEL, latestSubmitted, markingOf, paperOf, patternOf, plannedQuestionCount, secondsLeft, testSubjectLabel } from './test-data'
import { SubjectMark, TestNotFound, testMarkOf } from './parts'

/* ------------------------------------------------------------------ data */

function startData(d: DB, id: string, studentId: string) {
  const t = findTest(d, id, studentId)
  if (!t) return null
  const s = studentOf(d, studentId)
  const pattern = patternOf(d, studentId)
  const paper = t.questionIds.length ? paperOf(d, t) : null
  const count = plannedQuestionCount(d, t, studentId)
  const mcq = paper ? paper.questions.filter((q) => q.type === 'mcq').length : null
  const numerical = paper ? paper.questions.length - (mcq ?? 0) : null
  const patternMix = !paper && t.kind === 'weekly' && pattern && count === pattern.perSubject.questions ? pattern.perSubject : null
  const hasNumerical = paper ? (numerical ?? 0) > 0 : !!pattern && pattern.perSubject.numerical > 0
  return {
    t,
    s,
    status: testStatus(d, t),
    attempt: inProgressAttempt(d, t.id, studentId),
    result: latestSubmitted(d, t.id, studentId)?.result ?? null,
    count,
    mcq: mcq ?? patternMix?.mcq ?? null,
    numerical: numerical ?? patternMix?.numerical ?? null,
    hasNumerical,
    marking: markingOf(d, t, studentId),
    subjects: t.kind === 'combined' ? subjectsOfStudent(d, studentId) : [],
    subjectLabel: testSubjectLabel(d, t),
    examName: EXAM_META[s.exam].name,
    locked: isLocked(d, studentId),
  }
}

type H = NonNullable<ReturnType<typeof startData>>

/** Re-render every few seconds (for "time left" on a test in progress). */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(i)
  }, [ms])
  return now
}

const mark = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

/* ------------------------------------------------------------------ page */

/** ST-15 Test instructions: what the test is, the marking scheme, the palette legend and the rules. */
export default function TestStartPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const h = useDb((d) => startData(d, id, user.id), [id, user.id])
  usePageMeta({ title: h ? h.t.title : 'Test', back: paths.tests, hideDesktopTitle: !!h })

  if (!h) return <TestNotFound />

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="min-w-0 space-y-6">
        <Overview h={h} />
        <MarkingScheme h={h} />
        <PaletteGuide />
        <Rules h={h} />
      </div>
      <aside className="lg:sticky lg:top-24">
        {h.locked && (h.status === 'available' || h.status === 'upcoming') ? (
          <Locked locked title="Renew to take this test" body="Your plan has ended. Your scores and past results are saved.">
            <ReadyCard h={h} />
          </Locked>
        ) : (
          <ReadyCard h={h} />
        )}
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------------ overview */

function Overview({ h }: { h: H }) {
  const t = h.t
  const hours = t.durationMin >= 60 && t.durationMin % 60 === 0
  return (
    <section aria-labelledby="test-title" className="relative overflow-hidden rounded-3xl border border-line bg-brand-soft p-5 shadow-card sm:p-7">
      <div className="flex items-start gap-4">
        <SubjectMark subject={testMarkOf(t)} size="lg" className="bg-white" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{KIND_LABEL[t.kind]}</Badge>
            <TestStatusBadge status={h.status} />
          </div>
          <h1 id="test-title" className="t-h1 mt-2 text-ink">
            {t.kind === 'weekly' ? `${h.subjectLabel} weekly test` : t.kind === 'combined' ? 'Combined weekly test' : h.subjectLabel}
          </h1>
          <p className="mt-1 text-ink-2">
            {t.kind === 'chapter'
              ? `Chapter test · ${t.subject ? SUBJECT_NAME[t.subject] : ''}`
              : `${h.examName} pattern · ${t.scheduledFor ? formatWeekdayDate(t.scheduledFor) : ''}`}
          </p>
          {h.subjects.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sections">
              {h.subjects.map((s) => (
                <li key={s} className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-sm font-semibold text-ink-2">
                  <SubjectMark subject={s} size="sm" className="size-6 rounded-full [&_svg]:size-3.5" />
                  {SUBJECT_NAME[s]}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
        <Stat icon={<Clock />} label="Time" value={hours ? `${t.durationMin / 60} h` : `${t.durationMin} min`} />
        <Stat icon={<ListChecks />} label="Questions" value={h.count || '—'} note={h.mcq != null && h.numerical != null && h.numerical > 0 ? `${h.mcq} MCQ · ${h.numerical} numerical` : undefined} />
        <Stat icon={<Trophy />} label="Score out of" value="100" note="Like the real paper" />
      </dl>
    </section>
  )
}

function Stat({ icon, label, value, note }: { icon: ReactNode; label: string; value: ReactNode; note?: string }) {
  return (
    <div className="rounded-2xl bg-card px-3 py-3 ring-1 ring-line sm:px-4">
      <dt className="flex items-center gap-1.5 text-caption font-semibold text-ink-3 [&_svg]:size-3.5">
        <span aria-hidden>{icon}</span>
        {label}
      </dt>
      <dd className="tabular mt-1 font-display text-2xl font-semibold text-ink">{value}</dd>
      {note && <dd className="mt-0.5 truncate text-caption text-ink-3">{note}</dd>}
    </div>
  )
}

/* ------------------------------------------------------------------ marking scheme */

function MarkingScheme({ h }: { h: H }) {
  const m = h.marking
  const rows = [
    { type: 'Multiple choice', detail: 'One correct option out of four', correct: m.correct, wrong: m.wrong },
    ...(h.hasNumerical ? [{ type: 'Numerical value', detail: 'Type a number with the keypad', correct: m.correct, wrong: m.numericalWrong }] : []),
  ]
  return (
    <Card>
      <CardHeader title="Marking scheme" subtitle="Marks for each question" />
      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-caption font-semibold text-ink-3">
            <tr>
              <th scope="col" className="px-3 py-2.5 sm:px-4">
                Question type
              </th>
              <th scope="col" className="w-16 px-2 py-2.5 text-center sm:w-24">
                Correct
              </th>
              <th scope="col" className="w-16 px-2 py-2.5 text-center sm:w-24">
                Wrong
              </th>
              <th scope="col" className="w-16 px-2 py-2.5 text-center sm:w-24">
                Skipped
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.type}>
                <th scope="row" className="px-3 py-3 font-normal sm:px-4">
                  <span className="block font-semibold text-ink">{r.type}</span>
                  <span className="block text-caption text-ink-3">{r.detail}</span>
                </th>
                <td className="tabular px-2 py-3 text-center font-display text-base font-semibold text-success-text">{mark(r.correct)}</td>
                <td className={cn('tabular px-2 py-3 text-center font-display text-base font-semibold', r.wrong < 0 ? 'text-danger-text' : 'text-ink-3')}>
                  {mark(r.wrong)}
                  {r.wrong === 0 && <span className="block font-sans text-[11px] font-medium text-ink-3">no negative</span>}
                </td>
                <td className="tabular px-2 py-3 text-center font-display text-base font-semibold text-ink-3">0</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {m.wrong < 0 && <p className="mt-3 text-sm text-ink-3">A wrong answer costs marks, so skip a question if you are only guessing. A skipped question costs nothing.</p>}
    </Card>
  )
}

/* ------------------------------------------------------------------ palette legend */

const PALETTE_HELP: Record<PaletteState, string> = {
  not_visited: 'You have not opened this question yet.',
  not_answered: 'You opened it but did not answer.',
  answered: 'Your answer is saved.',
  marked: 'No answer yet; you want to come back to it.',
  answered_marked: 'Answered, and you want to check it again. It is counted.',
}

function PaletteGuide() {
  const order: PaletteState[] = ['not_visited', 'not_answered', 'answered', 'marked', 'answered_marked']
  return (
    <Card>
      <CardHeader title="Question palette" subtitle="Each question’s number shows its state by shape and colour" />
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {order.map((s, i) => (
          <li key={s} className="flex items-start gap-3 rounded-2xl border border-line p-3">
            <span inert aria-hidden>
              <PaletteCell n={i + 1} state={s} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-ink">{PALETTE_META[s].label}</span>
              <span className="block text-sm text-ink-3">{PALETTE_HELP[s]}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ------------------------------------------------------------------ rules */

function Rules({ h }: { h: H }) {
  const rules: { icon: ReactNode; text: ReactNode }[] = [
    { icon: <TimerIcon />, text: 'The timer starts when you press Start and keeps running even if you leave the page.' },
    { icon: <Send />, text: 'When the timer reaches 00:00, the test submits itself with the answers you have saved.' },
    { icon: <Save />, text: 'Every answer saves on its own as you go. Nothing is lost if you refresh.' },
    { icon: <WifiOff />, text: 'If your internet drops, keep going. Answers stay on this device and sync when you are back online.' },
    { icon: <ArrowLeftRight />, text: 'Move between questions freely and change any answer until you submit.' },
    { icon: <Bookmark />, text: 'Use Mark for review to come back to a question. Marked questions with an answer are counted.' },
    {
      icon: <Keyboard />,
      text: (
        <>
          On a computer: <Kbd>1</Kbd>–<Kbd>4</Kbd> or <Kbd>A</Kbd>–<Kbd>D</Kbd> pick an option, <Kbd>N</Kbd> save and next, <Kbd>P</Kbd> previous, <Kbd>M</Kbd> mark for review, <Kbd>C</Kbd> clear.
        </>
      ),
    },
  ]
  if (h.t.kind !== 'chapter') rules.push({ icon: <CalendarDays />, text: 'This test is open only on your test day. If you miss it, your plan stays the same and you try again next week.' })
  return (
    <Card>
      <CardHeader title="Before you start" subtitle="Keep a pen and rough paper ready" />
      <ol className="mt-4 space-y-3">
        {rules.map((r, i) => (
          <li key={i} className="flex items-start gap-3 text-ink-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 [&_svg]:size-4" aria-hidden>
              {r.icon}
            </span>
            <span className="pt-1 text-sm leading-6">{r.text}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line-strong bg-gray-50 px-1.5 py-0.5 font-sans text-caption font-semibold text-ink">{children}</kbd>
}

/* ------------------------------------------------------------------ ready card */

function ReadyCard({ h }: { h: H }) {
  const user = useUser()
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const now = useNow(1000)
  const t = h.t

  const start = async () => {
    setBusy(true)
    await sleep(700)
    startAttempt(t.id, user.id)
    navigate(paths.testAttempt(t.id))
  }

  let body: ReactNode
  if (h.attempt) {
    const left = secondsLeft(t, h.attempt, now)
    const answered = Object.values(h.attempt.answers).filter((a) => a.value != null).length
    body = (
      <>
        <Head icon={<Hourglass />} tone="info" title="Your test is in progress" />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Mini label="Time left" value={formatClock(left)} warn={left <= 300} />
          <Mini label="Answered" value={`${answered}/${Object.keys(h.attempt.answers).length}`} />
        </div>
        <p className="mt-3 text-sm text-ink-3">{left > 0 ? 'The timer kept running while you were away. Your saved answers are waiting.' : 'Time is up. Open the test to submit your saved answers.'}</p>
        <Button size="lg" block className="mt-4" rightIcon={<ArrowRight />} onClick={() => navigate(paths.testAttempt(t.id))}>
          {left > 0 ? 'Resume test' : 'Open and submit'}
        </Button>
      </>
    )
  } else if (h.status === 'done' && h.result) {
    body = (
      <>
        <Head icon={<CheckCircle2 />} tone="success" title="You have taken this test" />
        <p className="tabular mt-4 font-display text-4xl font-semibold text-ink">
          {h.result.score}
          <span className="text-lg font-medium text-ink-3">/100</span>
        </p>
        <div className="mt-4 grid gap-2">
          <Link to={paths.testResult(t.id)} className={buttonClasses('primary', 'lg', 'w-full')}>
            View result
          </Link>
          <Link to={paths.testReview(t.id)} className={buttonClasses('secondary', 'md', 'w-full')}>
            Review answers
          </Link>
        </div>
      </>
    )
  } else if (h.status === 'missed') {
    body = (
      <>
        <Head icon={<CalendarX2 />} tone="danger" title="This test was missed" />
        <p className="mt-3 text-sm text-ink-2">It was open on {t.scheduledFor ? formatWeekdayDate(t.scheduledFor) : 'your test day'}. Your plan stays the same, and you can try again on your next test day.</p>
        <Link to={paths.tests} className={buttonClasses('secondary', 'md', 'mt-4 w-full')}>
          Back to tests
        </Link>
      </>
    )
  } else if (h.status === 'upcoming') {
    body = (
      <>
        <Head icon={<CalendarDays />} tone="neutral" title={`Opens on ${t.scheduledFor ? formatWeekdayDate(t.scheduledFor) : 'your test day'}`} />
        <p className="mt-3 text-sm text-ink-2">You can read the instructions now. The Start button turns on when the test opens, and it stays open the whole day.</p>
        <Button size="lg" block className="mt-4" disabled>
          Start test
        </Button>
      </>
    )
  } else if (h.count === 0) {
    body = (
      <>
        <Head icon={<Hourglass />} tone="neutral" title="This paper is being prepared" />
        <p className="mt-3 text-sm text-ink-2">We are adding checked questions for these topics. Please come back a little later today.</p>
        <Button size="lg" block className="mt-4" disabled>
          Start test
        </Button>
      </>
    )
  } else {
    body = (
      <>
        <Head icon={<PlayCircle />} tone="primary" title="Ready when you are" />
        <ul className="mt-4 space-y-2 text-sm text-ink-2">
          <li className="flex justify-between gap-3">
            <span className="text-ink-3">Time</span>
            <span className="tabular font-semibold text-ink">{t.durationMin} min</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-ink-3">Questions</span>
            <span className="tabular font-semibold text-ink">{h.count}</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-ink-3">Marks</span>
            <span className="tabular font-semibold text-ink">
              {mark(h.marking.correct)} / {mark(h.marking.wrong)}
            </span>
          </li>
        </ul>
        <div className="mt-4 rounded-2xl bg-gray-50 p-3">
          <Checkbox checked={ready} onChange={(e) => setReady(e.target.checked)} label={<span className="font-semibold">I have read the instructions and I am ready to begin</span>} />
        </div>
        <Button size="lg" block className="mt-4" disabled={!ready} loading={busy} onClick={start} rightIcon={<ArrowRight />}>
          {busy ? 'Preparing your paper' : 'Start test'}
        </Button>
        {!ready && <p className="mt-2 text-center text-caption text-ink-3">Tick the box to turn on Start.</p>}
      </>
    )
  }

  return (
    <Card className="sm:p-6">
      {body}
      {h.status === 'available' && !h.attempt && t.kind !== 'chapter' && (
        <Banner tone="info" className="mt-4" icon={<CalendarDays />}>
          Open until midnight today.
        </Banner>
      )}
    </Card>
  )
}

function Head({ icon, title, tone }: { icon: ReactNode; title: string; tone: 'primary' | 'info' | 'success' | 'danger' | 'neutral' }) {
  const t = {
    primary: 'bg-primary-50 text-primary-700',
    info: 'bg-info-subtle text-info-text',
    success: 'bg-success-subtle text-success-text',
    danger: 'bg-danger-subtle text-danger-text',
    neutral: 'bg-gray-100 text-ink-2',
  }[tone]
  return (
    <div className="flex items-center gap-3">
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-5', t)} aria-hidden>
        {icon}
      </span>
      <h2 className="t-h3 text-ink">{title}</h2>
    </div>
  )
}

function Mini({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn('rounded-xl px-3 py-2.5', warn ? 'bg-warning-subtle' : 'bg-gray-50')}>
      <p className="text-caption font-semibold text-ink-3">{label}</p>
      <p className={cn('tabular font-display text-xl font-semibold', warn ? 'text-warning-text' : 'text-ink')}>{value}</p>
    </div>
  )
}

