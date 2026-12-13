import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ArrowRight, BookOpen, ChevronRight, Flag, PenLine, PlayCircle, Sparkles } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, type Chapter, type ChapterProgress } from '@/data/types'
import { avgMastery, chapterMastery, chapterStatus, chaptersOfStudent, isLocked, masteryMap, studentOf, subjectsOfStudent } from '@/data/services/students'
import { Card } from '@/components/ui/card'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { MasteryBadge, MasteryRing } from '@/components/common/mastery'
import { Locked } from '@/components/common/status'
import { formatClock, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { searchSyllabus, textbookPct } from './data'
import { BoardBadge, Highlight, SubjectIcon } from './parts'

/* ------------------------------------------------------------------ data */

function subjectsData(d: DB, id: string) {
  const s = studentOf(d, id)
  const map = masteryMap(d, id)
  const chapters = chaptersOfStudent(d, id)
  const progress = new Map(d.progress.filter((p) => p.studentId === id).map((p) => [p.chapterId, p]))

  const subjects = subjectsOfStudent(d, id).map((subject) => {
    const chs = chapters.filter((c) => c.subject === subject)
    const rows = chs.map((c) => ({ c, st: chapterStatus(d, id, c, map), opened: progress.get(c.id)?.lastOpened?.at ?? '' }))
    const done = rows.filter((r) => r.st === 'done').length
    const inProgress = rows.filter((r) => r.st === 'in_progress').length
    const topicValues = chs.flatMap((c) => c.topics.map((t) => map.get(t.id)?.value))
    const started = rows.filter((r) => r.st === 'in_progress').sort((a, b) => b.opened.localeCompare(a.opened))
    const next = started[0]?.c ?? rows.find((r) => r.st === 'not_started')?.c ?? null
    return {
      subject,
      total: chs.length,
      done,
      inProgress,
      mastery: avgMastery(topicValues),
      topicsStarted: topicValues.filter((v) => v != null).length,
      topics: topicValues.length,
      next,
      nextStarted: !!started[0],
      classes: [...new Set(chs.map((c) => c.classLevel))].sort(),
    }
  })

  const last = d.progress
    .filter((p): p is ChapterProgress & { lastOpened: NonNullable<ChapterProgress['lastOpened']> } => p.studentId === id && !!p.lastOpened)
    .sort((a, b) => b.lastOpened.at.localeCompare(a.lastOpened.at))
    .map((p) => ({ p, chapter: chapters.find((c) => c.id === p.chapterId) }))
    .find((x) => x.chapter)

  return {
    s,
    board: EXAM_META[s.exam].board,
    examName: EXAM_META[s.exam].name,
    subjects,
    last: last ? { p: last.p, chapter: last.chapter as Chapter, read: textbookPct(d, id, last.p.chapterId) } : null,
    locked: isLocked(d, id),
    map,
  }
}

/* ------------------------------------------------------------------ page */

/** ST-06 Subjects: one card per subject, search across chapters and topics, continue where you left off. */
export default function SubjectsPage() {
  const user = useUser()
  usePageMeta({ title: 'Learn', hideDesktopTitle: true })
  const v = useDb((d) => subjectsData(d, user.id), [user.id])
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  const wantsFocus = params.get('search') === '1'

  // Home and the header link here with ?search=1: put the cursor in the search box.
  useEffect(() => {
    if (wantsFocus) inputRef.current?.focus()
  }, [wantsFocus, location.key])

  function onQuery(q: string) {
    setQuery(q)
    const next = new URLSearchParams(params)
    if (q) next.set('q', q)
    else next.delete('q')
    next.delete('search')
    setParams(next, { replace: true })
  }

  const searching = query.trim().length > 0

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-3">
            Class {v.s.classLevel} · {v.examName}
          </p>
          <h1 className="t-h1 mt-0.5 text-ink">Learn</h1>
          <p className="mt-1 max-w-xl text-ink-2">Every chapter has the book, short notes, a video lecture, practice and a chapter test.</p>
        </div>
        <BoardBadge board={v.board} className="h-8 px-3 text-sm" />
      </header>

      <div role="search" className="max-w-2xl">
        <label htmlFor="learn-search" className="sr-only">
          Search chapters and topics
        </label>
        <SearchInput
          id="learn-search"
          ref={inputRef}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onQuery('')}
          placeholder="Search chapters and topics, e.g. Kirchhoff"
          autoComplete="off"
          className="[&_input]:h-12 [&_input]:bg-card [&_input]:shadow-card"
        />
      </div>

      {searching ? (
        <SearchResults query={query} onClear={() => onQuery('')} locked={v.locked} />
      ) : (
        <Locked locked={v.locked}>
          <div className="space-y-6">
            {v.last && <ContinueCard last={v.last} />}
            <section aria-labelledby="subjects-title">
              <h2 id="subjects-title" className="t-h3 mb-3 text-ink">
                Your subjects
              </h2>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {v.subjects.map((x) => (
                  <li key={x.subject}>
                    <SubjectCard x={x} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </Locked>
      )}
    </div>
  )
}

type V = ReturnType<typeof subjectsData>

/* ------------------------------------------------------------------ subject card */

function SubjectCard({ x }: { x: V['subjects'][number] }) {
  const notStarted = x.total - x.done - x.inProgress
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-card p-5 shadow-card transition-[box-shadow,border-color] hover:border-primary-200 hover:shadow-raised">
      <div className="flex items-start gap-3">
        <SubjectIcon subject={x.subject} />
        <div className="min-w-0 flex-1">
          <h3 className="t-h3 text-ink">
            <Link to={paths.subject(x.subject)} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-primary-600">
              {SUBJECT_NAME[x.subject]}
            </Link>
          </h3>
          <p className="text-caption text-ink-3">
            {x.total} chapters · Class {x.classes.join(' and ')}
          </p>
        </div>
        <MasteryRing value={x.mastery} size={56} stroke={5} />
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm text-ink-2">
            <span className="tabular font-display text-xl font-semibold text-ink">{x.done}</span>
            <span className="tabular"> of {x.total}</span> chapters done
          </p>
          <MasteryBadge value={x.mastery} />
        </div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`${x.done} done, ${x.inProgress} in progress, ${notStarted} not started`}>
          <span className="h-full bg-success" style={{ width: `${(x.done / Math.max(1, x.total)) * 100}%` }} />
          <span className="h-full bg-primary-300" style={{ width: `${(x.inProgress / Math.max(1, x.total)) * 100}%` }} />
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-3">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-success" aria-hidden /> {x.done} done
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-primary-300" aria-hidden /> {x.inProgress} in progress
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-gray-200" aria-hidden /> {notStarted} not started
          </span>
        </p>
      </div>

      <div className="mt-auto pt-4">
        {x.next ? (
          <Link
            to={paths.chapter(x.next)}
            className="relative z-10 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-sm transition-colors hover:bg-primary-50"
          >
            <span className="shrink-0 font-semibold text-ink-3">{x.nextStarted ? 'Continue:' : 'Next:'}</span>
            <span className="min-w-0 flex-1 truncate font-semibold text-ink">{x.next.name}</span>
            <ArrowRight className="size-4 shrink-0 text-primary-700" aria-hidden />
          </Link>
        ) : (
          <p className="flex items-center gap-2 rounded-xl bg-success-subtle px-3 py-2.5 text-sm font-semibold text-success-text">
            <Sparkles className="size-4" aria-hidden /> Every chapter done. Keep practising.
          </p>
        )}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ continue */

const KIND = {
  textbook: { icon: BookOpen, label: 'Textbook', to: paths.textbook, verb: 'Continue reading' },
  notes: { icon: PenLine, label: 'Notes', to: paths.notes, verb: 'Open notes' },
  video: { icon: PlayCircle, label: 'Video lecture', to: paths.video, verb: 'Resume video' },
} as const

function ContinueCard({ last }: { last: NonNullable<V['last']> }) {
  const k = KIND[last.p.lastOpened!.kind]
  const kind = last.p.lastOpened!.kind
  const pct = kind === 'textbook' ? last.read : kind === 'video' ? last.p.videoWatched : last.p.notesRead ? 100 : 0
  const detail =
    kind === 'textbook' ? `${last.read}% read` : kind === 'video' ? (last.p.videoPosition > 0 ? `Stopped at ${formatClock(last.p.videoPosition)}` : `${last.p.videoWatched}% watched`) : last.p.notesRead ? 'Read' : 'Not finished'
  return (
    <section aria-labelledby="continue-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 right-32 size-56 rounded-full bg-gold-500/20 blur-3xl" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
          <k.icon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white/75">
            Pick up where you left off · {formatRelative(last.p.lastOpened!.at)}
          </p>
          <h2 id="continue-title" className="mt-0.5 truncate font-display text-xl font-semibold sm:text-2xl">
            {last.chapter.name}
          </h2>
          <p className="mt-0.5 text-sm text-white/80">
            {SUBJECT_NAME[last.chapter.subject]} · {k.label} · {detail}
          </p>
          <ProgressBar value={pct} tone="accent" size="xs" className="mt-3 max-w-sm bg-white/20" label={`${pct}% done`} />
        </div>
        <Link to={k.to(last.chapter)} className={cn(buttonClasses('inverse', 'md'), 'self-start sm:self-center')}>
          {k.verb} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ search */

function SearchResults({ query, onClear, locked }: { query: string; onClear: () => void; locked: boolean }) {
  const user = useUser()
  const r = useDb((d) => {
    const res = searchSyllabus(d, user.id, query)
    const map = masteryMap(d, user.id)
    return {
      chapters: res.chapters.slice(0, 12).map((c) => ({ c, m: chapterMastery(c, map) })),
      topics: res.topics.slice(0, 20).map((t) => ({ ...t, m: map.get(t.topic.id)?.value ?? null })),
      totalChapters: res.chapters.length,
      totalTopics: res.topics.length,
    }
  }, [user.id, query])

  const none = !r.chapters.length && !r.topics.length
  return (
    <div aria-live="polite">
      {none ? (
        <Card>
          <EmptyState
            icon={<BookOpen />}
            title={`Nothing matches “${query.trim()}”`}
            body="Try a shorter word or check the spelling. Search looks at chapter and topic names in your syllabus."
            action={
              <button type="button" onClick={onClear} className={buttonClasses('secondary', 'md')}>
                Clear search
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card padded={false} className="self-start">
            <h2 className="t-h3 px-5 pt-5 text-ink">
              Chapters <span className="tabular text-base font-medium text-ink-3">({r.totalChapters})</span>
            </h2>
            {r.chapters.length ? (
              <ul className="mt-2 divide-y divide-line">
                {r.chapters.map(({ c, m }) => (
                  <li key={c.id}>
                    <Link to={paths.chapter(c)} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50">
                      <SubjectIcon subject={c.subject} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">
                          <Highlight text={c.name} query={query} />
                        </span>
                        <span className="block truncate text-caption text-ink-3">
                          {SUBJECT_NAME[c.subject]} · Class {c.classLevel} · {c.weightage} marks
                        </span>
                      </span>
                      <MasteryBadge value={m} className="hidden sm:inline-flex" />
                      <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 pt-2 text-sm text-ink-3">No chapter names match. See the topics.</p>
            )}
          </Card>

          <Card padded={false} className="self-start">
            <h2 className="t-h3 px-5 pt-5 text-ink">
              Topics <span className="tabular text-base font-medium text-ink-3">({r.totalTopics})</span>
            </h2>
            {r.topics.length ? (
              <ul className="mt-2 divide-y divide-line">
                {r.topics.map(({ topic, chapter, m }) => (
                  <li key={topic.id} className="flex items-center gap-3 px-5 py-3">
                    <Link to={paths.chapter(chapter)} className="min-w-0 flex-1 rounded-md hover:underline">
                      <span className="block truncate font-semibold text-ink">
                        <Highlight text={topic.name} query={query} />
                      </span>
                      <span className="block truncate text-caption text-ink-3">
                        {SUBJECT_NAME[chapter.subject]} · {chapter.name}
                      </span>
                    </Link>
                    <MasteryBadge value={m} className="hidden sm:inline-flex" />
                    {!locked && (
                      <Link
                        to={paths.practice(topic.id)}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                        aria-label={`Practise ${topic.name}`}
                      >
                        <Flag className="size-4" aria-hidden /> Practise
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 pt-2 text-sm text-ink-3">No topic names match.</p>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
