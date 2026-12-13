import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Flag, Lightbulb, ListTree, PenLine, PlayCircle, Shapes } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type Chapter, type TextbookBlock, type TextbookSection } from '@/data/types'
import { isLocked } from '@/data/services/students'
import type { ReaderFontSize } from '@/data/seed/student'
import { Card } from '@/components/ui/card'
import { Button, buttonClasses } from '@/components/ui/button'
import { EmptyState, ProgressBar, Skeleton } from '@/components/ui/feedback'
import { Modal } from '@/components/ui/overlay'
import { RichText, Tex } from '@/components/common/tex'
import { Locked } from '@/components/common/status'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { boardLabel, chapterNo, neighbours, notesFor, prefsOf, readingOf, saveReading, sectionsFor, setPrefs, studentChapter, textbookPct } from './data'
import { BoardBadge, LearnNotFound, useVisit } from './parts'

const FONT: Record<ReaderFontSize, { cls: string; label: string }> = {
  0: { cls: 'text-[17px] leading-[1.75]', label: 'Normal text' },
  1: { cls: 'text-[19px] leading-[1.75]', label: 'Large text' },
  2: { cls: 'text-[21px] leading-[1.8]', label: 'Extra large text' },
}

function readerData(d: DB, id: string, chapter: Chapter) {
  return {
    sections: sectionsFor(d, chapter.id),
    reading: readingOf(d, id, chapter.id),
    pct: textbookPct(d, id, chapter.id),
    prefs: prefsOf(d, id),
    board: boardLabel(d, id),
    hasNotes: !!notesFor(d, chapter.id),
    nb: neighbours(d, id, chapter),
    weakTopic: chapter.topics.map((t) => ({ t, m: d.mastery.find((m) => m.studentId === id && m.topicId === t.id)?.value ?? null })).sort((a, b) => (a.m ?? -1) - (b.m ?? -1))[0]?.t,
    locked: isLocked(d, id),
  }
}

/** ST-09 Textbook reader: the chapter as the book, section by section, with contents and reading progress. */
export default function TextbookPage() {
  const user = useUser()
  const { subject, chapter: chapterId } = useParams()
  const chapter = useDb((d) => studentChapter(d, user.id, chapterId), [user.id, chapterId])
  usePageMeta({ title: chapter ? `${chapter.name}: textbook` : 'Textbook', back: chapter ? paths.chapter(chapter) : paths.learn, hideDesktopTitle: !!chapter })

  if (!chapter) return <LearnNotFound />
  if (chapter.subject !== subject) return <Navigate to={paths.textbook(chapter)} replace />
  return <Reader key={chapter.id} chapter={chapter} />
}

type R = ReturnType<typeof readerData>

function Reader({ chapter }: { chapter: Chapter }) {
  const user = useUser()
  const r = useDb((d) => readerData(d, user.id, chapter), [user.id, chapter])
  const [params, setParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [tocOpen, setTocOpen] = useState(false)
  const visit = useVisit()
  const topRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const resumed = useRef(false)

  const fromUrl = params.get('section')
  const saved = r.reading?.sectionId
  const current = r.sections.find((s) => s.id === fromUrl) ?? r.sections.find((s) => s.id === saved) ?? r.sections[0]
  const idx = current ? r.sections.indexOf(current) : -1
  const readSet = new Set(r.reading?.readSections ?? [])

  // The book loads like a page of content (spec: Loading state).
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 350)
    return () => clearTimeout(t)
  }, [])

  // Resume where the student stopped (spec: resume position).
  useEffect(() => {
    if (loading || resumed.current || !current || r.locked) return
    resumed.current = true
    if (!fromUrl && saved && idx > 0) {
      toast(`Picked up at ${current.title}`, {
        description: 'This is where you stopped last time.',
        action: { label: 'Start from the beginning', onClick: () => go(r.sections[0].id) },
      })
    }
    saveReading(user.id, chapter, { sectionId: current.id, visitId: visit.id, minutes: visit.minutes() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  // A section counts as read when its last line has been on screen.
  useEffect(() => {
    if (loading || !current || r.locked || readSet.has(current.id) || !endRef.current) return
    const el = endRef.current
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          saveReading(user.id, chapter, { sectionId: current.id, read: current.id, visitId: visit.id, minutes: visit.minutes() })
        }
      },
      { threshold: 1 },
    )
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, current?.id, r.locked])

  function go(sectionId: string) {
    const next = new URLSearchParams(params)
    next.set('section', sectionId)
    setParams(next)
    setTocOpen(false)
    saveReading(user.id, chapter, { sectionId, visitId: visit.id, minutes: visit.minutes() })
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }))
  }

  function markAllRead() {
    if (!current) return
    saveReading(user.id, chapter, { sectionId: current.id, markAll: true, visitId: visit.id, minutes: visit.minutes() })
    toast.success('Chapter marked as read', { description: 'Next, try the short notes or practise a topic.' })
  }

  if (!r.sections.length) return <NoBookYet chapter={chapter} r={r} />
  if (loading) return <ReaderSkeleton />

  const body = (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
      <aside className="hidden lg:block" aria-label="Contents">
        <div className="sticky top-36 max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-card border border-line bg-card p-3 shadow-card">
          <p className="px-2 pb-2 pt-1 text-caption font-bold uppercase tracking-wide text-ink-3">Contents</p>
          <Toc sections={r.sections} current={current!.id} read={readSet} onPick={go} />
          <ChapterLinks r={r} className="mt-3 border-t border-line pt-3" />
        </div>
      </aside>

      <article aria-labelledby="section-title" className="min-w-0">
        <Card padded={false} className="px-5 py-7 sm:px-10 sm:py-10">
          <header className="border-b border-line pb-5">
            <p className="flex flex-wrap items-center gap-2 text-caption font-semibold uppercase tracking-wide text-ink-3">
              {SUBJECT_NAME[chapter.subject]} · Class {chapter.classLevel} · {chapterNo(chapter)}
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-primary-700">{chapter.name}</p>
            <h1 id="section-title" className="t-h2 mt-3 text-ink">
              {current!.title}
            </h1>
            <p className="mt-1 text-sm text-ink-3">
              Section {idx + 1} of {r.sections.length}
              {readSet.has(current!.id) && (
                <span className="ml-2 inline-flex items-center gap-1 font-semibold text-success-text">
                  <Check className="size-3.5" aria-hidden /> Read
                </span>
              )}
            </p>
          </header>

          <div className={cn('mx-auto max-w-[68ch] pt-2 text-ink', FONT[r.prefs.fontSize].cls)}>
            {current!.blocks.map((b, i) => (
              <Block key={i} b={b} />
            ))}
            <div ref={endRef} aria-hidden className="h-px" />
          </div>

          <SectionNav r={r} idx={idx} onGo={go} />
        </Card>

        {idx === r.sections.length - 1 && <EndOfChapter chapter={chapter} r={r} onMark={markAllRead} />}
        <ChapterLinks r={r} className="mt-6 lg:hidden" />
      </article>
    </div>
  )

  return (
    <div className="space-y-5">
      <div ref={topRef} className="scroll-mt-32" />
      <ReaderBar chapter={chapter} r={r} onContents={() => setTocOpen(true)} />
      {r.locked ? (
        <Locked locked>
          <div className="max-h-[620px] overflow-hidden">{body}</div>
        </Locked>
      ) : (
        body
      )}
      <Modal open={tocOpen} onOpenChange={setTocOpen} title="Contents" description={`${chapterNo(chapter)} · ${chapter.name}`}>
        <div className="pb-4">
          <Toc sections={r.sections} current={current!.id} read={readSet} onPick={go} />
        </div>
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------------------ toolbar */

function ReaderBar({ chapter, r, onContents }: { chapter: Chapter; r: R; onContents: () => void }) {
  const user = useUser()
  return (
    <div className="sticky top-14 z-20 -mx-4 border-b border-line bg-page/90 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:top-16 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 shrink-0 text-primary-600" aria-hidden />
            <p className="truncate text-sm font-semibold text-ink">
              <span className="hidden sm:inline">{r.board === 'NCERT' ? 'NCERT' : 'Maharashtra Board'} textbook · </span>
              {chapter.name}
            </p>
            <BoardBadge board={r.board} className="hidden xl:inline-flex" />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <ProgressBar value={r.pct} size="xs" tone={r.pct >= 100 ? 'success' : 'primary'} className="max-w-xs" label="Chapter read" />
            <span className="tabular shrink-0 text-caption font-semibold text-ink-3">{r.pct}% read</span>
          </div>
        </div>
        <div role="group" aria-label="Text size" className="flex shrink-0 items-center rounded-xl border border-line bg-card p-0.5">
          {([0, 1, 2] as ReaderFontSize[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={r.prefs.fontSize === s}
              aria-label={FONT[s].label}
              title={FONT[s].label}
              onClick={() => setPrefs(user.id, { fontSize: s })}
              className={cn(
                'flex size-9 items-center justify-center rounded-[10px] font-display font-semibold transition-colors',
                s === 0 ? 'text-[13px]' : s === 1 ? 'text-[16px]' : 'text-[19px]',
                r.prefs.fontSize === s ? 'bg-primary-600 text-white' : 'text-ink-2 hover:bg-gray-100',
              )}
            >
              A
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" leftIcon={<ListTree />} onClick={onContents} className="lg:hidden" aria-label="Contents">
          <span className="hidden sm:inline">Contents</span>
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ contents */

function Toc({ sections, current, read, onPick }: { sections: TextbookSection[]; current: string; read: Set<string>; onPick: (id: string) => void }) {
  return (
    <ol className="space-y-0.5">
      {sections.map((s, i) => {
        const isCur = s.id === current
        const isRead = read.has(s.id)
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onPick(s.id)}
              aria-current={isCur ? 'location' : undefined}
              className={cn('flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors', isCur ? 'bg-primary-50 font-semibold text-primary-800' : 'text-ink-2 hover:bg-gray-50 hover:text-ink')}
            >
              <span
                className={cn(
                  'tabular flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-bold',
                  isRead ? 'bg-success text-white' : isCur ? 'bg-primary-600 text-white' : 'border border-line-strong text-ink-3',
                )}
                aria-hidden
              >
                {isRead ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 leading-snug">{s.title}</span>
              <span className="sr-only">{isRead ? '(read)' : '(not read yet)'}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------------------------------------------ blocks */

function Block({ b }: { b: TextbookBlock }) {
  switch (b.type) {
    case 'h':
      return <h2 className="mt-9 font-display text-[1.2em] font-semibold leading-snug text-ink">{b.text}</h2>
    case 'p':
      return <RichText text={b.text} className="mt-5 text-ink/90" />
    case 'formula':
      return (
        <div className="my-6 rounded-2xl bg-gray-50 px-4 ring-1 ring-line">
          <Tex block className="text-[1.05em]">
            {b.tex}
          </Tex>
        </div>
      )
    case 'example':
      return (
        <aside className="my-7 rounded-2xl border border-primary-100 bg-primary-50/50 p-4 sm:p-5">
          <p className="flex items-center gap-2 text-[0.8em] font-bold uppercase tracking-wide text-primary-700">
            <Lightbulb className="size-4" aria-hidden /> {b.title}
          </p>
          <RichText text={b.text} className="mt-2 text-ink" />
        </aside>
      )
    case 'figure':
      return (
        <figure className="my-7">
          <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-[radial-gradient(circle,var(--color-gray-200)_1px,transparent_1px)] bg-[length:16px_16px] text-ink-3">
            <Shapes className="size-8" aria-hidden />
            <span className="text-caption font-semibold">Figure</span>
          </div>
          <figcaption className="mt-2 text-center text-[0.85em] italic text-ink-3">{b.caption}</figcaption>
        </figure>
      )
  }
}

/* ------------------------------------------------------------------ section nav and end of chapter */

function SectionNav({ r, idx, onGo }: { r: R; idx: number; onGo: (id: string) => void }) {
  const prev = idx > 0 ? r.sections[idx - 1] : null
  const next = idx < r.sections.length - 1 ? r.sections[idx + 1] : null
  return (
    <nav aria-label="Sections" className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
      {prev ? (
        <button type="button" onClick={() => onGo(prev.id)} className="group flex min-h-14 items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left hover:border-primary-200 hover:bg-primary-50/40">
          <ChevronLeft className="size-5 shrink-0 text-ink-3 group-hover:text-primary-700" aria-hidden />
          <span className="min-w-0">
            <span className="block text-caption font-semibold text-ink-3">Previous section</span>
            <span className="block truncate text-sm font-semibold text-ink">{prev.title}</span>
          </span>
        </button>
      ) : (
        <span className="hidden sm:block" />
      )}
      {next && (
        <button type="button" onClick={() => onGo(next.id)} className="group flex min-h-14 items-center justify-end gap-3 rounded-2xl bg-primary-600 px-4 py-3 text-right text-white shadow-[0_4px_12px_rgb(109_29_249/0.2)] hover:bg-primary-700">
          <span className="min-w-0">
            <span className="block text-caption font-semibold text-white/75">Next section</span>
            <span className="block truncate text-sm font-semibold">{next.title}</span>
          </span>
          <ChevronRight className="size-5 shrink-0" aria-hidden />
        </button>
      )}
    </nav>
  )
}

function EndOfChapter({ chapter, r, onMark }: { chapter: Chapter; r: R; onMark: () => void }) {
  const done = r.pct >= 100
  return (
    <section aria-labelledby="end-title" className="mt-6 rounded-3xl border border-line bg-brand-soft p-5 shadow-card sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl', done ? 'bg-success text-white' : 'bg-primary-600 text-white')} aria-hidden>
          <CheckCircle2 className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="end-title" className="t-h3 text-ink">
            End of {chapterNo(chapter).toLowerCase()}
          </h2>
          <p className="mt-0.5 text-ink-2">{done ? 'You have read the whole chapter. Lock it in with notes and practice.' : 'Finished reading? Mark the chapter as read, then lock it in with practice.'}</p>
        </div>
        {done ? (
          <span className="inline-flex h-11 items-center gap-2 self-start rounded-button bg-success-subtle px-4 font-semibold text-success-text sm:self-center" role="status">
            <Check className="size-5" aria-hidden /> Marked as read
          </span>
        ) : (
          <Button onClick={onMark} leftIcon={<Check />} className="self-start sm:self-center">
            Mark chapter as read
          </Button>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
        {r.hasNotes && (
          <Link to={paths.notes(chapter)} className={buttonClasses('secondary', 'sm')}>
            <PenLine aria-hidden /> Short notes
          </Link>
        )}
        <Link to={paths.video(chapter)} className={buttonClasses('secondary', 'sm')}>
          <PlayCircle aria-hidden /> Video lecture
        </Link>
        {r.weakTopic && (
          <Link to={paths.practice(r.weakTopic.id)} className={buttonClasses('secondary', 'sm')}>
            <Flag aria-hidden /> Practise {r.weakTopic.name}
          </Link>
        )}
      </div>
    </section>
  )
}

function ChapterLinks({ r, className }: { r: R; className?: string }) {
  if (!r.nb.prev && !r.nb.next) return null
  return (
    <nav aria-label="Other chapters" className={cn('space-y-1', className)}>
      {r.nb.prev && (
        <Link to={paths.textbook(r.nb.prev)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-ink-2 hover:bg-gray-50 hover:text-ink">
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block text-caption text-ink-3">Previous chapter</span>
            <span className="block truncate font-semibold">{r.nb.prev.name}</span>
          </span>
        </Link>
      )}
      {r.nb.next && (
        <Link to={paths.textbook(r.nb.next)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-ink-2 hover:bg-gray-50 hover:text-ink">
          <ArrowRight className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block text-caption text-ink-3">Next chapter</span>
            <span className="block truncate font-semibold">{r.nb.next.name}</span>
          </span>
        </Link>
      )}
    </nav>
  )
}

/* ------------------------------------------------------------------ states */

function NoBookYet({ chapter, r }: { chapter: Chapter; r: R }) {
  const book = r.board === 'NCERT' ? 'NCERT' : 'Maharashtra Board'
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-semibold text-ink-3">
          {SUBJECT_NAME[chapter.subject]} · Class {chapter.classLevel} · {chapterNo(chapter)}
        </p>
        <h1 className="t-h1 mt-0.5 text-ink">{chapter.name}</h1>
        <BoardBadge board={r.board} className="mt-2" />
      </header>
      <Locked locked={r.locked}>
        <Card>
          <EmptyState
            icon={<BookOpen />}
            title="The book text for this chapter is being entered"
            body={`Our team is typing in the ${book} text for ${chapter.name}, section by section. Meanwhile, the short notes cover the key ideas and formulas.`}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {r.hasNotes && (
                  <Link to={paths.notes(chapter)} className={buttonClasses('primary', 'md')}>
                    <PenLine aria-hidden /> Read the short notes
                  </Link>
                )}
                <Link to={paths.video(chapter)} className={buttonClasses(r.hasNotes ? 'secondary' : 'primary', 'md')}>
                  <PlayCircle aria-hidden /> Watch the lecture
                </Link>
              </div>
            }
          />
        </Card>
      </Locked>
      <ChapterLinks r={r} className="grid gap-1 sm:grid-cols-2" />
    </div>
  )
}

function ReaderSkeleton() {
  return (
    <div className="space-y-5" aria-busy aria-label="Loading the chapter">
      <Skeleton className="h-12 w-full rounded-xl" />
      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="hidden space-y-2 rounded-card border border-line bg-card p-4 lg:block">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="rounded-card border border-line bg-card px-5 py-8 sm:px-10">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-3 h-8 w-2/3" />
          <div className="mt-8 space-y-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className={cn('h-4', i % 3 === 2 ? 'w-4/5' : 'w-full')} />
            ))}
          </div>
          <Skeleton className="mt-6 h-16 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}
