import { useState } from 'react'
import { CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react'
import type { Question } from '@/data/types'
import { RichText } from '@/components/common/tex'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Modal } from '@/components/ui/overlay'
import { cn } from '@/lib/utils'

/** The question the way a student sees it in a test, with the answer and solution behind a toggle. */
export function StudentQuestion({ q, showAnswer }: { q: Pick<Question, 'type' | 'stem' | 'options' | 'answer' | 'unit' | 'tolerance' | 'solution' | 'distractors'>; showAnswer: boolean }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  return (
    <div>
      <RichText text={q.stem || 'The question text appears here.'} className={cn('text-body-l', q.stem ? 'text-ink' : 'text-ink-3')} />
      {q.type === 'mcq' ? (
        <ol className="mt-4 space-y-2">
          {(q.options ?? []).map((o, i) => {
            const right = showAnswer && i === q.answer
            const wrong = showAnswer && picked === i && i !== q.answer
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setPicked(i)}
                  aria-pressed={picked === i}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-colors',
                    right ? 'border-success bg-success-subtle/60' : wrong ? 'border-danger bg-danger-subtle/50' : picked === i ? 'border-primary-500 bg-primary-50' : 'border-line hover:border-primary-200',
                  )}
                >
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', picked === i ? 'bg-primary-600 text-white' : 'bg-gray-100 text-ink-2')}>{String.fromCharCode(65 + i)}</span>
                  <RichText as="span" text={o || '—'} className="min-w-0 flex-1 pt-0.5" />
                  {right && <CheckCircle2 className="size-5 shrink-0 text-success-text" aria-label="Correct answer" />}
                  {wrong && <XCircle className="size-5 shrink-0 text-danger-text" aria-label="Wrong" />}
                </button>
                {showAnswer && i !== q.answer && q.distractors?.[i] && <p className="ml-10 mt-1 text-sm text-ink-3">Why it is tempting: {q.distractors[i]}</p>}
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="mt-4 flex max-w-xs items-center gap-2">
          <Input aria-label="Your answer" inputMode="decimal" placeholder="Type your answer" value={typed} onChange={(e) => setTyped(e.target.value)} />
          {q.unit && <span className="text-ink-2">{q.unit}</span>}
        </div>
      )}
      {showAnswer && (
        <div className="mt-5 rounded-2xl bg-gray-50 p-4 ring-1 ring-line">
          <p className="text-caption font-bold uppercase tracking-wide text-success-text">
            Answer: {q.type === 'mcq' ? String.fromCharCode(65 + q.answer) : `${q.answer}${q.unit ? ` ${q.unit}` : ''}${q.tolerance ? ` (± ${q.tolerance})` : ''}`}
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink">
            {q.solution.filter((s) => s.trim()).map((s, i) => (
              <li key={i}>
                <RichText as="span" text={s} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function QuestionPreviewModal({ q, onClose }: { q: Question; onClose: () => void }) {
  const [show, setShow] = useState(false)
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Preview as student"
      description={q.type === 'mcq' ? 'Tap an option the way a student would.' : 'Students type a number; answers within the tolerance are marked correct.'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" leftIcon={show ? <EyeOff /> : <Eye />} onClick={() => setShow(!show)}>
            {show ? 'Hide answer' : 'Show answer and solution'}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <StudentQuestion q={q} showAnswer={show} />
    </Modal>
  )
}
