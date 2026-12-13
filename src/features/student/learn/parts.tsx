import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Atom, BookMarked, CheckCircle2, CircleDashed, CircleDot, Flag, FlaskConical, Leaf, SearchX, Sigma, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Textarea } from '@/components/ui/field'
import { Modal } from '@/components/ui/overlay'
import { useDb } from '@/data/db'
import type { Board, SubjectId } from '@/data/types'
import type { ChapterStatus } from '@/data/services/students'
import { reportProblem, type FlagKind, type FlagReason } from '@/data/services/reports'
import { cn, sleep, uid } from '@/lib/utils'

/* ------------------------------------------------------------------ subjects */

export const SUBJECT_META: Record<SubjectId, { icon: LucideIcon; tile: string; ring: string; soft: string }> = {
  physics: { icon: Atom, tile: 'bg-primary-50 text-primary-700', ring: 'ring-primary-100', soft: 'from-primary-50' },
  chemistry: { icon: FlaskConical, tile: 'bg-gold-50 text-gold-700', ring: 'ring-gold-100', soft: 'from-gold-50' },
  maths: { icon: Sigma, tile: 'bg-info-subtle text-info-text', ring: 'ring-info-subtle', soft: 'from-info-subtle/60' },
  biology: { icon: Leaf, tile: 'bg-success-subtle text-success-text', ring: 'ring-success-subtle', soft: 'from-success-subtle/60' },
}

export function SubjectIcon({ subject, size = 'md', className }: { subject: SubjectId; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const m = SUBJECT_META[subject]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        m.tile,
        size === 'sm' && 'size-8 rounded-lg [&_svg]:size-4',
        size === 'md' && 'size-11 rounded-xl [&_svg]:size-[22px]',
        size === 'lg' && 'size-14 rounded-2xl [&_svg]:size-7',
        className,
      )}
      aria-hidden
    >
      <m.icon />
    </span>
  )
}

/* ------------------------------------------------------------------ badges */

export const STATUS_META: Record<ChapterStatus, { label: string; tone: 'neutral' | 'primary' | 'success'; icon: ReactNode }> = {
  not_started: { label: 'Not started', tone: 'neutral', icon: <CircleDashed aria-hidden /> },
  in_progress: { label: 'In progress', tone: 'primary', icon: <CircleDot aria-hidden /> },
  done: { label: 'Done', tone: 'success', icon: <CheckCircle2 aria-hidden /> },
}

export function ChapterStatusBadge({ status, className }: { status: ChapterStatus; className?: string }) {
  const s = STATUS_META[status]
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Badge>
  )
}

export function BoardBadge({ board, className, onDark }: { board: Board; className?: string; onDark?: boolean }) {
  return (
    <Badge tone="neutral" icon={<BookMarked aria-hidden />} className={cn(onDark && 'bg-white/15 text-white ring-1 ring-white/20', className)}>
      {board === 'NCERT' ? 'NCERT book' : 'Maharashtra Board book'}
    </Badge>
  )
}

/* ------------------------------------------------------------------ search highlight */

/** Bold the part of `text` that matches the search query. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase()
  const i = q ? text.toLowerCase().indexOf(q) : -1
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-gold-100 px-0.5 text-ink">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

/* ------------------------------------------------------------------ not found */

export function LearnNotFound({ title = 'We could not find that chapter', body = 'The link may be old, or the chapter is not part of your syllabus.', to = '/learn', label = 'Go to Learn' }: { title?: string; body?: string; to?: string; label?: string }) {
  return (
    <Card className="mx-auto max-w-xl">
      <EmptyState
        icon={<SearchX />}
        title={title}
        body={body}
        action={
          <Link to={to} className={buttonClasses('primary', 'md')}>
            {label}
          </Link>
        }
      />
    </Card>
  )
}

/* ------------------------------------------------------------------ study visit */

/** One study visit: a stable id and the minutes spent since the page opened. */
export function useVisit() {
  const [v] = useState(() => ({ id: uid('visit'), start: Date.now() }))
  return { id: v.id, minutes: () => (Date.now() - v.start) / 60000, seconds: () => (Date.now() - v.start) / 1000 }
}

/* ------------------------------------------------------------------ report a problem */

const REASONS: Record<FlagKind, { value: FlagReason; label: string }[]> = {
  question: [
    { value: 'wrong_answer', label: 'The answer is wrong' },
    { value: 'wrong_solution', label: 'The solution has a mistake' },
    { value: 'unclear', label: 'The question is unclear' },
    { value: 'typo', label: 'Typo or formatting problem' },
    { value: 'other', label: 'Something else' },
  ],
  note: [
    { value: 'wrong_solution', label: 'A fact, formula or step is wrong' },
    { value: 'unclear', label: 'Something is hard to understand' },
    { value: 'typo', label: 'Typo or formatting problem' },
    { value: 'other', label: 'Something else' },
  ],
  textbook: [
    { value: 'typo', label: 'Typo or formatting problem' },
    { value: 'wrong_solution', label: 'A fact or formula is wrong' },
    { value: 'other', label: 'Something else' },
  ],
  video: [
    { value: 'video_issue', label: 'The video does not play or keeps stopping' },
    { value: 'wrong_solution', label: 'A fact or formula in the lecture is wrong' },
    { value: 'unclear', label: 'Something in the lecture is unclear' },
    { value: 'other', label: 'Something else' },
  ],
}

const KIND_WORD: Record<FlagKind, string> = { question: 'question', note: 'notes', textbook: 'textbook section', video: 'video' }

export interface ReportTarget {
  studentId: string
  kind: FlagKind
  itemId: string
  chapterId: string
  topicId?: string
  preview: string
}

/** Whether this student already has an open report on the item. */
export function useReported(t: Pick<ReportTarget, 'studentId' | 'kind' | 'itemId'>) {
  return useDb((d) => (d.flags ?? []).some((f) => f.kind === t.kind && f.itemId === t.itemId && f.status === 'open' && f.reportedBy.includes(t.studentId)), [t.kind, t.itemId, t.studentId])
}

/** "Report a problem" button with its dialog; shows a Reported state afterwards. */
export function ReportButton({ target, className, variant = 'ghost', size = 'sm' }: { target: ReportTarget; className?: string; variant?: 'ghost' | 'secondary'; size?: 'sm' | 'md' }) {
  const reported = useReported(target)
  const [open, setOpen] = useState(false)
  if (reported) {
    return (
      <span className={cn('inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold text-success-text', className)} role="status">
        <CheckCircle2 className="size-4" aria-hidden /> Reported. We will check it.
      </span>
    )
  }
  return (
    <>
      <Button variant={variant} size={size} leftIcon={<Flag />} onClick={() => setOpen(true)} className={className}>
        Report a problem
      </Button>
      <ReportDialog open={open} onOpenChange={setOpen} target={target} />
    </>
  )
}

export function ReportDialog({ open, onOpenChange, target }: { open: boolean; onOpenChange: (v: boolean) => void; target: ReportTarget }) {
  const reasons = REASONS[target.kind]
  const [reason, setReason] = useState<FlagReason | ''>('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setText('')
      setError('')
    }
  }, [open])

  async function submit() {
    if (!reason) {
      setError('Choose what is wrong.')
      return
    }
    if (reason === 'other' && !text.trim()) {
      setError('Tell us a little about the problem.')
      return
    }
    setBusy(true)
    await sleep(600)
    reportProblem({ ...target, reason, text })
    setBusy(false)
    onOpenChange(false)
    toast.success('Thanks for reporting', { description: 'Our content team will check it, usually within a day.' })
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Report a problem with this ${KIND_WORD[target.kind]}`}
      description="Your report goes to the GurukulAI content team."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Send report
          </Button>
        </>
      }
    >
      <fieldset aria-describedby={error ? 'report-err' : undefined}>
        <legend className="mb-2 text-sm font-semibold text-ink">What is wrong?</legend>
        <div className="space-y-2">
          {reasons.map((r) => (
            <label
              key={r.value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/15',
                reason === r.value ? 'border-primary-600 bg-primary-50/60 text-ink' : 'border-line text-ink-2 hover:border-primary-200',
              )}
            >
              <input
                type="radio"
                name="report-reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => {
                  setReason(r.value)
                  setError('')
                }}
                className="size-4 accent-primary-600"
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Tell us more" hint="Optional. For example, which step or line is wrong." className="mt-4">
        {(id, describedBy) => <Textarea id={id} aria-describedby={describedBy} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} className="min-h-24" />}
      </Field>
      {error && (
        <p id="report-err" role="alert" className="mt-3 text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
    </Modal>
  )
}
