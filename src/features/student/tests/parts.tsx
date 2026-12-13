import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Atom, BookOpen, FileQuestion, FlaskConical, Layers, Leaf, Sigma } from 'lucide-react'
import type { SubjectId, TestDef } from '@/data/types'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { signed } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'

/* ------------------------------------------------------------------ subject mark */

const SUBJECT_ICON: Record<SubjectId | 'combined' | 'chapter', typeof Atom> = {
  physics: Atom,
  chemistry: FlaskConical,
  maths: Sigma,
  biology: Leaf,
  combined: Layers,
  chapter: BookOpen,
}

/** Square icon in the subject's chart colour (the same colour as in every chart). */
export function SubjectMark({ subject, size = 'md', className }: { subject: SubjectId | 'combined' | 'chapter'; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const Icon = SUBJECT_ICON[subject]
  const color = subject === 'chapter' ? SUBJECT_COLOR.combined : SUBJECT_COLOR[subject]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl',
        size === 'sm' && 'size-8 [&_svg]:size-4',
        size === 'md' && 'size-10 [&_svg]:size-5',
        size === 'lg' && 'size-12 rounded-2xl [&_svg]:size-6',
        className,
      )}
      style={{ color, backgroundColor: `${color}14` }}
      aria-hidden
    >
      <Icon />
    </span>
  )
}

export function testMarkOf(t: TestDef): SubjectId | 'combined' | 'chapter' {
  if (t.kind === 'combined') return 'combined'
  return t.subject ?? 'chapter'
}

/* ------------------------------------------------------------------ score change */

/** "▲ +9" / "▼ −3" / "• Same", with words for screen readers. */
export function ScoreChange({ change, className, onDark, suffix = ' marks from last week' }: { change: number | null | undefined; className?: string; onDark?: boolean; suffix?: string }) {
  if (change == null) return <span className={cn('text-caption font-semibold', onDark ? 'text-white/70' : 'text-ink-3', className)}>First test</span>
  const up = change > 0
  const down = change < 0
  return (
    <span
      className={cn(
        'tabular inline-flex items-center gap-1 text-caption font-semibold',
        onDark ? (up ? 'text-gold-300' : down ? 'text-white/80' : 'text-white/70') : up ? 'text-success-text' : down ? 'text-danger-text' : 'text-ink-3',
        className,
      )}
    >
      <span aria-hidden>{up ? '▲' : down ? '▼' : '•'}</span>
      {change === 0 ? 'Same' : signed(change)}
      <span className="sr-only">{suffix}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ not found */

export function TestNotFound({ title = 'We could not find this test', body = 'It may have been removed, or the link is not complete.', fullScreen }: { title?: string; body?: ReactNode; fullScreen?: boolean }) {
  const box = (
    <EmptyState
      icon={<FileQuestion />}
      title={title}
      body={body}
      action={
        <Link to={paths.tests} className={buttonClasses('primary', 'md')}>
          Go to tests
        </Link>
      }
    />
  )
  if (!fullScreen) return box
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-page p-4">
      <div className="w-full max-w-md rounded-3xl border border-line bg-card shadow-card">{box}</div>
    </main>
  )
}

/* ------------------------------------------------------------------ full-screen loader */

/** Shown while a full-screen page's code loads (no app shell around it). */
export function FullScreenSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-page" aria-busy aria-label="Loading">
      <div className="flex h-16 items-center gap-3 border-b border-line bg-card px-4 lg:px-6">
        <Skeleton className="size-9 rounded-xl" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="ml-auto h-9 w-24 rounded-[10px]" />
      </div>
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 lg:p-8">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  )
}
