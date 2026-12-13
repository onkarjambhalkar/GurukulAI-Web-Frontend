import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Archive, ArchiveRestore, CheckCircle2, Eye, Flag, Plus, RefreshCw, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { Difficulty, ExamId, Question, SubjectId, Verification } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { audit, FLAG_REASON } from '@/data/services/reports'
import { RichText } from '@/components/common/tex'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field'
import { Modal } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, sleep, uid } from '@/lib/utils'
import { AdminHeader, ConfirmDialog, DIFFICULTY, Fact, SOURCE_LABEL, VERIFICATION, VerificationBadge, useAdmin, useUnsavedChanges } from '../parts'
import { StudentQuestion } from './QuestionPreview'

type Draft = Omit<Question, 'id' | 'usage' | 'updatedAt' | 'updatedBy'> & { cet: boolean }

const EXAMS_FOR: Record<SubjectId, ExamId[]> = { physics: ['JEE', 'NEET'], chemistry: ['JEE', 'NEET'], maths: ['JEE'], biology: ['NEET'] }

const VERIFY_HELP: Record<Verification, string> = {
  sympy: 'The answer was worked out again by the maths engine from the question values and matched.',
  agreement: 'Three separate AI samples solved it and all gave the same answer.',
  unverified: 'Nobody has confirmed the answer yet. It is kept out of tests and practice.',
  failed: 'The check gave a different answer. Fix the answer or the question, then check again.',
}

function blank(): Draft {
  return { chapterId: '', topicId: '', subject: 'physics', type: 'mcq', difficulty: 'medium', stem: '', options: ['', '', '', ''], answer: 0, solution: [''], distractors: {}, source: 'manual', verification: 'unverified', exams: ['JEE', 'NEET'], status: 'active', cet: true }
}

/** The fields that decide what the right answer is. Changing them clears the check. */
const answerKey = (x: Pick<Draft, 'type' | 'stem' | 'options' | 'answer' | 'tolerance'>) => JSON.stringify([x.type, x.stem.trim(), x.type === 'mcq' ? x.options : null, x.answer, x.tolerance])

/** AD-07 Question editor (also "Add question" at /admin/questions/new). */
export default function QuestionEditorPage() {
  const { id = 'new' } = useParams()
  const isNew = id === 'new'
  const q = useDb((d) => d.questions.find((x) => x.id === id), [id])
  const hasTwin = useDb((d) => d.questions.some((x) => x.id === `m${id}`), [id])
  if (!isNew && !q)
    return (
      <Card>
        <EmptyState
          icon={<Archive />}
          title="Question not found"
          body="It may have been removed. Search the bank for it."
          action={
            <Link to="/admin/questions" className={buttonClasses('secondary', 'md')}>
              Open the question bank
            </Link>
          }
        />
      </Card>
    )
  return <Editor key={id} q={q} hasTwin={hasTwin} />
}

function Editor({ q, hasTwin }: { q?: Question; hasTwin: boolean }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const fromFlags = params.get('from') === 'flags'
  const backTo = fromFlags ? '/admin/flags' : '/admin/questions'
  usePageMeta({ title: q ? 'Edit question' : 'Add question', back: backTo, hideDesktopTitle: true })
  const { user } = useAdmin()
  const chapters = useDb((d) => d.chapters.filter((c) => c.board === 'NCERT'))
  const flags = useDb((d) => (q ? d.flags.filter((f) => f.kind === 'question' && f.itemId === q.id && f.status === 'open') : []), [q?.id])

  const initial: Draft = useMemo(() => {
    if (!q) return blank()
    const { id: _i, usage: _u, updatedAt: _a, updatedBy: _b, ...rest } = q
    void _i, void _u, void _a, void _b
    return { ...structuredClone(rest), options: q.options ? [...q.options] : undefined, distractors: { ...(q.distractors ?? {}) }, exams: q.exams.filter((e) => e !== 'CET'), cet: hasTwin || q.exams.includes('CET') }
  }, [q, hasTwin])
  const [draft, setDraft] = useState<Draft>(initial)
  const [showErrors, setShowErrors] = useState(false)
  const [checking, setChecking] = useState(false)
  const [preview, setPreview] = useState(false)
  const [retireOpen, setRetireOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const { prompt, allowLeave } = useUnsavedChanges(dirty)

  const answerChanged = !!q && answerKey(draft) !== answerKey(initial)
  const checkStale = answerChanged && draft.verification === initial.verification && initial.verification !== 'unverified'
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((x) => ({ ...x, [k]: v }))

  const chapter = chapters.find((c) => c.id === draft.chapterId)
  const subjectChapters = chapters.filter((c) => c.subject === draft.subject).sort((a, b) => a.classLevel - b.classLevel || a.order - b.order)

  const errors: Record<string, string> = {}
  if (draft.stem.trim().length < 10) errors.stem = 'Write the question (at least 10 characters).'
  if (!draft.chapterId) errors.chapter = 'Choose the chapter.'
  else if (!draft.topicId) errors.topic = 'Choose the topic.'
  if (!draft.exams.length && !draft.cet) errors.exams = 'Choose at least one exam.'
  if (draft.type === 'mcq') {
    const opts = (draft.options ?? []).map((o) => o.trim())
    if (opts.some((o) => !o)) errors.options = 'Fill in all four options.'
    else if (new Set(opts.map((o) => o.toLowerCase())).size < 4) errors.options = 'Two options are the same. Every option must be different.'
  } else {
    if (!Number.isFinite(draft.answer)) errors.answer = 'Enter the answer as a number.'
    if (draft.tolerance != null && (!Number.isFinite(draft.tolerance) || draft.tolerance < 0)) errors.tolerance = 'Tolerance must be 0 or more.'
  }
  if (!draft.solution.some((s) => s.trim())) errors.solution = 'Add at least one step of the solution.'
  const errCount = Object.keys(errors).length
  const err = (k: string) => (showErrors ? errors[k] : undefined)

  const recheck = async () => {
    setChecking(true)
    await sleep(1600)
    let result: Verification
    if (draft.type === 'numerical') result = Number.isFinite(draft.answer) && draft.source === 'template' ? 'sympy' : Number.isFinite(draft.answer) ? 'agreement' : 'failed'
    else result = (draft.options ?? []).every((o) => o.trim()) && draft.stem.trim().length >= 10 ? 'agreement' : 'failed'
    setDraft((x) => ({ ...x, verification: result }))
    db.update((d) => {
      d.aiUsage.used += 3
      d.aiUsage.daily[d.aiUsage.daily.length - 1] += 3
    })
    setChecking(false)
    if (result === 'failed') toast.error('The check did not match', { description: 'Look at the answer and the options, then check again.' })
    else toast.success('Answer confirmed', { description: VERIFICATION[result].label + '. Save to keep it.' })
  }

  const save = () => {
    setShowErrors(true)
    if (errCount) return toast.error('Fix the highlighted fields first.')
    const now = new Date().toISOString()
    const verification: Verification = checkStale ? 'unverified' : draft.verification
    const { cet, ...rest } = draft
    const base: Omit<Question, 'id' | 'usage'> = {
      ...rest,
      stem: draft.stem.trim(),
      options: draft.type === 'mcq' ? draft.options?.map((o) => o.trim()) : undefined,
      unit: draft.type === 'numerical' ? draft.unit?.trim() || undefined : undefined,
      tolerance: draft.type === 'numerical' ? draft.tolerance : undefined,
      distractors: draft.type === 'mcq' ? Object.fromEntries(Object.entries(draft.distractors ?? {}).filter(([k, v]) => v.trim() && Number(k) !== draft.answer)) : undefined,
      solution: draft.solution.map((s) => s.trim()).filter(Boolean),
      verification,
      updatedAt: now,
      updatedBy: user.name,
    }
    const newId = q?.id ?? `q-${uid('m').slice(-8)}`
    db.update((d) => {
      const i = d.questions.findIndex((x) => x.id === newId)
      const full: Question = { ...base, id: newId, usage: q?.usage ?? 0 }
      if (i >= 0) d.questions[i] = full
      else d.questions.push(full)
      const ti = d.questions.findIndex((x) => x.id === `m${newId}`)
      if (cet) {
        const twin: Question = { ...full, id: `m${newId}`, chapterId: `msb-${full.chapterId}`, topicId: `msb-${full.topicId}`, exams: ['CET'], usage: ti >= 0 ? d.questions[ti].usage : 0 }
        if (ti >= 0) d.questions[ti] = twin
        else d.questions.push(twin)
      } else if (ti >= 0) d.questions.splice(ti, 1)
      audit(d, user.id, 'questions', q ? 'Edited question' : 'Added question', `${newId} · ${SUBJECT_NAME[full.subject]} · ${chapter?.name ?? ''}`, `/admin/questions/${newId}`, checkStale ? 'Answer changed; check cleared' : undefined)
    })
    setShowErrors(false)
    toast.success(q ? 'Question saved' : 'Question added', { description: verification === 'unverified' ? 'It stays out of tests until its answer is checked.' : undefined })
    allowLeave()
    if (!q) navigate(`/admin/questions/${newId}`, { replace: true })
  }

  const setStatus = (status: 'active' | 'retired') => {
    if (!q) return
    db.update((d) => {
      for (const x of d.questions.filter((y) => y.id === q.id || y.id === `m${q.id}`)) {
        x.status = status
        x.updatedAt = new Date().toISOString()
        x.updatedBy = user.name
      }
      audit(d, user.id, 'questions', status === 'retired' ? 'Retired question' : 'Restored question', q.id, `/admin/questions/${q.id}`)
    })
    setDraft((x) => ({ ...x, status }))
    toast.success(status === 'retired' ? 'Question retired' : 'Question restored')
  }

  return (
    <div>
      {prompt}
      <AdminHeader
        crumbs={fromFlags ? [{ label: 'Problem reports', to: '/admin/flags' }, { label: 'Question' }] : [{ label: 'Question bank', to: '/admin/questions' }, { label: q ? q.id : 'New' }]}
        title={q ? 'Edit question' : 'Add a question'}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {q && <VerificationBadge value={draft.verification} />}
            {draft.status === 'retired' && <Badge tone="neutral">Retired</Badge>}
            {dirty && <Badge tone="warning">Unsaved changes</Badge>}
            {q && (
              <span className="text-sm text-ink-3">
                Last edited {formatRelative(q.updatedAt)} by {q.updatedBy}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<Eye />} onClick={() => setPreview(true)}>
              Preview as student
            </Button>
            <Button variant="secondary" size="sm" disabled={!dirty} onClick={() => setDiscardOpen(true)}>
              Discard
            </Button>
            <Button size="sm" leftIcon={<Save />} disabled={!dirty && !!q} onClick={save}>
              {q ? 'Save' : 'Add question'}
            </Button>
          </>
        }
      />

      {flags.length > 0 && (
        <Banner
          tone="danger"
          title={`${flags.reduce((n, f) => n + f.reportedBy.length, 0)} students reported a problem with this question`}
          className="mb-4"
          action={
            <Link to={`/admin/flags?open=${flags[0].id}`} className={buttonClasses('secondary', 'sm')}>
              <Flag className="size-4" aria-hidden /> Open report
            </Link>
          }
        >
          {flags.map((f) => FLAG_REASON[f.reason]).join(' · ')}. Fix the question here, then mark the report as fixed.
        </Banner>
      )}
      {showErrors && errCount > 0 && (
        <Banner tone="danger" title={`${errCount} ${errCount === 1 ? 'field needs' : 'fields need'} attention`} className="mb-4">
          The fields are marked below.
        </Banner>
      )}
      {checkStale && (
        <Banner tone="warning" title="You changed the question or its answer" className="mb-4">
          The earlier check no longer applies. Check the answer again before saving, or it is saved as unverified and kept out of tests.
        </Banner>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Question" subtitle="Use $…$ for formulas inside the text." />
            <div className="mt-4 space-y-4">
              <div role="radiogroup" aria-label="Question type" className="inline-flex rounded-xl bg-gray-100 p-1">
                {(['mcq', 'numerical'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={draft.type === t}
                    onClick={() => setDraft((x) => ({ ...x, type: t, answer: t === 'mcq' ? 0 : NaN, options: t === 'mcq' ? (x.options ?? ['', '', '', '']) : x.options, tolerance: t === 'numerical' ? (x.tolerance ?? 0.01) : x.tolerance }))}
                    className={cn('h-9 rounded-lg px-4 text-sm font-semibold transition-colors', draft.type === t ? 'bg-card text-ink shadow-card' : 'text-ink-3 hover:text-ink')}
                  >
                    {t === 'mcq' ? 'Multiple choice' : 'Numerical answer'}
                  </button>
                ))}
              </div>
              <Field label="Question text" required error={err('stem')}>
                {(fid, describedBy, invalid) => <Textarea id={fid} aria-describedby={describedBy} invalid={invalid} rows={4} value={draft.stem} onChange={(e) => set('stem', e.target.value)} />}
              </Field>
              {draft.stem.includes('$') && (
                <div className="rounded-xl bg-gray-50 p-3 ring-1 ring-line">
                  <p className="mb-1 text-caption font-semibold text-ink-3">How it looks</p>
                  <RichText text={draft.stem} className="text-ink" />
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Answer" subtitle={draft.type === 'mcq' ? 'Mark the correct option. For each wrong option, say why a student might pick it.' : 'Students type a number. Answers within the tolerance are marked correct.'} />
            {draft.type === 'mcq' ? (
              <fieldset className="mt-4">
                <legend className="sr-only">Options</legend>
                <ol className="space-y-3">
                  {(draft.options ?? []).map((o, i) => {
                    const correct = draft.answer === i
                    return (
                      <li key={i} className={cn('rounded-2xl border-2 p-3 transition-colors', correct ? 'border-success/60 bg-success-subtle/40' : 'border-line')}>
                        <div className="flex items-center gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-bold text-ink-2">{String.fromCharCode(65 + i)}</span>
                          <Input aria-label={`Option ${String.fromCharCode(65 + i)}`} invalid={!!err('options') && !o.trim()} value={o} onChange={(e) => set('options', draft.options!.map((x, j) => (j === i ? e.target.value : x)))} className="h-10 flex-1" />
                          <label className={cn('flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold', correct ? 'text-success-text' : 'text-ink-3 hover:bg-gray-50')}>
                            <input type="radio" name="correct" className="size-4 accent-[var(--color-success)]" checked={correct} onChange={() => set('answer', i)} />
                            {correct ? 'Correct' : 'Mark correct'}
                          </label>
                        </div>
                        {!correct && (
                          <Input
                            aria-label={`Why option ${String.fromCharCode(65 + i)} is tempting`}
                            placeholder="Why a student might pick this (shown after the test)"
                            value={draft.distractors?.[i] ?? ''}
                            onChange={(e) => set('distractors', { ...draft.distractors, [i]: e.target.value })}
                            className="ml-11 mt-2 h-9 w-[calc(100%-2.75rem)] text-sm"
                          />
                        )}
                      </li>
                    )
                  })}
                </ol>
                {err('options') && (
                  <p className="mt-2 text-sm font-medium text-danger-text" role="alert">
                    {err('options')}
                  </p>
                )}
              </fieldset>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <Field label="Answer" required error={err('answer')}>
                  {(fid, describedBy, invalid) => <Input id={fid} aria-describedby={describedBy} invalid={invalid} type="number" step="any" value={Number.isFinite(draft.answer) ? draft.answer : ''} onChange={(e) => set('answer', e.target.value === '' ? NaN : Number(e.target.value))} />}
                </Field>
                <Field label="Unit" hint="Leave empty if there is none">
                  {(fid, describedBy) => <Input id={fid} aria-describedby={describedBy} value={draft.unit ?? ''} onChange={(e) => set('unit', e.target.value)} />}
                </Field>
                <Field label="Tolerance (±)" error={err('tolerance')} hint="How far off still counts as right">
                  {(fid, describedBy, invalid) => <Input id={fid} aria-describedby={describedBy} invalid={invalid} type="number" step="any" min={0} value={draft.tolerance ?? ''} onChange={(e) => set('tolerance', e.target.value === '' ? undefined : Number(e.target.value))} />}
                </Field>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Solution" subtitle="Shown to students after they answer. One step per box." />
            <ol className="mt-4 space-y-2">
              {draft.solution.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="tabular mt-2.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-primary-200 text-caption font-bold text-primary-700">{i + 1}</span>
                  <Textarea aria-label={`Step ${i + 1}`} invalid={!!err('solution') && i === 0} rows={2} className="min-h-0 flex-1" value={s} onChange={(e) => set('solution', draft.solution.map((x, j) => (j === i ? e.target.value : x)))} />
                  <Button variant="ghost" size="sm" className="mt-1.5 px-2" aria-label={`Remove step ${i + 1}`} disabled={draft.solution.length === 1} onClick={() => set('solution', draft.solution.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ol>
            {err('solution') && <p className="mt-2 text-sm font-medium text-danger-text">{err('solution')}</p>}
            <Button variant="ghost" size="sm" className="mt-2" leftIcon={<Plus />} onClick={() => set('solution', [...draft.solution, ''])}>
              Add step
            </Button>
            <Field label="Hint" hint="Optional. Students can open it during practice, not in tests." className="mt-4">
              {(fid, describedBy) => <Input id={fid} aria-describedby={describedBy} value={draft.hint ?? ''} onChange={(e) => set('hint', e.target.value || undefined)} />}
            </Field>
          </Card>
        </div>

        <div className="space-y-5 xl:sticky xl:top-24">
          <Card>
            <CardHeader title="Where it is used" />
            <div className="mt-4 space-y-4">
              <Field label="Subject">
                {(fid) => (
                  <Select id={fid} value={draft.subject} onChange={(e) => setDraft((x) => ({ ...x, subject: e.target.value as SubjectId, chapterId: '', topicId: '', exams: EXAMS_FOR[e.target.value as SubjectId] }))}>
                    {(Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => (
                      <option key={s} value={s}>
                        {SUBJECT_NAME[s]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Chapter" required error={err('chapter')}>
                {(fid, describedBy, invalid) => (
                  <Select id={fid} aria-describedby={describedBy} invalid={invalid} value={draft.chapterId} onChange={(e) => setDraft((x) => ({ ...x, chapterId: e.target.value, topicId: '' }))}>
                    <option value="">Choose a chapter…</option>
                    {subjectChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class {c.classLevel} · {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Topic" required error={err('topic')}>
                {(fid, describedBy, invalid) => (
                  <Select id={fid} aria-describedby={describedBy} invalid={invalid} value={draft.topicId} disabled={!chapter} onChange={(e) => set('topicId', e.target.value)}>
                    <option value="">{chapter ? 'Choose a topic…' : 'Choose the chapter first'}</option>
                    {chapter?.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Difficulty</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as Difficulty[]).map((l) => (
                    <label key={l} className={cn('flex h-10 cursor-pointer items-center justify-center rounded-xl border-2 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600/30', draft.difficulty === l ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-line text-ink-2 hover:border-primary-200')}>
                      <input type="radio" name="difficulty" className="sr-only" checked={draft.difficulty === l} onChange={() => set('difficulty', l)} />
                      {DIFFICULTY[l].label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Exams</legend>
                <div className="space-y-2.5">
                  {EXAMS_FOR[draft.subject].map((e) => (
                    <Checkbox key={e} label={EXAM_META[e].long} checked={draft.exams.includes(e)} onChange={(ev) => set('exams', ev.target.checked ? [...draft.exams, e] : draft.exams.filter((x) => x !== e))} />
                  ))}
                  <Checkbox label={EXAM_META.CET.long} description="Adds a copy under the matching Maharashtra Board chapter." checked={draft.cet} onChange={(ev) => set('cet', ev.target.checked)} />
                </div>
                {err('exams') && <p className="mt-2 text-sm font-medium text-danger-text">{err('exams')}</p>}
              </fieldset>
            </div>
          </Card>

          <Card>
            <CardHeader title="Answer check" action={<VerificationBadge value={checkStale ? 'unverified' : draft.verification} short />} />
            <p className="mt-2 text-sm text-ink-2">{VERIFY_HELP[checkStale ? 'unverified' : draft.verification]}</p>
            <Button variant="secondary" size="sm" block className="mt-3" leftIcon={checking ? undefined : <RefreshCw />} loading={checking} onClick={recheck} disabled={draft.stem.trim().length < 10}>
              {checking ? 'Checking the answer…' : 'Check the answer again'}
            </Button>
            <p className="mt-2 text-caption text-ink-3">Uses 3 LLM calls from this month's limit.</p>
          </Card>

          {q && (
            <Card>
              <CardHeader title="Details" />
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <Fact label="Question id" value={<span className="font-mono text-[13px]">{q.id}</span>} />
                <Fact label="Source" value={SOURCE_LABEL[q.source]} />
                {q.templateId && <Fact label="Template" value={<Link to="/admin/ai?tab=templates" className="font-mono text-[13px] text-primary-700 hover:underline">{q.templateId}</Link>} className="col-span-2" />}
                <Fact label="Used in tests" value={<span className="tabular">{q.usage.toLocaleString('en-IN')} times</span>} />
                <Fact label="Last edited" value={formatDate(q.updatedAt, { day: 'numeric', month: 'short' })} />
              </dl>
              <div className="mt-4 border-t border-line pt-4">
                {draft.status === 'active' ? (
                  <Button variant="ghost" size="sm" className="text-danger-text hover:bg-danger-subtle" leftIcon={<Archive />} onClick={() => setRetireOpen(true)}>
                    Retire question
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" leftIcon={<ArchiveRestore />} onClick={() => setStatus('active')}>
                    Restore question
                  </Button>
                )}
              </div>
            </Card>
          )}
          {!q && (
            <p className="flex items-start gap-2 px-1 text-sm text-ink-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              New questions are saved as unverified unless you check the answer first.
            </p>
          )}
        </div>
      </div>

      <Modal
        open={preview}
        onOpenChange={setPreview}
        size="lg"
        title="Preview as student"
        description="This is how the question looks in a test. The answer and solution show after submitting."
        footer={<Button onClick={() => setPreview(false)}>Done</Button>}
      >
        <StudentQuestion q={draft} showAnswer />
        <p className="mt-4 flex items-center gap-2 text-caption text-ink-3">
          <CheckCircle2 className="size-4" aria-hidden /> The answer is shown here for checking only.
        </p>
      </Modal>
      <ConfirmDialog open={retireOpen} onOpenChange={setRetireOpen} title="Retire this question?" body="It is no longer used in new tests or practice. Past results stay as they are." confirmLabel="Retire" danger onConfirm={() => setStatus('retired')} />
      <ConfirmDialog open={discardOpen} onOpenChange={setDiscardOpen} title="Discard your changes?" body="The question goes back to how it was when you opened it." confirmLabel="Discard" danger onConfirm={() => (setDraft(initial), setShowErrors(false))} />
    </div>
  )
}
