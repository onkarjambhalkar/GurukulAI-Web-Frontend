import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Check, ChevronRight, Layers, SearchX, Sparkles, Target } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, type ClassLevel, type SubjectId } from '@/data/types'
import { avgMastery, chapterMastery, chapterStatus, chaptersOfStudent, isLocked, masteryMap, studentOf, subjectsOfStudent, type ChapterStatus } from '@/data/services/students'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { ChipGroup } from '@/components/ui/misc'
import { MasteryBar, MasteryLegend, MasteryRing } from '@/components/common/mastery'
import { Locked } from '@/components/common/status'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { norm } from './data'
import { BoardBadge, ChapterStatusBadge, Highlight, LearnNotFound, STATUS_META, SubjectIcon } from './parts'

type ClassFilter = 'all' | '11' | '12'

function chaptersData(d: DB, id: string, subject: SubjectId) {
  const s = studentOf(d, id)
  const map = masteryMap(d, id)
  const chapters = chaptersOfStudent(d, id).filter((c) => c.subject === subject)
  const rows = chapters.map((c) => ({ c, m: chapterMastery(c, map), st: chapterStatus(d, id, c, map) }))
  return {
    s,
    board: EXAM_META[s.exam].board,
    rows,
    mastery: avgMastery(chapters.flatMap((c) => c.topics.map((t) => map.get(t.id)?.value))),
    done: rows.filter((r) => r.st === 'done').length,
    inProgress: rows.filter((r) => r.st === 'in_progress').length,
    marks: chapters.reduce((x, c) => x + c.weightage, 0),
    locked: isLocked(d, id),
  }
}

/** ST-07 Chapters: chapter list with weightage, mastery and status; Class 11/12 filter and search. */
export default function ChaptersPage() {
  const user = useUser()
  const { subject: raw } = useParams()
  const valid = useDb((d) => subjectsOfStudent(d, user.id), [user.id]).includes(raw as SubjectId)
  const subject = raw as SubjectId
  usePageMeta({ title: valid ? SUBJECT_NAME[subject] : 'Learn', back: paths.learn, hideDesktopTitle: valid })

  if (!valid) return <LearnNotFound title="We could not find that subject" body="It is not one of the subjects in your syllabus." />
  return <ChaptersView subject={subject} />
}

function ChaptersView({ subject }: { subject: SubjectId }) {
  const user = useUser()
  const v = useDb((d) => chaptersData(d, user.id, subject), [user.id, subject])
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const cls = (params.get('class') as ClassFilter) || 'all'

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const classes = useMemo(() => [...new Set(v.rows.map((r) => r.c.classLevel))].sort() as ClassLevel[], [v.rows])
  const q = norm(query.trim())
  const filtered = v.rows.filter((r) => (cls === 'all' || String(r.c.classLevel) === cls) && (!q || norm(r.c.name).includes(q) || r.c.topics.some((t) => norm(t.name).includes(q))))
  const groups = classes.map((level) => ({ level, rows: filtered.filter((r) => r.c.classLevel === level) })).filter((g) => g.rows.length)

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 rounded-3xl border border-line bg-card p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <SubjectIcon subject={subject} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="t-h1 text-ink">{SUBJECT_NAME[subject]}</h1>
              <BoardBadge board={v.board} />
            </div>
            <p className="mt-1 text-ink-2">
              {v.rows.length} chapters for {EXAM_META[v.s.exam].name}. Pick any chapter; the plan suggests where to start.
            </p>
            <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <div className="flex items-center gap-1.5">
                <Check className="size-4 text-success" aria-hidden />
                <dt className="text-ink-3">Done</dt>
                <dd className="tabular font-semibold text-ink">
                  {v.done} of {v.rows.length}
                </dd>
              </div>
              <div className="flex items-center gap-1.5">
                <Layers className="size-4 text-primary-600" aria-hidden />
                <dt className="text-ink-3">In progress</dt>
                <dd className="tabular font-semibold text-ink">{v.inProgress}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <Target className="size-4 text-gold-700" aria-hidden />
                <dt className="text-ink-3">Paper</dt>
                <dd className="tabular font-semibold text-ink">{v.marks} marks</dd>
              </div>
            </dl>
          </div>
        </div>
        <div className="flex items-center gap-3 border-t border-line pt-4 sm:flex-col sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <MasteryRing value={v.mastery} size={72} />
          <p className="text-caption font-semibold text-ink-3 sm:text-center">Average mastery</p>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div role="search" className="sm:w-80">
          <label htmlFor="chapter-search" className="sr-only">
            Search {SUBJECT_NAME[subject]} chapters
          </label>
          <SearchInput
            id="chapter-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setParam('q', e.target.value || null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setQuery('')
                setParam('q', null)
              }
            }}
            placeholder="Search chapters or topics"
            autoComplete="off"
          />
        </div>
        {classes.length > 1 && (
          <ChipGroup<ClassFilter>
            label="Filter by class"
            value={cls}
            onChange={(c) => setParam('class', c === 'all' ? null : c)}
            options={[
              { value: 'all', label: 'All', count: v.rows.length },
              ...classes.map((l) => ({ value: String(l) as ClassFilter, label: `Class ${l}`, count: v.rows.filter((r) => r.c.classLevel === l).length })),
            ]}
          />
        )}
        <MasteryLegend className="sm:ml-auto" />
      </div>

      <Locked locked={v.locked}>
        {groups.length ? (
          <div className="space-y-6" aria-live="polite">
            {groups.map((g) => (
              <section key={g.level} aria-labelledby={`class-${g.level}`}>
                <h2 id={`class-${g.level}`} className="mb-2 flex items-baseline gap-2 text-sm font-bold uppercase tracking-wide text-ink-3">
                  Class {g.level}
                  <span className="tabular font-semibold normal-case tracking-normal">
                    {g.rows.length} {g.rows.length === 1 ? 'chapter' : 'chapters'}
                  </span>
                </h2>
                <Card padded={false}>
                  <ul className="divide-y divide-line">
                    {g.rows.map((r) => (
                      <li key={r.c.id}>
                        <ChapterRow c={r.c} m={r.m} st={r.st} query={query} />
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={<SearchX />}
              title={query.trim() ? `No chapters match “${query.trim()}”` : 'No chapters here yet'}
              body={query.trim() ? 'Try another word, or show both classes.' : 'Chapters for this class are being added.'}
              action={
                <button
                  type="button"
                  className={buttonClasses('secondary', 'md')}
                  onClick={() => {
                    setQuery('')
                    setParams(new URLSearchParams(), { replace: true })
                  }}
                >
                  Clear search and filters
                </button>
              }
            />
          </Card>
        )}
      </Locked>
    </div>
  )
}

type Row = ReturnType<typeof chaptersData>['rows'][number]

function ChapterRow({ c, m, st, query }: { c: Row['c']; m: number | null; st: ChapterStatus; query: string }) {
  const q = query.trim().toLowerCase()
  const topicHit = q && !c.name.toLowerCase().includes(q) ? c.topics.find((t) => t.name.toLowerCase().includes(q)) : undefined
  return (
    <Link to={paths.chapter(c)} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 sm:gap-4 sm:px-5">
      <span
        className={cn(
          'tabular flex size-10 shrink-0 items-center justify-center rounded-xl font-display text-base font-semibold',
          st === 'done' ? 'bg-success text-white' : st === 'in_progress' ? 'bg-primary-50 text-primary-700' : 'bg-gray-100 text-ink-2',
        )}
        aria-hidden
      >
        {st === 'done' ? <Check className="size-5" /> : c.order}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-ink group-hover:text-primary-700">
            <span className="sr-only">Chapter {c.order}: </span>
            <Highlight text={c.name} query={query} />
          </span>
          {c.starter && (
            <Badge tone="accent" icon={<Sparkles aria-hidden />}>
              Start here
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block text-caption text-ink-3">
          <span className={cn('font-semibold sm:hidden', st === 'done' ? 'text-success-text' : st === 'in_progress' ? 'text-primary-700' : 'text-ink-3')}>{STATUS_META[st].label} · </span>
          <span className="tabular">{c.weightage} marks</span> · {c.topics.length} topics
          {topicHit && (
            <>
              {' '}
              · Topic: <Highlight text={topicHit.name} query={query} />
            </>
          )}
        </span>
        <MasteryBar value={m} size="xs" className="mt-2 max-w-md md:hidden" />
      </span>
      <MasteryBar value={m} size="xs" className="hidden w-56 md:flex" />
      <ChapterStatusBadge status={st} className="hidden sm:inline-flex sm:w-28 sm:justify-center" />
      <ChevronRight className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  )
}
