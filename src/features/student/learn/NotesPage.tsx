import { useEffect, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { BookOpen, Check, CheckCircle2, Flag, Lightbulb, ListOrdered, PenLine, PlayCircle, Sigma } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type Chapter, type NoteContent } from '@/data/types'
import { isLocked, masteryMap } from '@/data/services/students'
import { Card } from '@/components/ui/card'
import { AiBadge, Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { MasteryBadge } from '@/components/common/mastery'
import { RichText, Tex } from '@/components/common/tex'
import { Locked } from '@/components/common/status'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { boardLabel, chapterNo, markNotesRead, notesFor, progressOf, sectionsFor, studentChapter, touchNotes } from './data'
import { BoardBadge, LearnNotFound, ReportButton, useVisit } from './parts'

function notesData(d: DB, id: string, chapter: Chapter) {
  const map = masteryMap(d, id)
  return {
    note: notesFor(d, chapter.id),
    read: !!progressOf(d, id, chapter.id)?.notesRead,
    topics: chapter.topics.map((t) => ({ t, m: map.get(t.id)?.value ?? null })),
    weakest: [...chapter.topics].sort((a, b) => (map.get(a.id)?.value ?? -1) - (map.get(b.id)?.value ?? -1))[0],
    hasBook: sectionsFor(d, chapter.id).length > 0,
    board: boardLabel(d, id),
    locked: isLocked(d, id),
  }
}

/** ST-10 Notes: key ideas, formulas and a solved example; mark as read, practise, report a problem. */
export default function NotesPage() {
  const user = useUser()
  const { subject, chapter: chapterId } = useParams()
  const chapter = useDb((d) => studentChapter(d, user.id, chapterId), [user.id, chapterId])
  usePageMeta({ title: chapter ? `${chapter.name}: notes` : 'Notes', back: chapter ? paths.chapter(chapter) : paths.learn, hideDesktopTitle: !!chapter })

  if (!chapter) return <LearnNotFound />
  if (chapter.subject !== subject) return <Navigate to={paths.notes(chapter)} replace />
  return <Notes key={chapter.id} chapter={chapter} />
}

type N = ReturnType<typeof notesData>

function Notes({ chapter }: { chapter: Chapter }) {
  const user = useUser()
  const n = useDb((d) => notesData(d, user.id, chapter), [user.id, chapter])
  const visit = useVisit()

  // Remember the visit for "Continue learning".
  useEffect(() => {
    if (n.note && !n.locked) touchNotes(user.id, chapter.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function markRead() {
    markNotesRead(user.id, chapter, visit.minutes())
    toast.success('Notes marked as read', { description: 'Practise a topic now to lock it in.' })
  }

  const header = (
    <header className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-7">
      <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-ink-3">
        <PenLine className="size-4 text-primary-600" aria-hidden /> Short notes
        <span aria-hidden>·</span> {SUBJECT_NAME[chapter.subject]} · Class {chapter.classLevel} · {chapterNo(chapter)}
      </p>
      <h1 className="t-h1 mt-1 text-ink">{chapter.name}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-3">
        {n.note?.ai && <AiBadge />}
        {n.note?.ai && <span>Written with AI and checked by our teachers.</span>}
        {n.note && <span>Updated {formatRelative(n.note.updatedAt)}</span>}
        <BoardBadge board={n.board} />
        {n.read ? (
          <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>
            Read
          </Badge>
        ) : (
          n.note && <Badge tone="neutral">Not read yet</Badge>
        )}
      </div>
      {n.note && !n.locked && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <ReadButton read={n.read} onRead={markRead} />
          {n.weakest && (
            <Link to={paths.practice(n.weakest.id)} className={buttonClasses('secondary', 'md')}>
              <Flag aria-hidden /> Practise this
            </Link>
          )}
          <ReportButton
            className="sm:ml-auto"
            target={{ studentId: user.id, kind: 'note', itemId: n.note.chapterId, chapterId: n.note.chapterId, preview: `Notes: ${chapter.name}` }}
          />
        </div>
      )}
    </header>
  )

  if (!n.note) {
    return (
      <div className="space-y-6">
        {header}
        <Locked locked={n.locked}>
          <Card>
            <EmptyState
              icon={<PenLine />}
              title="Short notes for this chapter are being written"
              body="Our teachers are writing the key ideas, formulas and a solved example. Until then, read the book or watch the lecture."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {n.hasBook && (
                    <Link to={paths.textbook(chapter)} className={buttonClasses('primary', 'md')}>
                      <BookOpen aria-hidden /> Read the textbook
                    </Link>
                  )}
                  <Link to={paths.video(chapter)} className={buttonClasses(n.hasBook ? 'secondary' : 'primary', 'md')}>
                    <PlayCircle aria-hidden /> Watch the lecture
                  </Link>
                </div>
              }
            />
          </Card>
        </Locked>
      </div>
    )
  }

  const body = <NotesBody chapter={chapter} n={n} note={n.note} onRead={markRead} />
  return (
    <div className="space-y-6">
      {header}
      {n.locked ? (
        <Locked locked>
          <div className="max-h-[560px] overflow-hidden">{body}</div>
        </Locked>
      ) : (
        body
      )}
    </div>
  )
}

function ReadButton({ read, onRead, className }: { read: boolean; onRead: () => void; className?: string }) {
  if (read) {
    return (
      <span className={cn('inline-flex h-11 items-center gap-2 rounded-button bg-success-subtle px-4 text-[15px] font-semibold text-success-text', className)} role="status">
        <Check className="size-[18px]" aria-hidden /> Marked as read
      </span>
    )
  }
  return (
    <Button onClick={onRead} leftIcon={<Check />} className={className}>
      Mark as read
    </Button>
  )
}

/* ------------------------------------------------------------------ body */

function NotesBody({ chapter, n, note, onRead }: { chapter: Chapter; n: N; note: NoteContent; onRead: () => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        <Card id="key-ideas" className="scroll-mt-24 sm:p-7">
          <SectionHead icon={<Lightbulb />} title="Key ideas" count={note.keyIdeas.length} />
          <ol className="mt-4 space-y-4">
            {note.keyIdeas.map((k, i) => (
              <li key={i} className="flex gap-3">
                <span className="tabular mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-bold text-primary-700" aria-hidden>
                  {i + 1}
                </span>
                <RichText text={k} className="min-w-0 flex-1 text-body-l text-ink" />
              </li>
            ))}
          </ol>
        </Card>

        {note.formulas.length > 0 && (
          <Card id="formulas" className="scroll-mt-24 sm:p-7">
            <SectionHead icon={<Sigma />} title="Formulas" count={note.formulas.length} />
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {note.formulas.map((f, i) => (
                <li key={i} className="rounded-2xl border border-line bg-gray-50/70 px-4 pb-2 pt-3">
                  <p className="text-caption font-bold uppercase tracking-wide text-ink-3">{f.label}</p>
                  <Tex block className="my-1 text-lg">
                    {f.tex}
                  </Tex>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card id="example" className="scroll-mt-24 sm:p-7">
          <SectionHead icon={<ListOrdered />} title="Solved example" />
          <div className="mt-4 rounded-2xl border border-primary-100 bg-primary-50/50 p-4">
            <p className="text-caption font-bold uppercase tracking-wide text-primary-700">Question</p>
            <RichText text={note.example.question} className="mt-1 text-body-l text-ink" />
          </div>
          <ol className="mt-5 space-y-0">
            {note.example.steps.map((s, i) => (
              <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                {i < note.example.steps.length - 1 && <span className="absolute left-[13px] top-8 h-[calc(100%-1.5rem)] w-px bg-line" aria-hidden />}
                <span className="tabular relative flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary-200 bg-card text-caption font-bold text-primary-700">
                  <span className="sr-only">Step </span>
                  {i + 1}
                </span>
                <RichText text={s} className="min-w-0 flex-1 pt-0.5 text-ink" />
              </li>
            ))}
          </ol>
          <div className="mt-5 flex items-start gap-3 rounded-2xl bg-success-subtle/70 p-4">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-text" aria-hidden />
            <div className="min-w-0">
              <p className="text-caption font-bold uppercase tracking-wide text-success-text">Answer</p>
              <RichText text={note.example.answer} className="mt-0.5 font-semibold text-ink" />
            </div>
          </div>
        </Card>

        {!n.read && (
          <Card className="flex flex-col gap-3 bg-brand-soft sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="t-h3 text-ink">Done reading?</h2>
              <p className="text-ink-2">Mark the notes as read. Your parent and mentor see it in your study log.</p>
            </div>
            <ReadButton read={n.read} onRead={onRead} />
          </Card>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="More for this chapter">
        <Card className="hidden lg:block">
          <p className="text-caption font-bold uppercase tracking-wide text-ink-3">On this page</p>
          <ul className="mt-2 space-y-0.5 text-sm">
            {[
              ['key-ideas', 'Key ideas'],
              ...(note.formulas.length ? [['formulas', 'Formulas']] : []),
              ['example', 'Solved example'],
            ].map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-lg px-2 py-1.5 font-medium text-ink-2 hover:bg-gray-50 hover:text-primary-700">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="t-h3 text-ink">Practise this chapter</h2>
          <ul className="mt-2 divide-y divide-line">
            {n.topics.map(({ t, m }) => (
              <li key={t.id} className="flex items-center gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{t.name}</p>
                  <MasteryBadge value={m} className="mt-1" />
                </div>
                <Link to={paths.practice(t.id)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] px-2.5 text-sm font-semibold text-primary-700 hover:bg-primary-50" aria-label={`Practise ${t.name}`}>
                  <Flag className="size-4" aria-hidden /> Practise
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card padded={false} className="divide-y divide-line">
          {n.hasBook && (
            <Link to={paths.textbook(chapter)} className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-ink hover:bg-gray-50">
              <BookOpen className="size-5 text-primary-600" aria-hidden /> Read the full chapter in the book
            </Link>
          )}
          <Link to={paths.video(chapter)} className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-ink hover:bg-gray-50">
            <PlayCircle className="size-5 text-primary-600" aria-hidden /> Watch the video lecture
          </Link>
        </Card>
      </aside>
    </div>
  )
}

function SectionHead({ icon, title, count }: { icon: ReactNode; title: string; count?: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <h2 className="t-h3 text-ink">{title}</h2>
      {count != null && <span className="tabular rounded-full bg-gray-100 px-2 text-caption font-semibold text-ink-2">{count}</span>}
    </div>
  )
}
