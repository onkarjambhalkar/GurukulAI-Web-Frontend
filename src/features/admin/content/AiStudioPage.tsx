import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AlertTriangle, Check, CheckCircle2, Copy, Cpu, FlaskConical, Minus, Plus, RotateCcw, Sigma, Sparkles, Wand2, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb, type DB } from '@/data/db'
import type { Difficulty, SubjectId } from '@/data/types'
import { SUBJECT_NAME } from '@/data/types'
import type { AiItem, AiJob } from '@/data/seed/admin-content'
import { REJECT_REASON } from '@/data/seed/admin-content'
import { TEMPLATES, type Template } from '@/data/seed/content/generated'
import { decideItems, estimateCalls, startJob, templatesForTopic, tickJobs } from '@/data/services/ai'
import { audit } from '@/data/services/reports'
import { Bars, SERIES } from '@/components/common/charts'
import { RichText, Tex } from '@/components/common/tex'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Banner, EmptyState, ProgressBar } from '@/components/ui/feedback'
import { Field, SearchInput, Select } from '@/components/ui/field'
import { Drawer, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { DataTable, type Column } from '@/components/ui/data-table'
import { formatDate, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { addDays, startOfDay } from '../data'
import { AdminHeader, DIFFICULTY, DifficultyBadge, FilterSelect, VerificationBadge, useAdmin } from '../parts'
import { StudentQuestion } from './QuestionPreview'

const PREFIX_SUBJECT: Record<string, SubjectId> = { phy: 'physics', che: 'chemistry', mat: 'maths', bio: 'biology' }

function names(d: DB) {
  const chapters = new Map(d.chapters.map((c) => [c.id, c]))
  const topics = new Map(d.chapters.flatMap((c) => c.topics.map((t) => [t.id, t.name] as const)))
  const users = new Map(d.users.map((u) => [u.id, u.name]))
  return { chapters, topics, users }
}

/** AD-08 AI studio: generate questions for a topic, review the checked results, manage templates. */
export default function AiStudioPage() {
  usePageMeta({ title: 'AI studio', hideDesktopTitle: true })
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'templates' ? 'templates' : 'generate'
  return (
    <div>
      <AdminHeader title="AI studio" subtitle="Make new questions for a topic. Every question is checked before you can add it to the bank." />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'templates' ? { tab: v } : {}, { replace: true })}>
        <TabsList className="mb-5">
          <TabsTrigger value="generate">Generate</TabsTrigger>
          <TabsTrigger value="templates" count={TEMPLATES.length}>
            Templates
          </TabsTrigger>
        </TabsList>
        <TabsContent value="generate">
          <GenerateTab />
        </TabsContent>
        <TabsContent value="templates">
          <TemplatesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

/* ------------------------------------------------------------------ generate */

function GenerateTab() {
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const jobs = useDb((d) => d.aiJobs)
  const usage = useDb((d) => d.aiUsage)
  const n = useDb(names)
  const openJob = params.get('job')
  const running = jobs.some((j) => j.status === 'running')
  const seen = useRef(new Set(jobs.filter((j) => j.status === 'running').map((j) => j.id)))

  // Move running jobs forward while the studio is open, and say when one finishes.
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => {
      tickJobs()
      for (const j of db.get().aiJobs) {
        if (seen.current.has(j.id) && j.status === 'done') {
          seen.current.delete(j.id)
          const ok = j.items.filter((i) => i.outcome === 'accepted').length
          toast.success('Generation finished', {
            description: `${ok} of ${j.items.length} questions passed the checks. Review them before they go to the bank.`,
            action: { label: 'Review', onClick: () => setParams({ job: j.id }) },
          })
        }
      }
    }, 1100)
    return () => window.clearInterval(t)
  }, [running, setParams])

  const pct = Math.round((usage.used / usage.limit) * 100)
  const left = usage.limit - usage.used
  const job = jobs.find((j) => j.id === openJob)

  return (
    <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start">
      <div className="space-y-5">
        <NewJobCard left={left} onStarted={(id) => seen.current.add(id)} />
        <Card>
          <CardHeader title="LLM usage this month" subtitle={`Resets on ${formatDate(usage.resetsAt, { day: 'numeric', month: 'long' })}`} action={<Cpu className="size-5 text-ink-3" aria-hidden />} />
          <p className="mt-3 flex items-baseline gap-1.5">
            <span className="tabular font-display text-[28px] font-semibold leading-none">{usage.used.toLocaleString('en-IN')}</span>
            <span className="text-sm text-ink-3">of {usage.limit.toLocaleString('en-IN')} calls</span>
          </p>
          <ProgressBar className="mt-3" value={usage.used} max={usage.limit} tone={pct >= 90 ? 'danger' : pct >= 80 ? 'warning' : 'primary'} label="LLM calls used" />
          {pct >= 80 && (
            <p className={cn('mt-3 flex items-start gap-2 rounded-xl p-3 text-sm', pct >= 90 ? 'bg-danger-subtle/70 text-danger-text' : 'bg-warning-subtle/70 text-warning-text')}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {pct}% used. {left.toLocaleString('en-IN')} calls left. Prefer template topics: they use one call per question instead of three.
            </p>
          )}
          <Bars className="mt-4" height={130} data={usage.daily.map((v, i) => ({ day: formatDate(addDays(startOfDay(), i - 13), { day: 'numeric', month: 'short' }), calls: v }))} xKey="day" bars={[{ key: 'calls', label: 'Calls', color: SERIES[0] }]} summary="LLM calls per day for the last 14 days" />
        </Card>
      </div>

      <Card padded={false}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="t-h3">Jobs</h2>
            <p className="text-sm text-ink-3">Newest first. Open a finished job to review its questions.</p>
          </div>
          {running && (
            <Badge tone="primary" dot>
              Running
            </Badge>
          )}
        </div>
        {jobs.length ? (
          <ul className="divide-y divide-line">
            {jobs.map((j) => (
              <JobRow key={j.id} j={j} topic={n.topics.get(j.topicId) ?? j.topicId} chapter={n.chapters.get(j.chapterId)?.name ?? ''} by={n.users.get(j.createdBy) ?? ''} onOpen={() => setParams({ job: j.id })} onRetry={() => {
                const r = startJob({ topicId: j.topicId, difficulty: j.difficulty, count: j.count, adminId: user.id })
                if (!r.ok) return toast.error('Could not start the job', { description: r.error })
                seen.current.add(r.id)
                toast('Job started again')
              }} />
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Sparkles />} title="No jobs yet" body="Choose a topic on the left and generate the first set of questions." />
        )}
      </Card>

      <Drawer open={!!job && job.status === 'done'} onOpenChange={(o) => !o && setParams({})} width="xl" title={job ? `${n.topics.get(job.topicId) ?? ''} · ${job.count} questions` : ''} description={job ? `${n.chapters.get(job.chapterId)?.name ?? ''} · ${job.difficulty === 'mixed' ? 'Mixed difficulty' : DIFFICULTY[job.difficulty].label} · started ${formatRelative(job.createdAt)} by ${n.users.get(job.createdBy) ?? ''}` : undefined}>
        {job && <JobResults job={job} />}
      </Drawer>
    </div>
  )
}

function NewJobCard({ left, onStarted }: { left: number; onStarted: (id: string) => void }) {
  const { user } = useAdmin()
  const chapters = useDb((d) => d.chapters.filter((c) => c.board === 'NCERT'))
  const [subject, setSubject] = useState<SubjectId>('physics')
  const [chapterId, setChapterId] = useState('')
  const [topicId, setTopicId] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | 'mixed'>('mixed')
  const [count, setCount] = useState(6)
  const [touched, setTouched] = useState(false)
  const list = chapters.filter((c) => c.subject === subject).sort((a, b) => a.classLevel - b.classLevel || a.order - b.order)
  const chapter = list.find((c) => c.id === chapterId)
  const temps = useDb((d) => (topicId ? templatesForTopic(d, topicId) : []), [topicId])
  const calls = useDb((d) => (topicId ? estimateCalls(d, topicId, count) : 0), [topicId, count])
  const bankCount = useDb((d) => (topicId ? d.questions.filter((q) => q.topicId === topicId && q.status === 'active').length : 0), [topicId])
  const over = calls > left

  const start = () => {
    setTouched(true)
    if (!topicId) return
    const r = startJob({ topicId, difficulty, count, adminId: user.id })
    if (!r.ok) return toast.error('Could not start the job', { description: r.error })
    onStarted(r.id)
    toast('Generating questions', { description: 'This takes a few seconds. You can keep working.' })
  }

  return (
    <Card>
      <CardHeader title="Generate questions" action={<Wand2 className="size-5 text-primary-600" aria-hidden />} />
      <div className="mt-4 space-y-4">
        <Field label="Subject">
          {(id) => (
            <Select id={id} value={subject} onChange={(e) => (setSubject(e.target.value as SubjectId), setChapterId(''), setTopicId(''))}>
              {(Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => (
                <option key={s} value={s}>
                  {SUBJECT_NAME[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Chapter">
          {(id) => (
            <Select id={id} value={chapterId} onChange={(e) => (setChapterId(e.target.value), setTopicId(''))}>
              <option value="">Choose a chapter…</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  Class {c.classLevel} · {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Topic" required error={touched && !topicId ? 'Choose the topic.' : undefined}>
          {(id, describedBy, invalid) => (
            <Select id={id} aria-describedby={describedBy} invalid={invalid} value={topicId} disabled={!chapter} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">{chapter ? 'Choose a topic…' : 'Choose the chapter first'}</option>
              {chapter?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {topicId && (
          <div className="rounded-2xl bg-gray-50 p-3 text-sm ring-1 ring-line">
            {temps.length ? (
              <p className="flex items-start gap-2 text-ink-2">
                <Sigma className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden />
                <span>
                  <strong className="text-ink">Template method.</strong> {temps.length} {temps.length === 1 ? 'formula' : 'formulas'} with new values; every answer is worked out and checked by SymPy.
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-2 text-ink-2">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary-600" aria-hidden />
                <span>
                  <strong className="text-ink">LLM method.</strong> No formula template for this topic. The model writes questions and three samples must agree on the answer.
                </span>
              </p>
            )}
            <p className="mt-1.5 pl-6 text-caption text-ink-3">{bankCount} active questions on this topic already.</p>
          </div>
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Difficulty</legend>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
            {(['mixed', 'easy', 'medium', 'hard'] as const).map((l) => (
              <label key={l} className={cn('flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600/30', difficulty === l ? 'bg-card text-ink shadow-card' : 'text-ink-3 hover:text-ink')}>
                <input type="radio" name="ai-difficulty" className="sr-only" checked={difficulty === l} onChange={() => setDifficulty(l)} />
                {l === 'mixed' ? 'Mixed' : DIFFICULTY[l].label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold" id="count-label">
              How many
            </p>
            <div className="inline-flex items-center rounded-xl border border-line-strong" role="group" aria-labelledby="count-label">
              <button type="button" className="flex size-10 items-center justify-center text-ink-2 hover:bg-gray-50 disabled:opacity-40" aria-label="Fewer" disabled={count <= 1} onClick={() => setCount(count - 1)}>
                <Minus className="size-4" />
              </button>
              <output className="tabular w-10 text-center font-semibold" aria-live="polite">
                {count}
              </output>
              <button type="button" className="flex size-10 items-center justify-center text-ink-2 hover:bg-gray-50 disabled:opacity-40" aria-label="More" disabled={count >= 20} onClick={() => setCount(count + 1)}>
                <Plus className="size-4" />
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Estimated cost</p>
            <p className={cn('tabular font-display text-lg font-semibold', over && 'text-danger-text')}>{topicId ? `${calls} LLM calls` : '—'}</p>
          </div>
        </div>
        {over && (
          <p className="flex items-start gap-2 rounded-xl bg-danger-subtle/70 p-3 text-sm text-danger-text" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Only {left} calls are left until the limit resets. Ask for fewer questions.
          </p>
        )}
        <Button block leftIcon={<Sparkles />} disabled={over} onClick={start}>
          Generate {count} {count === 1 ? 'question' : 'questions'}
        </Button>
      </div>
    </Card>
  )
}

function JobRow({ j, topic, chapter, by, onOpen, onRetry }: { j: AiJob; topic: string; chapter: string; by: string; onOpen: () => void; onRetry: () => void }) {
  const accepted = j.items.filter((i) => i.outcome === 'accepted')
  const pending = accepted.filter((i) => i.state === 'pending').length
  const approved = j.items.filter((i) => i.state === 'approved').length
  const rejected = j.items.length - accepted.length
  return (
    <li className={cn('flex flex-wrap items-center gap-4 px-5 py-4', j.status === 'done' && 'cursor-pointer hover:bg-gray-50/80')} onClick={j.status === 'done' ? onOpen : undefined}>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', j.status === 'failed' ? 'bg-danger-subtle text-danger-text' : j.status === 'running' ? 'bg-primary-50 text-primary-600' : pending ? 'bg-gold-50 text-gold-700' : 'bg-success-subtle text-success-text')}>
        {j.status === 'failed' ? <XCircle className="size-5" /> : j.status === 'running' ? <Sparkles className="size-5 animate-pulse" /> : pending ? <FlaskConical className="size-5" /> : <CheckCircle2 className="size-5" />}
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="truncate font-semibold">{topic}</p>
        <p className="truncate text-sm text-ink-2">
          {SUBJECT_NAME[j.subject]} · {chapter}
        </p>
        <p className="truncate text-caption text-ink-3">
          {j.count} questions, {j.difficulty === 'mixed' ? 'mixed difficulty' : DIFFICULTY[j.difficulty].label.toLowerCase()} · {by} · {formatRelative(j.createdAt)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {j.status === 'running' && (
          <div className="w-44">
            <p className="mb-1 flex justify-between text-caption font-semibold text-ink-2">
              <span>Generating and checking</span>
              <span className="tabular">{j.progress}%</span>
            </p>
            <ProgressBar value={j.progress} size="xs" label="Job progress" />
          </div>
        )}
        {j.status === 'failed' && (
          <>
            <span className="text-sm text-danger-text">The model stopped answering at {j.progress}%.</span>
            <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} onClick={(e) => (e.stopPropagation(), onRetry())}>
              Run again
            </Button>
          </>
        )}
        {j.status === 'done' && (
          <>
            <span className="flex gap-1.5">
              <Badge tone="success">{accepted.length} passed</Badge>
              {rejected > 0 && <Badge tone="neutral">{rejected} rejected</Badge>}
            </span>
            {pending ? (
              <Button size="sm" onClick={(e) => (e.stopPropagation(), onOpen())}>
                Review {pending}
              </Button>
            ) : (
              <span className="w-28 text-right text-sm text-ink-3">{approved} added</span>
            )}
          </>
        )}
      </div>
    </li>
  )
}

function JobResults({ job }: { job: AiJob }) {
  const { user } = useAdmin()
  const [sel, setSel] = useState<string[]>([])
  const pending = job.items.filter((i) => i.outcome === 'accepted' && i.state === 'pending')
  const decide = (ids: string[], d: 'approved' | 'discarded') => {
    decideItems(job.id, ids, d, user.id)
    setSel([])
    toast.success(d === 'approved' ? `${ids.length} ${ids.length === 1 ? 'question' : 'questions'} added to the bank` : `${ids.length} discarded`)
  }
  const accepted = job.items.filter((i) => i.outcome === 'accepted')
  const rejected = job.items.filter((i) => i.outcome === 'rejected')
  return (
    <div className="space-y-6">
      {pending.length > 0 ? (
        <div className="sticky -top-6 z-10 -mx-6 -mt-6 flex flex-wrap items-center gap-2 border-b border-line bg-card/95 px-6 py-3 backdrop-blur">
          <label className="mr-auto flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-primary-600" checked={sel.length === pending.length} onChange={(e) => setSel(e.target.checked ? pending.map((p) => p.id) : [])} />
            {sel.length ? `${sel.length} selected` : `Select all ${pending.length} waiting`}
          </label>
          <Button size="sm" variant="secondary" leftIcon={<X />} disabled={!sel.length} onClick={() => decide(sel, 'discarded')}>
            Discard
          </Button>
          <Button size="sm" leftIcon={<Check />} disabled={!sel.length} onClick={() => decide(sel, 'approved')}>
            Add to bank
          </Button>
        </div>
      ) : (
        <Banner tone="success" title="Review finished">
          {job.items.filter((i) => i.state === 'approved').length} questions from this job are in the bank.
        </Banner>
      )}

      <section>
        <h3 className="font-display text-base font-semibold">Passed the checks ({accepted.length})</h3>
        <ul className="mt-3 space-y-3">
          {accepted.map((it) => (
            <ResultItem key={it.id} it={it} selected={sel.includes(it.id)} onSelect={(v) => setSel(v ? [...sel, it.id] : sel.filter((x) => x !== it.id))} onDecide={(d) => decide([it.id], d)} />
          ))}
        </ul>
      </section>
      {rejected.length > 0 && (
        <section>
          <h3 className="font-display text-base font-semibold">Rejected ({rejected.length})</h3>
          <p className="text-sm text-ink-3">These never reach the bank. They are shown so you can see why.</p>
          <ul className="mt-3 space-y-3">
            {rejected.map((it) => (
              <ResultItem key={it.id} it={it} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function ResultItem({ it, selected, onSelect, onDecide }: { it: AiItem; selected?: boolean; onSelect?: (v: boolean) => void; onDecide?: (d: 'approved' | 'discarded') => void }) {
  const q = it.question
  const waiting = it.outcome === 'accepted' && it.state === 'pending'
  return (
    <li className={cn('rounded-2xl border p-4', it.outcome === 'rejected' ? 'border-line bg-gray-50/70' : selected ? 'border-primary-400 bg-primary-50/40' : 'border-line')}>
      <div className="flex items-start gap-3">
        {waiting && onSelect && <input type="checkbox" aria-label="Select question" className="mt-1 size-4 shrink-0 accent-primary-600" checked={selected} onChange={(e) => onSelect(e.target.checked)} />}
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">{q.type === 'mcq' ? 'MCQ' : 'Numerical'}</Badge>
            <DifficultyBadge value={q.difficulty} />
            {it.outcome === 'accepted' ? <VerificationBadge value={q.verification} /> : <Badge tone="danger" icon={<XCircle aria-hidden />}>{REJECT_REASON[it.reason ?? 'unverified']}</Badge>}
            {it.state === 'approved' && <Badge tone="success" icon={<Check aria-hidden />}>Added</Badge>}
            {it.state === 'discarded' && it.outcome === 'accepted' && <Badge tone="neutral">Discarded</Badge>}
          </div>
          <RichText text={q.stem} className="text-ink" />
          {q.type === 'mcq' && q.options && (
            <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {q.options.map((o, i) => (
                <li key={i} className={cn('flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-sm', i === q.answer ? 'bg-success-subtle/70 font-medium' : 'bg-card ring-1 ring-line')}>
                  <span className="font-bold text-ink-3">{String.fromCharCode(65 + i)}</span>
                  <RichText as="span" text={o} />
                </li>
              ))}
            </ol>
          )}
          {q.type === 'numerical' && (
            <p className="mt-2 text-sm">
              Answer: <strong className="tabular">{q.answer}</strong> {q.unit}
            </p>
          )}
          {it.duplicateOf && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-3">
              <Copy className="size-4" aria-hidden /> Matches{' '}
              <Link to={`/admin/questions/${it.duplicateOf}`} className="font-mono text-[13px] text-primary-700 hover:underline">
                {it.duplicateOf}
              </Link>
            </p>
          )}
        </div>
        {waiting && onDecide && (
          <div className="flex shrink-0 flex-col gap-1.5">
            <Button size="sm" leftIcon={<Check />} onClick={() => onDecide('approved')}>
              Add
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onDecide('discarded')}>
              Discard
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}

/* ------------------------------------------------------------------ templates */

interface TRow {
  t: Template
  subject: SubjectId
  chapter: string
  bank: number
  active: boolean
}

function TemplatesTab() {
  const { user } = useAdmin()
  const state = useDb((d) => d.templateState)
  const chapters = useDb((d) => new Map(d.chapters.map((c) => [c.id, c.name])))
  const counts = useDb((d) => {
    const m = new Map<string, number>()
    for (const q of d.questions) if (q.templateId && !q.chapterId.startsWith('msb-')) m.set(q.templateId, (m.get(q.templateId) ?? 0) + 1)
    return m
  })
  const [q, setQ] = useState('')
  const [subject, setSubject] = useState<'all' | SubjectId>('all')
  const [status, setStatus] = useState<'all' | 'on' | 'off'>('all')
  const [open, setOpen] = useState<Template | null>(null)

  const rows: TRow[] = useMemo(() => {
    const s = q.trim().toLowerCase()
    return TEMPLATES.map((t) => ({ t, subject: PREFIX_SUBJECT[t.chapterId.slice(0, 3)], chapter: chapters.get(t.chapterId) ?? t.chapterId, bank: counts.get(t.id) ?? 0, active: state[t.id]?.active !== false }))
      .filter((r) => subject === 'all' || r.subject === subject)
      .filter((r) => status === 'all' || (status === 'on') === r.active)
      .filter((r) => !s || r.t.name.toLowerCase().includes(s) || r.t.topic.toLowerCase().includes(s) || r.chapter.toLowerCase().includes(s))
  }, [q, subject, status, state, chapters, counts])

  const toggle = (t: Template, active: boolean) => {
    db.update((d) => {
      d.templateState[t.id] = { active }
      audit(d, user.id, 'ai', active ? 'Switched template on' : 'Switched template off', t.name, '/admin/ai?tab=templates')
    })
    toast.success(active ? 'Template switched on' : 'Template switched off', { description: active ? 'New jobs on this topic can use it.' : 'New jobs will not use it. Questions already in the bank stay.' })
  }

  const columns: Column<TRow>[] = [
    {
      key: 'name',
      header: 'Template',
      sortValue: (r) => r.t.name,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-semibold">{r.t.name}</p>
          <p className="truncate text-caption text-ink-3">
            {SUBJECT_NAME[r.subject]} · {r.chapter} · {r.t.topic}
          </p>
        </div>
      ),
    },
    { key: 'formula', header: 'Formula', cell: (r) => <Tex className="whitespace-nowrap text-sm">{r.t.formula}</Tex> },
    { key: 'type', header: 'Type', sortValue: (r) => r.t.type, cell: (r) => <span className="text-sm text-ink-2">{r.t.type === 'mcq' ? 'MCQ' : 'Numerical'}</span> },
    { key: 'difficulty', header: 'Difficulty', sortValue: (r) => ['easy', 'medium', 'hard'].indexOf(r.t.difficulty), cell: (r) => <DifficultyBadge value={r.t.difficulty} /> },
    { key: 'vary', header: 'New values', optional: true, cell: (r) => (r.t.vary != null ? <Badge tone="success">Can vary</Badge> : <Badge tone="neutral">Fixed set</Badge>) },
    { key: 'bank', header: 'In bank', align: 'right', sortValue: (r) => r.bank, cell: (r) => <span className="tabular text-sm">{r.bank}</span> },
    {
      key: 'active',
      header: 'Active',
      align: 'right',
      cell: (r) => (
        <span onClick={(e) => e.stopPropagation()} className="inline-flex">
          <Switch checked={r.active} onCheckedChange={(v) => toggle(r.t, v)} label={<span className="sr-only">{r.active ? 'Switch off' : 'Switch on'} {r.t.name}</span>} />
        </span>
      ),
    },
  ]

  const off = TEMPLATES.filter((t) => state[t.id]?.active === false).length
  return (
    <div>
      <p className="mb-4 max-w-3xl text-ink-2">
        A template is a formula with sets of values. The studio picks new values, computes the answer and checks it with SymPy, so template questions are always right. {off > 0 && `${off} ${off === 1 ? 'template is' : 'templates are'} switched off.`}
      </p>
      <DataTable
        caption="Question templates"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.t.id}
        onRowClick={(r) => setOpen(r.t)}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput size="sm" className="w-64" placeholder="Search templates or topics" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search templates" />
            <FilterSelect label="Subject" value={subject} onChange={setSubject} options={[{ value: 'all', label: 'All subjects' }, { value: 'physics', label: 'Physics' }, { value: 'chemistry', label: 'Chemistry' }, { value: 'maths', label: 'Maths' }]} />
            <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'all', label: 'On and off' }, { value: 'on', label: 'Switched on' }, { value: 'off', label: 'Switched off' }]} />
          </div>
        }
        empty={<EmptyState icon={<Sigma />} title="No templates match" compact />}
      />
      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)} width="lg" title={open?.name ?? ''} description={open ? `${chapters.get(open.chapterId) ?? ''} · ${open.topic}` : undefined}>
        {open && <TemplateDetails t={open} active={state[open.id]?.active !== false} onToggle={(v) => toggle(open, v)} />}
      </Drawer>
    </div>
  )
}

function TemplateDetails({ t, active, onToggle }: { t: Template; active: boolean; onToggle: (v: boolean) => void }) {
  const [i, setI] = useState(0)
  const sample = useMemo(() => {
    const out = t.make(t.cases[i % t.cases.length], i)
    return { type: t.type, stem: out.stem, options: out.options, answer: out.answer, unit: out.unit, tolerance: out.tolerance, solution: out.solution, distractors: out.distractors }
  }, [t, i])
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4">
        <Switch checked={active} onCheckedChange={onToggle} label="Use this template" description="When it is off, new jobs on this topic skip it." />
      </div>
      <section>
        <h3 className="text-caption font-bold uppercase tracking-wide text-ink-3">Formula</h3>
        <div className="mt-2 rounded-2xl bg-gray-50 px-4 ring-1 ring-line">
          <Tex block className="text-lg">
            {t.formula}
          </Tex>
        </div>
        <p className="mt-2 text-sm text-ink-3">
          {t.cases.length} value sets · {t.vary != null ? 'the studio can scale the values to make new questions' : 'used as written, the values are not scaled'}
        </p>
      </section>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-caption font-bold uppercase tracking-wide text-ink-3">Sample question</h3>
          <Button size="sm" variant="ghost" leftIcon={<RotateCcw />} onClick={() => setI(i + 1)} disabled={t.cases.length < 2}>
            Next value set
          </Button>
        </div>
        <div className="mt-2 rounded-2xl border border-line p-4">
          <StudentQuestion key={i} q={sample} showAnswer />
        </div>
      </section>
    </div>
  )
}
