import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, ClipboardCheck, Flag, Layers, PenLine, PlayCircle, Sparkles, Target } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type Chapter } from '@/data/types'
import { chapterMastery, chapterStatus, isLocked, masteryMap } from '@/data/services/students'
import { createChapterTest } from '@/data/services/loop'
import { videoFor } from '@/data/seed/content'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/feedback'
import { MasteryBadge, MasteryRing } from '@/components/common/mastery'
import { Locked } from '@/components/common/status'
import { bandLabel } from '@/lib/mastery'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import {
  boardLabel,
  chapterQuestions,
  chapterTestReady,
  chapterTests,
  neighbours,
  notesFor,
  progressOf,
  questionCountByTopic,
  sectionsFor,
  studentChapter,
  suggestedStep,
  textbookPct,
  type StepKey,
} from './data'
import { BoardBadge, LearnNotFound, STATUS_META } from './parts'

/* ------------------------------------------------------------------ data */

function hubData(d: DB, id: string, chapter: Chapter) {
  const map = masteryMap(d, id)
  const p = progressOf(d, id, chapter.id)
  const byTopic = questionCountByTopic(d, id, chapter)
  const topics = chapter.topics.map((t) => ({ t, m: map.get(t.id)?.value ?? null, n: byTopic.get(t.id) ?? 0 }))
  const practiseFirst =
    [...topics].filter((x) => x.n > 0 && (x.m ?? 0) < 0.75).sort((a, b) => (a.m ?? -1) - (b.m ?? -1))[0] ?? topics.find((x) => x.n > 0) ?? topics[0]
  const tests = chapterTests(d, id, chapter.id)
  return {
    p,
    mastery: chapterMastery(chapter, map),
    status: chapterStatus(d, id, chapter, map),
    board: boardLabel(d, id),
    sections: sectionsFor(d, chapter.id).length,
    read: textbookPct(d, id, chapter.id),
    hasNotes: !!notesFor(d, chapter.id),
    video: videoFor(chapter.id, chapter.name),
    questions: chapterQuestions(d, id, chapter).length,
    topics,
    practiseFirst,
    openTest: tests.open,
    lastTest: tests.last,
    lastScore: tests.lastScore ?? p?.chapterTestScore,
    testReady: chapterTestReady(d, id, chapter.id),
    suggested: suggestedStep(d, id, chapter),
    nb: neighbours(d, id, chapter),
    locked: isLocked(d, id),
  }
}

/* ------------------------------------------------------------------ page */

/** ST-08 Chapter hub: header with mastery, the five study options A–E, and the topic list. */
export default function ChapterHubPage() {
  const user = useUser()
  const { subject, chapter: chapterId } = useParams()
  const chapter = useDb((d) => studentChapter(d, user.id, chapterId), [user.id, chapterId])
  usePageMeta({ title: chapter?.name ?? 'Chapter', back: chapter ? paths.subject(chapter.subject) : paths.learn, hideDesktopTitle: !!chapter })

  if (!chapter) return <LearnNotFound />
  if (chapter.subject !== subject) return <Navigate to={paths.chapter(chapter)} replace />
  return <Hub chapter={chapter} />
}

function Hub({ chapter }: { chapter: Chapter }) {
  const user = useUser()
  const navigate = useNavigate()
  const h = useDb((d) => hubData(d, user.id, chapter), [user.id, chapter])
  const [params, setParams] = useSearchParams()
  const [starting, setStarting] = useState(false)
  const autoStarted = useRef(false)

  function startTest(replace = false) {
    if (h.locked) return
    if (h.openTest) {
      navigate(paths.testStart(h.openTest.id), { replace })
      return
    }
    if (!h.testReady) {
      toast.info('The chapter test for this chapter is not ready yet', { description: 'Practise the topics meanwhile; we will add the test soon.' })
      return
    }
    setStarting(true)
    const id = createChapterTest(user.id, chapter.id)
    navigate(paths.testStart(id), { replace })
  }

  // Home's "Chapter test" task links here with ?start=test.
  useEffect(() => {
    if (params.get('start') !== 'test' || autoStarted.current) return
    autoStarted.current = true
    if (!h.locked && (h.openTest || h.testReady)) {
      startTest(true)
      return
    }
    const next = new URLSearchParams(params)
    next.delete('start')
    setParams(next, { replace: true })
    if (!h.locked) startTest()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  const sug = h.suggested.step
  const videoMin = Math.round(h.video.durationSec / 60)

  const steps: OptionProps[] = [
    {
      step: 'A',
      icon: <BookOpen />,
      title: 'Textbook',
      desc: h.board === 'NCERT' ? 'The NCERT chapter, section by section' : 'The Maharashtra Board chapter, section by section',
      value: h.sections ? h.read : undefined,
      status: !h.sections ? 'Book text is being entered' : h.read >= 100 ? 'Read' : h.read ? `${h.read}% read` : 'Not started',
      done: h.read >= 100,
      cta: h.read >= 100 ? 'Read again' : h.read > 0 ? 'Continue reading' : 'Start reading',
      to: paths.textbook(chapter),
    },
    {
      step: 'B',
      icon: <PenLine />,
      title: 'Short notes',
      desc: 'Key ideas, formulas and a solved example',
      value: h.hasNotes ? (h.p?.notesRead ? 100 : 0) : undefined,
      status: !h.hasNotes ? 'Notes are being written' : h.p?.notesRead ? 'Read' : 'Not read yet',
      done: !!h.p?.notesRead,
      cta: 'Open notes',
      to: paths.notes(chapter),
    },
    {
      step: 'C',
      icon: <PlayCircle />,
      title: 'Video lecture',
      desc: `${videoMin} min lecture with chapter timestamps`,
      value: h.p?.videoWatched ?? 0,
      status: h.p?.videoWatched
        ? h.p.videoWatched >= 100
          ? 'Watched'
          : `${h.p.videoWatched}% watched${h.p.videoPosition ? ` · stopped at ${formatClock(h.p.videoPosition)}` : ''}`
        : 'Not watched yet',
      done: (h.p?.videoWatched ?? 0) >= 100,
      cta: h.p?.videoPosition ? 'Resume' : h.p?.videoWatched && h.p.videoWatched >= 100 ? 'Watch again' : 'Watch',
      to: paths.video(chapter),
    },
    {
      step: 'D',
      icon: <Flag />,
      title: 'Practice',
      desc: h.practiseFirst && h.questions ? `Start with ${h.practiseFirst.t.name}` : 'One question at a time with instant feedback',
      status: !h.questions
        ? 'Questions are being added'
        : h.p?.practiceDone
          ? `${h.p.practiceDone} ${h.p.practiceDone === 1 ? 'question' : 'questions'} done`
          : `${h.questions} ${h.questions === 1 ? 'question' : 'questions'} ready`,
      done: false,
      cta: 'Practise',
      to: h.practiseFirst ? paths.practice(h.practiseFirst.t.id) : undefined,
    },
    {
      step: 'E',
      icon: <ClipboardCheck />,
      title: 'Chapter test',
      desc: h.testReady || h.openTest ? 'Timed test on the whole chapter; updates your mastery' : 'Timed test on the whole chapter',
      status: h.openTest ? 'Started, not submitted' : h.lastScore != null ? `Last score ${h.lastScore} / 100` : h.testReady ? 'Not taken yet' : 'Test is being prepared',
      done: h.lastScore != null && !h.openTest,
      cta: h.openTest ? 'Resume test' : h.lastScore != null ? 'Take again' : 'Start test',
      onClick: () => startTest(),
      disabled: !h.openTest && !h.testReady,
      busy: starting,
      extra:
        h.lastTest && !h.openTest ? (
          <Link to={paths.testResult(h.lastTest.id)} className="relative z-10 text-caption font-semibold text-primary-700 hover:underline">
            See last result
          </Link>
        ) : undefined,
    },
  ]

  return (
    <div className="space-y-6">
      <ChapterHero chapter={chapter} h={h} />

      <Locked locked={h.locked}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="options-title" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="options-title" className="t-h3 text-ink">
                Study this chapter
              </h2>
              <p className="text-sm text-ink-3">Open them in any order.</p>
            </div>
            <ol className="space-y-3">
              {steps.map((s) => (
                <li key={s.step}>
                  <OptionCard {...s} suggested={sug === s.step ? h.suggested.reason : undefined} />
                </li>
              ))}
            </ol>
            <ChapterNav prev={h.nb.prev} next={h.nb.next} />
          </section>

          <TopicsCard h={h} />
        </div>
      </Locked>
    </div>
  )
}

type H = ReturnType<typeof hubData>

/* ------------------------------------------------------------------ hero */

function ChapterHero({ chapter, h }: { chapter: Chapter; h: H }) {
  const st = STATUS_META[h.status]
  return (
    <section aria-labelledby="chapter-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 right-40 size-64 rounded-full bg-gold-500/20 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-white/75">
            <Link to={paths.subject(chapter.subject)} className="hover:text-white hover:underline">
              {SUBJECT_NAME[chapter.subject]}
            </Link>
            <span aria-hidden>·</span>
            <span>Class {chapter.classLevel}</span>
            <span aria-hidden>·</span>
            <span>Chapter {chapter.order}</span>
          </p>
          <h1 id="chapter-title" className="mt-1 font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
            {chapter.name}
          </h1>
          <div className="mt-4 flex flex-wrap gap-2">
            <HeroChip icon={<Target />}>
              <span className="tabular">{chapter.weightage}</span> marks in the paper
            </HeroChip>
            <HeroChip icon={<Layers />}>{chapter.topics.length} topics</HeroChip>
            <HeroChip icon={st.icon}>{st.label}</HeroChip>
            <BoardBadge board={h.board} onDark className="h-8 px-3 text-sm" />
            {chapter.starter && (
              <HeroChip icon={<Sparkles />} className="bg-gold-500 text-navy-950 ring-0">
                Start here
              </HeroChip>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 sm:flex-col sm:gap-2 sm:p-4">
          <span className="rounded-full bg-white p-1.5 shadow-card">
            <MasteryRing value={h.mastery} size={84} stroke={7} />
          </span>
          <span className="sm:text-center">
            <span className="block text-caption font-semibold text-white/70">Chapter mastery</span>
            <span className="block font-display text-lg font-semibold">{bandLabel(h.mastery)}</span>
          </span>
        </div>
      </div>
    </section>
  )
}

function HeroChip({ icon, children, className }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-8 items-center gap-1.5 rounded-full bg-white/12 px-3 text-sm font-semibold text-white ring-1 ring-white/20 [&_svg]:size-4', className)}>
      <span aria-hidden className="flex">
        {icon}
      </span>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ option card */

interface OptionProps {
  step: StepKey
  icon: ReactNode
  title: string
  desc: string
  status: string
  value?: number
  done: boolean
  cta: string
  to?: string
  onClick?: () => void
  disabled?: boolean
  busy?: boolean
  extra?: ReactNode
  suggested?: string
}

function OptionCard({ step, icon, title, desc, status, value, done, cta, to, onClick, disabled, busy, extra, suggested }: OptionProps) {
  const stretch = "after:absolute after:inset-0 after:rounded-card after:content-[''] outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary-600"
  const ctaInner = (
    <>
      <span className="hidden sm:inline">{busy ? 'Preparing…' : cta}</span>
      <ChevronRight className="size-5 sm:size-4" aria-hidden />
    </>
  )
  const ctaCls = cn(
    'inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-[10px] text-sm font-semibold transition-colors sm:px-3.5',
    suggested ? 'w-10 bg-primary-600 text-white group-hover:bg-primary-700 sm:w-auto' : 'w-10 text-primary-700 sm:w-auto sm:bg-primary-50 sm:group-hover:bg-primary-100',
    stretch,
  )
  return (
    <div
      className={cn(
        'group relative flex items-center gap-3.5 rounded-card border bg-card p-4 shadow-card transition-[box-shadow,border-color] sm:gap-4',
        suggested ? 'border-gold-300 ring-4 ring-gold-100/70' : 'border-line',
        disabled ? 'opacity-75' : 'hover:border-primary-200 hover:shadow-raised',
      )}
    >
      <span className="relative shrink-0">
        <span className={cn('flex size-12 items-center justify-center rounded-2xl [&_svg]:size-6', done ? 'bg-success-subtle text-success-text' : 'bg-primary-50 text-primary-700')} aria-hidden>
          {icon}
        </span>
        <span className="absolute -left-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-navy-950 text-[11px] font-bold text-white ring-2 ring-card" aria-hidden>
          {step}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="font-display text-[17px] font-semibold text-ink">
            <span className="sr-only">Option {step}: </span>
            {title}
          </h3>
          {suggested && (
            <Badge tone="accent" icon={<Sparkles aria-hidden />} title={suggested}>
              Suggested next
            </Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-sm text-ink-3">{desc}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {value !== undefined && <ProgressBar value={value} size="xs" tone={done ? 'success' : 'primary'} className="w-24 sm:w-36" label={`${title}: ${status}`} />}
          <span className={cn('text-caption font-semibold', done ? 'text-success-text' : 'text-ink-2')}>{status}</span>
          {suggested && <span className="text-caption text-ink-3">· {suggested}</span>}
          {extra}
        </div>
      </div>
      {to && !disabled ? (
        <Link to={to} className={ctaCls} aria-label={`${cta}: ${title}`}>
          {ctaInner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} disabled={disabled || busy} className={cn(ctaCls, 'disabled:cursor-not-allowed disabled:opacity-60')} aria-label={`${cta}: ${title}`}>
          {ctaInner}
        </button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ topics */

function TopicsCard({ h }: { h: H }) {
  return (
    <Card className="self-start lg:sticky lg:top-24">
      <CardHeader title="Topics" subtitle="Practise any topic on its own" />
      <ul className="mt-3 divide-y divide-line">
        {h.topics.map(({ t, m, n }) => (
          <li key={t.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-snug text-ink">{t.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-ink-3">
                <MasteryBadge value={m} showPercent />
                <span className="tabular">{n ? `${n} ${n === 1 ? 'question' : 'questions'}` : 'Questions soon'}</span>
              </p>
            </div>
            <Link
              to={paths.practice(t.id)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
              aria-label={`Practise ${t.name}`}
            >
              <Flag className="size-4" aria-hidden /> Practise
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 border-t border-line pt-3 text-caption text-ink-3">
        Every correct answer raises a topic&rsquo;s mastery. Aim for <span className="font-semibold text-ink-2">Mastered (75%)</span> in each topic.
      </p>
    </Card>
  )
}

/* ------------------------------------------------------------------ prev / next */

function ChapterNav({ prev, next }: { prev: Chapter | null; next: Chapter | null }) {
  if (!prev && !next) return null
  return (
    <nav aria-label="Other chapters" className="mt-6 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link to={paths.chapter(prev)} className="group flex items-center gap-3 rounded-card border border-line bg-card p-4 shadow-card hover:border-primary-200">
          <ArrowLeft className="size-5 shrink-0 text-ink-3 group-hover:text-primary-700" aria-hidden />
          <span className="min-w-0">
            <span className="block text-caption font-semibold text-ink-3">Previous chapter</span>
            <span className="block truncate font-semibold text-ink">{prev.name}</span>
          </span>
        </Link>
      ) : (
        <span className="hidden sm:block" />
      )}
      {next && (
        <Link to={paths.chapter(next)} className="group flex items-center justify-end gap-3 rounded-card border border-line bg-card p-4 text-right shadow-card hover:border-primary-200">
          <span className="min-w-0">
            <span className="block text-caption font-semibold text-ink-3">Next chapter</span>
            <span className="block truncate font-semibold text-ink">{next.name}</span>
          </span>
          <ArrowRight className="size-5 shrink-0 text-ink-3 group-hover:text-primary-700" aria-hidden />
        </Link>
      )}
    </nav>
  )
}
