import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BookOpen, Check, CheckCircle2, ClipboardCheck, Clock, Flag, PenLine, PlayCircle, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatClock } from '@/lib/format'
import { RichText } from './tex'

/* ------------------------------------------------------------------ Milestone stepper */

/** 30 → 50 → 70 track with the current step highlighted (ST-19, PA-05, ST-20). */
export function MilestoneStepper({ steps = [30, 50, 70], current, reached = [], className, onDark }: { steps?: number[]; current: number; reached?: number[]; className?: string; onDark?: boolean }) {
  return (
    <ol className={cn('flex items-center', className)} aria-label="Milestones">
      {steps.map((s, i) => {
        const done = reached.includes(s) || s < current
        const isCur = s === current
        return (
          <li key={s} className={cn('flex items-center', i < steps.length - 1 && 'flex-1')}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-full border-2 text-caption font-bold tabular',
                  done && 'border-success bg-success text-white',
                  isCur && !done && (onDark ? 'border-gold-500 bg-gold-500 text-navy-950 ring-4 ring-gold-500/25' : 'border-primary-600 bg-primary-600 text-white ring-4 ring-primary-600/15'),
                  !done && !isCur && (onDark ? 'border-white/30 text-white/70' : 'border-line-strong bg-card text-ink-3'),
                )}
                aria-current={isCur ? 'step' : undefined}
              >
                {done ? <Check className="size-4" aria-label="Reached" /> : s}
              </span>
              <span className={cn('whitespace-nowrap text-caption font-semibold', onDark ? 'text-white/80' : isCur ? 'text-primary-700' : 'text-ink-3')}>{s} marks</span>
            </div>
            {i < steps.length - 1 && <span className={cn('mx-2 mb-6 h-0.5 flex-1 rounded-full', done ? 'bg-success' : onDark ? 'bg-white/25' : 'bg-line')} aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------------------------------------------ Task item */

export type TaskType = 'lesson' | 'practice' | 'test' | 'notes' | 'video'

const taskIcon: Record<TaskType, ReactNode> = {
  lesson: <BookOpen />,
  notes: <PenLine />,
  video: <PlayCircle />,
  practice: <Flag />,
  test: <ClipboardCheck />,
}

export interface TaskItemProps {
  title: ReactNode
  meta?: ReactNode
  type: TaskType
  done: boolean
  minutes?: number
  onToggle?: () => void
  startTo?: string
  readOnly?: boolean
  className?: string
}

/** Plan task row: tick box, type icon, title, minutes and Start (ST-05, ST-19). Read-only for parents. */
export function TaskItem({ title, meta, type, done, minutes, onToggle, startTo, readOnly, className }: TaskItemProps) {
  return (
    <div className={cn('flex items-center gap-3 py-3', className)}>
      {readOnly ? (
        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-success text-white' : 'border-2 border-line-strong')} aria-label={done ? 'Done' : 'Not done'}>
          {done && <Check className="size-3.5" />}
        </span>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? 'Mark as not done' : 'Mark as done'}
          onClick={onToggle}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
            done ? 'border-success bg-success text-white' : 'border-line-strong hover:border-primary-600',
          )}
        >
          {done && <Check className="size-3.5" />}
        </button>
      )}
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]', done ? 'bg-gray-100 text-ink-3' : 'bg-primary-50 text-primary-700')} aria-hidden>
        {taskIcon[type]}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn('line-clamp-2 font-semibold leading-snug', done ? 'text-ink-3 line-through decoration-gray-300' : 'text-ink')}>{title}</p>
        {(meta || minutes) && (
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-caption text-ink-3">
            {minutes !== undefined && (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden /> {minutes} min
              </span>
            )}
            {minutes !== undefined && meta && <span aria-hidden>·</span>}
            {meta}
          </p>
        )}
      </div>
      {!readOnly && !done && startTo && (
        <Link to={startTo} className="inline-flex h-9 shrink-0 items-center rounded-[10px] bg-primary-50 px-3 text-sm font-semibold text-primary-700 hover:bg-primary-100">
          Start
        </Link>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Option tile */

export type OptionState = 'default' | 'selected' | 'correct' | 'wrong' | 'disabled' | 'missed'

/** MCQ option (ST-12, ST-16, ST-18): states carry icons and words, never colour alone. */
export function OptionTile({ letter, text, state = 'default', onClick, shortcut }: { letter: string; text: string; state?: OptionState; onClick?: () => void; shortcut?: string }) {
  const interactive = state === 'default' || state === 'selected'
  return (
    <button
      type="button"
      onClick={interactive ? onClick : undefined}
      aria-pressed={state === 'selected'}
      disabled={!interactive && !onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-2xl border-2 bg-card p-3.5 text-left transition-colors sm:p-4',
        state === 'default' && 'border-line hover:border-primary-300 hover:bg-primary-50/40',
        state === 'selected' && 'border-primary-600 bg-primary-50/70',
        state === 'correct' && 'border-success bg-success-subtle/60',
        state === 'missed' && 'border-success border-dashed bg-success-subtle/30',
        state === 'wrong' && 'border-danger bg-danger-subtle/60',
        state === 'disabled' && 'border-line opacity-60',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold',
          state === 'selected' ? 'bg-primary-600 text-white' : state === 'correct' || state === 'missed' ? 'bg-success text-white' : state === 'wrong' ? 'bg-danger text-white' : 'bg-gray-100 text-ink-2',
        )}
        aria-hidden
      >
        {state === 'correct' ? <Check className="size-4" /> : state === 'wrong' ? <XCircle className="size-4" /> : letter}
      </span>
      <RichText as="span" text={text} className="min-w-0 flex-1 pt-1 text-body-l text-ink" />
      {state === 'correct' && <span className="shrink-0 pt-1.5 text-caption font-bold text-success-text">Correct</span>}
      {state === 'missed' && <span className="shrink-0 pt-1.5 text-caption font-bold text-success-text">Correct answer</span>}
      {state === 'wrong' && <span className="shrink-0 pt-1.5 text-caption font-bold text-danger-text">Your answer</span>}
      {shortcut && interactive && <kbd className="hidden shrink-0 rounded-md border border-line px-1.5 pt-0.5 text-caption text-ink-3 lg:inline">{shortcut}</kbd>}
    </button>
  )
}

/* ------------------------------------------------------------------ Palette cell */

export type PaletteState = 'not_visited' | 'not_answered' | 'answered' | 'marked' | 'answered_marked'

export const PALETTE_META: Record<PaletteState, { label: string }> = {
  not_visited: { label: 'Not visited' },
  not_answered: { label: 'Not answered' },
  answered: { label: 'Answered' },
  marked: { label: 'Marked for review' },
  answered_marked: { label: 'Answered and marked' },
}

/** Test palette cell: five states, each with its own shape as well as colour (ST-16). */
export function PaletteCell({ n, state, current, onClick, size = 'md' }: { n: number; state: PaletteState; current?: boolean; onClick?: () => void; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Question ${n}, ${PALETTE_META[state].label}`}
      aria-current={current || undefined}
      className={cn(
        'relative flex items-center justify-center text-sm font-bold tabular transition-transform hover:scale-105',
        size === 'md' ? 'size-10' : 'size-8 text-caption',
        state === 'not_visited' && 'rounded-lg border border-line-strong bg-card text-ink-2',
        state === 'not_answered' && 'rounded-b-xl rounded-t-sm bg-danger text-white',
        state === 'answered' && 'rounded-t-xl rounded-b-sm bg-success text-white',
        state === 'marked' && 'rounded-full bg-review text-white',
        state === 'answered_marked' && 'rounded-full bg-review text-white',
        current && 'ring-2 ring-primary-600 ring-offset-2',
      )}
    >
      {n}
      {state === 'answered_marked' && <CheckCircle2 className="absolute -bottom-1 -right-1 size-4 rounded-full bg-white text-success" aria-hidden />}
    </button>
  )
}

export function PaletteLegend({ counts, className }: { counts?: Partial<Record<PaletteState, number>>; className?: string }) {
  const order: PaletteState[] = ['answered', 'not_answered', 'not_visited', 'marked', 'answered_marked']
  return (
    <ul className={cn('grid grid-cols-2 gap-x-3 gap-y-2.5 text-caption text-ink-2', className)}>
      {order.map((s) => (
        <li key={s} className="flex items-center gap-2">
          <PaletteCell n={counts?.[s] ?? 0} state={s} size="sm" />
          <span>{PALETTE_META[s].label}</span>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ Timer */

export function Timer({ seconds, warnAt = 300, countUp, className }: { seconds: number; warnAt?: number; countUp?: boolean; className?: string }) {
  const warn = !countUp && seconds <= warnAt
  return (
    <span
      className={cn(
        'tabular inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 font-display text-base font-semibold',
        warn ? 'bg-warning-subtle text-warning-text' : 'bg-gray-100 text-ink',
        className,
      )}
      aria-live="off"
    >
      <Clock className="size-4" aria-hidden />
      <span>{formatClock(seconds)}</span>
      <span className="sr-only">{countUp ? 'elapsed' : 'left'}</span>
    </span>
  )
}
