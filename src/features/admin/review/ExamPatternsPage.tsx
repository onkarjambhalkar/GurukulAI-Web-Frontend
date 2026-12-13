import { useEffect, useId, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { ExamId, ExamPattern } from '@/data/types'
import { EXAM_META, SUBJECT_NAME, subjectsFor } from '@/data/types'
import { audit } from '@/data/services/reports'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { cn } from '@/lib/utils'
import { AdminHeader, useAdmin, useUnsavedChanges } from '../parts'

const EXAMS: ExamId[] = ['JEE', 'NEET', 'CET']

function problems(p: ExamPattern) {
  const out: string[] = []
  if (p.perSubject.mcq + p.perSubject.numerical !== p.perSubject.questions) out.push(`MCQ (${p.perSubject.mcq}) and numerical (${p.perSubject.numerical}) must add up to ${p.perSubject.questions} questions.`)
  if (p.perSubject.questions < 5 || p.perSubject.questions > 100) out.push('A subject test needs between 5 and 100 questions.')
  if (p.perSubject.durationMin < 10 || p.perSubject.durationMin > 240) out.push('Subject test time must be between 10 and 240 minutes.')
  if (p.combined.durationMin < 30 || p.combined.durationMin > 300) out.push('Combined test time must be between 30 and 300 minutes.')
  if (p.marking.correct <= 0) out.push('Marks for a correct answer must be more than 0.')
  if (p.marking.wrong > 0 || p.marking.numericalWrong > 0) out.push('Marks for a wrong answer must be 0 or negative.')
  return out
}

function NumberField({ label, value, onChange, suffix, min, max, step = 1, invalid }: { label: string; value: number; onChange: (v: number) => void; suffix?: string; min?: number; max?: number; step?: number; invalid?: boolean }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink-2">
        {label}
      </label>
      <div className="relative">
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} step={step} value={Number.isFinite(value) ? value : ''} invalid={invalid} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} className={cn('tabular', suffix && 'pr-14')} />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-3">{suffix}</span>}
      </div>
    </div>
  )
}

/** AD-03 Exam patterns: questions, types, marking and time per exam, for subject tests and the combined test. */
export default function ExamPatternsPage() {
  usePageMeta({ title: 'Exam patterns', hideDesktopTitle: true })
  const { user } = useAdmin()
  const saved = useDb((d) => d.examPatterns)
  const [draft, setDraft] = useState<ExamPattern[]>(saved)
  useEffect(() => setDraft(saved), [saved])
  const dirtyExams = EXAMS.filter((e) => JSON.stringify(draft.find((p) => p.exam === e)) !== JSON.stringify(saved.find((p) => p.exam === e)))
  const { prompt } = useUnsavedChanges(dirtyExams.length > 0)
  const allProblems = draft.flatMap(problems)

  const set = (exam: ExamId, fn: (p: ExamPattern) => void) =>
    setDraft((ps) =>
      ps.map((p) => {
        if (p.exam !== exam) return p
        const c: ExamPattern = JSON.parse(JSON.stringify(p))
        fn(c)
        return c
      }),
    )

  const save = () => {
    if (allProblems.length) return
    db.update((d) => {
      for (const e of dirtyExams) {
        const p = draft.find((x) => x.exam === e)!
        const i = d.examPatterns.findIndex((x) => x.exam === e)
        const before = d.examPatterns[i]
        d.examPatterns[i] = p
        const changes: string[] = []
        if (before.perSubject.questions !== p.perSubject.questions) changes.push(`${p.perSubject.questions} questions per subject`)
        if (before.perSubject.durationMin !== p.perSubject.durationMin) changes.push(`subject test ${p.perSubject.durationMin} min`)
        if (before.combined.durationMin !== p.combined.durationMin) changes.push(`combined test ${p.combined.durationMin} min`)
        if (JSON.stringify(before.marking) !== JSON.stringify(p.marking)) changes.push(`marking +${p.marking.correct} / ${p.marking.wrong}`)
        audit(d, user.id, 'exams', 'Edited exam pattern', `${EXAM_META[e].name}${changes.length ? ` · ${changes.join(', ')}` : ''}`, '/admin/exams')
      }
    })
    toast.success('Exam patterns saved', { description: 'New weekly tests use these settings from the next test day.' })
  }

  return (
    <div>
      {prompt}
      <AdminHeader
        title="Exam patterns"
        subtitle="How weekly tests are built for each exam: questions per subject, question types, marking and time. Changes apply to tests created after you save."
        actions={
          <>
            <Button variant="secondary" leftIcon={<RotateCcw />} disabled={!dirtyExams.length} onClick={() => setDraft(saved)}>
              Discard changes
            </Button>
            <Button leftIcon={<Save />} disabled={!dirtyExams.length || allProblems.length > 0} onClick={save}>
              Save {dirtyExams.length ? `(${dirtyExams.length})` : ''}
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {EXAMS.map((exam) => {
          const p = draft.find((x) => x.exam === exam)
          if (!p) return null
          const errs = problems(p)
          const subs = exam === 'CET' ? ['physics', 'chemistry', 'maths', 'biology'] as const : subjectsFor(exam)
          const max = p.perSubject.questions * p.marking.correct
          const dirty = dirtyExams.includes(exam)
          return (
            <Card key={exam} className={cn('space-y-5', dirty && 'border-primary-300 ring-2 ring-primary-100')}>
              <CardHeader
                title={EXAM_META[exam].name}
                subtitle={`${EXAM_META[exam].board} syllabus · ${subs.map((s) => SUBJECT_NAME[s]).join(', ')}${exam === 'CET' ? ' (PCM or PCB)' : ''}`}
                action={dirty ? <Badge tone="warning">Unsaved</Badge> : <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>Saved</Badge>}
              />

              <fieldset>
                <legend className="mb-3 font-display text-base font-semibold">Weekly subject test</legend>
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label="Questions" value={p.perSubject.questions} min={5} max={100} onChange={(v) => set(exam, (c) => (c.perSubject.questions = v))} />
                  <NumberField label="Time" suffix="min" value={p.perSubject.durationMin} min={10} max={240} step={5} onChange={(v) => set(exam, (c) => (c.perSubject.durationMin = v))} />
                  <NumberField label="MCQ" value={p.perSubject.mcq} min={0} max={100} invalid={p.perSubject.mcq + p.perSubject.numerical !== p.perSubject.questions} onChange={(v) => set(exam, (c) => (c.perSubject.mcq = v))} />
                  <NumberField label="Numerical" value={p.perSubject.numerical} min={0} max={100} invalid={p.perSubject.mcq + p.perSubject.numerical !== p.perSubject.questions} onChange={(v) => set(exam, (c) => (c.perSubject.numerical = v))} />
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-3 font-display text-base font-semibold">Combined test</legend>
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label="Questions per subject" value={p.combined.questionsPerSubject} min={5} max={100} onChange={(v) => set(exam, (c) => (c.combined.questionsPerSubject = v))} />
                  <NumberField label="Time" suffix="min" value={p.combined.durationMin} min={30} max={300} step={5} onChange={(v) => set(exam, (c) => (c.combined.durationMin = v))} />
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-3 font-display text-base font-semibold">Marking</legend>
                <div className="grid grid-cols-3 gap-3">
                  <NumberField label="Correct" value={p.marking.correct} min={1} max={10} onChange={(v) => set(exam, (c) => (c.marking.correct = v))} />
                  <NumberField label="Wrong MCQ" value={p.marking.wrong} min={-5} max={0} onChange={(v) => set(exam, (c) => (c.marking.wrong = v))} />
                  <NumberField label="Wrong numerical" value={p.marking.numericalWrong} min={-5} max={0} onChange={(v) => set(exam, (c) => (c.marking.numericalWrong = v))} />
                </div>
              </fieldset>

              <div className="rounded-2xl bg-gray-50 p-4 text-sm">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <Clock className="size-4 text-ink-3" aria-hidden /> Summary
                </p>
                <ul className="mt-2 space-y-1 text-ink-2">
                  <li>
                    Subject test: {Number.isFinite(p.perSubject.questions) ? p.perSubject.questions : '—'} questions in {p.perSubject.durationMin} min, out of <strong className="tabular">{Number.isFinite(max) ? max : '—'}</strong> marks
                    {Number.isFinite(max) && max !== 100 && ' (scaled to 100 for milestones)'}
                  </li>
                  <li>
                    Combined: {p.combined.questionsPerSubject * subjectsFor(exam).length} questions in {p.combined.durationMin} min
                  </li>
                  <li>
                    +{p.marking.correct} right, {p.marking.wrong} wrong MCQ, {p.marking.numericalWrong} wrong numerical, 0 if skipped
                  </li>
                </ul>
              </div>

              {errs.length > 0 && (
                <ul className="space-y-1.5 rounded-2xl border border-danger/25 bg-danger-subtle/60 p-3.5 text-sm text-danger-text" role="alert">
                  {errs.map((e) => (
                    <li key={e} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {e}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
