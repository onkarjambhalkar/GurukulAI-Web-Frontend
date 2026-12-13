import { useMemo, useRef, useState, type DragEvent } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, BookOpen, ChevronRight, FileUp, GripVertical, Layers, Plus, Save, Star, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { Board, Chapter, ClassLevel, ExamId, SubjectId, Topic } from '@/data/types'
import { EXAM_META, SUBJECT_NAME, subjectsFor } from '@/data/types'
import { audit } from '@/data/services/reports'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Field, Input, SearchInput, Select, Textarea } from '@/components/ui/field'
import { ChipGroup } from '@/components/ui/misc'
import { Modal, Switch } from '@/components/ui/overlay'
import { cn, uid } from '@/lib/utils'
import { AdminHeader, ExportButton, exportCsv, useAdmin, useUnsavedChanges } from '../parts'

type Sel = { chapterId: string; topicId?: string } | null

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const PREFIX: Record<SubjectId, string> = { physics: 'phy', chemistry: 'che', maths: 'mat', biology: 'bio' }

function subjectsOf(exam: ExamId): SubjectId[] {
  return exam === 'CET' ? ['physics', 'chemistry', 'maths', 'biology'] : subjectsFor(exam)
}

function chapterErrors(c: Chapter, all: Chapter[]) {
  const e: Record<string, string> = {}
  const name = c.name.trim()
  if (name.length < 2) e.name = 'Enter the chapter name.'
  else if (all.some((x) => x.id !== c.id && x.subject === c.subject && x.classLevel === c.classLevel && x.board === c.board && x.name.trim().toLowerCase() === name.toLowerCase())) e.name = 'Another chapter in this book has the same name.'
  if (!Number.isFinite(c.weightage) || c.weightage < 0 || c.weightage > 30) e.weightage = 'Use a number from 0 to 30.'
  for (const [ex, v] of Object.entries(c.weightageByExam ?? {})) if (!Number.isFinite(v) || (v as number) < 0 || (v as number) > 30) e[`w-${ex}`] = 'Use a number from 0 to 30.'
  c.topics.forEach((t) => {
    if (t.name.trim().length < 2) e[`t-${t.id}`] = 'Enter the topic name.'
    else if (!Number.isFinite(t.weightage) || t.weightage < 0 || t.weightage > 30) e[`t-${t.id}`] = 'Weightage must be 0 to 30.'
  })
  if (!c.topics.length) e.topics = 'A chapter needs at least one topic.'
  return e
}

/** AD-02 Syllabus: Exam → Class → Subject → Chapter → Topic tree with an editor panel. */
export default function SyllabusPage() {
  usePageMeta({ title: 'Syllabus', hideDesktopTitle: true })
  const { user } = useAdmin()
  const chapters = useDb((d) => d.chapters)
  const studentsByExam = useDb((d) => Object.fromEntries((['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => [e, d.students.filter((s) => s.exam === e).length])) as Record<ExamId, number>)
  const [exam, setExam] = useState<ExamId>('JEE')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<string>>(() => new Set(['JEE:12', 'JEE:12:physics']))
  const [sel, setSel] = useState<Sel>({ chapterId: 'phy-12-current-electricity' })
  const [draft, setDraft] = useState<Chapter | null>(() => chapters.find((c) => c.id === 'phy-12-current-electricity') ?? null)
  const [pending, setPending] = useState<Sel | 'exam' | null>(null)
  const [pendingExam, setPendingExam] = useState<ExamId | null>(null)
  const [confirmSave, setConfirmSave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [addOpen, setAddOpen] = useState<null | { subject: SubjectId; classLevel: ClassLevel }>(null)
  const [showErrors, setShowErrors] = useState(false)
  const dragId = useRef<string | null>(null)

  const saved = draft ? chapters.find((c) => c.id === draft.id) : undefined
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved)
  const { prompt } = useUnsavedChanges(dirty)
  const errors = draft ? chapterErrors(draft, chapters) : {}

  const board: Board = EXAM_META[exam].board
  const inExam = useMemo(() => chapters.filter((c) => c.exams.includes(exam) && c.board === board), [chapters, exam, board])
  const term = q.trim().toLowerCase()
  const matches = (c: Chapter) => !term || c.name.toLowerCase().includes(term) || c.topics.some((t) => t.name.toLowerCase().includes(term))

  const toggle = (k: string) => setOpen((s) => (s.has(k) ? (s.delete(k), new Set(s)) : new Set(s.add(k))))

  const choose = (next: Sel) => {
    if (dirty) return setPending(next)
    applySel(next)
  }
  const applySel = (next: Sel) => {
    setSel(next)
    setShowErrors(false)
    setDraft(next ? structuredClone(chapters.find((c) => c.id === next.chapterId) ?? null) : null)
  }
  const switchExam = (e: ExamId) => {
    if (dirty) {
      setPendingExam(e)
      setPending('exam')
      return
    }
    setExam(e)
    setOpen(new Set([`${e}:12`]))
    applySel(null)
  }

  /* ---------------------------------------------------------------- saving */

  const changedPlanner = draft && saved ? JSON.stringify([draft.weightage, draft.weightageByExam, draft.prerequisites, draft.topics.map((t) => [t.weightage, t.prerequisites])]) !== JSON.stringify([saved.weightage, saved.weightageByExam, saved.prerequisites, saved.topics.map((t) => [t.weightage, t.prerequisites])]) : false

  const trySave = () => {
    setShowErrors(true)
    if (Object.keys(errors).length) return toast.error('Fix the highlighted fields first.')
    if (changedPlanner) setConfirmSave(true)
    else doSave()
  }
  const doSave = () => {
    if (!draft) return
    db.update((d) => {
      const i = d.chapters.findIndex((c) => c.id === draft.id)
      d.chapters[i] = { ...draft, name: draft.name.trim(), topics: draft.topics.map((t) => ({ ...t, name: t.name.trim() })) }
      audit(d, user.id, 'syllabus', changedPlanner ? 'Changed weightage or prerequisites' : 'Edited chapter', `${draft.name} (Class ${draft.classLevel} ${SUBJECT_NAME[draft.subject]})`, '/admin/syllabus')
    })
    setShowErrors(false)
    toast.success('Chapter saved', { description: changedPlanner ? 'The planner uses the new values from the next plan.' : undefined })
  }

  const reorder = (subject: SubjectId, classLevel: ClassLevel, fromId: string, toId: string) => {
    if (fromId === toId) return
    db.update((d) => {
      const group = d.chapters.filter((c) => c.subject === subject && c.classLevel === classLevel && c.board === board).sort((a, b) => a.order - b.order)
      const from = group.findIndex((c) => c.id === fromId)
      const to = group.findIndex((c) => c.id === toId)
      if (from < 0 || to < 0) return
      const [m] = group.splice(from, 1)
      group.splice(to, 0, m)
      group.forEach((c, i) => (c.order = i + 1))
      audit(d, user.id, 'syllabus', 'Reordered chapters', `Class ${classLevel} ${SUBJECT_NAME[subject]} (${board})`, '/admin/syllabus')
    })
    if (draft) setDraft((x) => (x ? { ...x, order: db.get().chapters.find((c) => c.id === x.id)?.order ?? x.order } : x))
    toast.success('Order saved')
  }

  const moveTopic = (i: number, dir: -1 | 1) =>
    setDraft((c) => {
      if (!c) return c
      const t = [...c.topics]
      const j = i + dir
      if (j < 0 || j >= t.length) return c
      ;[t[i], t[j]] = [t[j], t[i]]
      return { ...c, topics: t }
    })

  const setTopic = (id: string, patch: Partial<Topic>) => setDraft((c) => (c ? { ...c, topics: c.topics.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : c))

  const topicSum = draft ? Number(draft.topics.reduce((n, t) => n + (Number.isFinite(t.weightage) ? t.weightage : 0), 0).toFixed(1)) : 0
  const sameSubject = draft ? chapters.filter((c) => c.subject === draft.subject && c.board === draft.board && c.id !== draft.id).sort((a, b) => a.classLevel - b.classLevel || a.order - b.order) : []
  const selTopic = draft && sel?.topicId ? draft.topics.find((t) => t.id === sel.topicId) : undefined
  const subjectTopics = draft ? chapters.filter((c) => c.subject === draft.subject && c.board === draft.board).flatMap((c) => c.topics.map((t) => ({ ...t, chapter: c.name }))) : []

  const exportRows = () =>
    exportCsv(
      `syllabus-${exam.toLowerCase()}`,
      inExam
        .sort((a, b) => a.subject.localeCompare(b.subject) || a.classLevel - b.classLevel || a.order - b.order)
        .flatMap((c) => c.topics.map((t) => ({ exam, board: c.board, class: c.classLevel, subject: SUBJECT_NAME[c.subject], chapter_order: c.order, chapter: c.name, chapter_weightage: c.weightageByExam?.[exam] ?? c.weightage, topic: t.name, topic_weightage: t.weightage, starter: c.starter ? 'yes' : '' }))),
    )

  return (
    <div>
      {prompt}
      <AdminHeader
        title="Syllabus"
        subtitle="Chapters and topics for each exam, with the weightage and prerequisites the planner uses."
        actions={
          <>
            <ExportButton onClick={exportRows} label="Export" />
            <Button variant="secondary" size="sm" leftIcon={<FileUp />} onClick={() => setImportOpen(true)}>
              Import CSV
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ChipGroup
          label="Exam"
          value={exam}
          onChange={switchExam}
          options={(['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => ({ value: e, label: `${EXAM_META[e].name} · ${EXAM_META[e].board}`, count: chapters.filter((c) => c.exams.includes(e)).length }))}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start">
        {/* Tree */}
        <Card padded={false} className="xl:sticky xl:top-24">
          <div className="border-b border-line p-3">
            <SearchInput size="sm" placeholder="Search chapters and topics" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chapters and topics" />
          </div>
          <div role="tree" aria-label={`${EXAM_META[exam].name} syllabus`} className="max-h-[calc(100dvh-300px)] overflow-y-auto p-2">
            {([11, 12] as ClassLevel[]).map((cl) => {
              const ck = `${exam}:${cl}`
              const clOpen = open.has(ck) || !!term
              return (
                <div key={cl} role="treeitem" aria-expanded={clOpen} aria-selected={false}>
                  <button onClick={() => toggle(ck)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-bold text-ink hover:bg-gray-50">
                    <ChevronRight className={cn('size-4 text-ink-3 transition-transform', clOpen && 'rotate-90')} aria-hidden />
                    Class {cl}
                  </button>
                  {clOpen && (
                    <div role="group" className="ml-3 border-l border-line pl-2">
                      {subjectsOf(exam).map((subject) => {
                        const sk = `${ck}:${subject}`
                        const list = inExam.filter((c) => c.subject === subject && c.classLevel === cl && matches(c)).sort((a, b) => a.order - b.order)
                        if (term && !list.length) return null
                        const sOpen = open.has(sk) || !!term
                        return (
                          <div key={subject} role="treeitem" aria-expanded={sOpen} aria-selected={false}>
                            <div className="group flex items-center">
                              <button onClick={() => toggle(sk)} className="flex h-9 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-ink-2 hover:bg-gray-50">
                                <ChevronRight className={cn('size-4 text-ink-3 transition-transform', sOpen && 'rotate-90')} aria-hidden />
                                {SUBJECT_NAME[subject]}
                                <span className="tabular text-caption font-medium text-ink-3">{list.length}</span>
                              </button>
                              <IconButton label={`Add chapter to Class ${cl} ${SUBJECT_NAME[subject]}`} size="sm" onClick={() => setAddOpen({ subject, classLevel: cl })}>
                                <Plus />
                              </IconButton>
                            </div>
                            {sOpen && (
                              <ul role="group" className="ml-3 border-l border-line pl-1.5">
                                {list.map((c) => {
                                  const cOpen = open.has(c.id) || (!!term && c.topics.some((t) => t.name.toLowerCase().includes(term)))
                                  const isSel = sel?.chapterId === c.id && !sel.topicId
                                  return (
                                    <li
                                      key={c.id}
                                      role="treeitem"
                                      aria-expanded={cOpen}
                                      aria-selected={isSel}
                                      draggable={!term}
                                      onDragStart={(e: DragEvent) => {
                                        dragId.current = c.id
                                        e.dataTransfer.effectAllowed = 'move'
                                      }}
                                      onDragOver={(e) => e.preventDefault()}
                                      onDrop={(e) => {
                                        e.preventDefault()
                                        if (dragId.current) reorder(subject, cl, dragId.current, c.id)
                                        dragId.current = null
                                      }}
                                    >
                                      <div className={cn('group flex items-center rounded-lg', isSel ? 'bg-primary-50 text-primary-800' : 'hover:bg-gray-50')}>
                                        <button onClick={() => toggle(c.id)} className="flex size-7 shrink-0 items-center justify-center text-ink-3" aria-label={cOpen ? 'Collapse' : 'Expand'}>
                                          <ChevronRight className={cn('size-3.5 transition-transform', cOpen && 'rotate-90')} />
                                        </button>
                                        <button onClick={() => choose({ chapterId: c.id })} className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-2 text-left text-sm">
                                          <span className="tabular w-5 shrink-0 text-caption text-ink-3">{c.order}</span>
                                          <span className={cn('truncate', isSel && 'font-semibold')}>{c.name}</span>
                                          {c.starter && <Star className="size-3.5 shrink-0 fill-gold-500 text-gold-500" aria-label="Starter chapter" />}
                                        </button>
                                        {!term && <GripVertical className="mr-1.5 size-4 shrink-0 cursor-grab text-gray-300 group-hover:text-ink-3" aria-hidden />}
                                      </div>
                                      {cOpen && (
                                        <ul role="group" className="mb-1 ml-7 border-l border-line pl-1.5">
                                          {c.topics
                                            .filter((t) => !term || t.name.toLowerCase().includes(term) || c.name.toLowerCase().includes(term))
                                            .map((t) => {
                                              const tSel = sel?.topicId === t.id
                                              return (
                                                <li key={t.id} role="treeitem" aria-selected={tSel}>
                                                  <button onClick={() => choose({ chapterId: c.id, topicId: t.id })} className={cn('block w-full truncate rounded-md px-2 py-1 text-left text-[13px]', tSel ? 'bg-primary-50 font-semibold text-primary-800' : 'text-ink-2 hover:bg-gray-50')}>
                                                    {t.name}
                                                  </button>
                                                </li>
                                              )
                                            })}
                                        </ul>
                                      )}
                                    </li>
                                  )
                                })}
                              </ul>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <p className="border-t border-line px-4 py-2.5 text-caption text-ink-3">Drag a chapter onto another to reorder. {exam !== 'CET' && 'JEE and NEET share the NCERT chapters.'}</p>
        </Card>

        {/* Editor */}
        {!draft ? (
          <Card>
            <EmptyState icon={<Layers />} title="Choose a chapter or topic" body="Select an item in the tree to edit its name, weightage and prerequisites." />
          </Card>
        ) : (
          <Card className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-ink-3">
                  {draft.board} · Class {draft.classLevel} · {SUBJECT_NAME[draft.subject]} · Chapter {draft.order}
                </p>
                <h2 className="t-h2 mt-0.5">{selTopic ? selTopic.name || 'New topic' : draft.name || 'New chapter'}</h2>
              </div>
              <div className="flex items-center gap-2">
                {dirty && <Badge tone="warning">Unsaved changes</Badge>}
                <Button variant="secondary" size="sm" disabled={!dirty} onClick={() => (setDraft(structuredClone(saved!)), setShowErrors(false))}>
                  Discard
                </Button>
                <Button size="sm" leftIcon={<Save />} disabled={!dirty} onClick={trySave}>
                  Save
                </Button>
              </div>
            </div>

            {showErrors && Object.keys(errors).length > 0 && (
              <Banner tone="danger" title="Some fields need attention">
                {Object.keys(errors).length} {Object.keys(errors).length === 1 ? 'problem' : 'problems'} to fix before saving.
              </Banner>
            )}

            {selTopic ? (
              <TopicEditor
                topic={selTopic}
                error={showErrors ? errors[`t-${selTopic.id}`] : undefined}
                options={subjectTopics.filter((t) => t.id !== selTopic.id)}
                onChange={(p) => setTopic(selTopic.id, p)}
                onBack={() => choose({ chapterId: draft.id })}
              />
            ) : (
              <>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Field label="Chapter name" required error={showErrors ? errors.name : undefined}>
                    {(id, describedBy, invalid) => <Input id={id} aria-describedby={describedBy} invalid={invalid} value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}
                  </Field>
                  <Field label="Board" hint="NCERT for JEE and NEET; Maharashtra Board for MHT-CET.">
                    {(id, describedBy) => (
                      <Select id={id} aria-describedby={describedBy} value={draft.board} onChange={(e) => setDraft({ ...draft, board: e.target.value as Board })}>
                        <option value="NCERT">NCERT</option>
                        <option value="Maharashtra Board">Maharashtra Board</option>
                      </Select>
                    )}
                  </Field>
                </div>

                <section>
                  <h3 className="font-display text-base font-semibold">Weightage per exam</h3>
                  <p className="text-sm text-ink-3">Expected marks out of 100 in a subject paper. The planner ranks topics with it.</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    {draft.exams.map((ex) => {
                      const v = draft.weightageByExam?.[ex] ?? draft.weightage
                      return (
                        <Field key={ex} label={EXAM_META[ex].name} error={showErrors ? errors[`w-${ex}`] ?? (ex === draft.exams[0] ? errors.weightage : undefined) : undefined}>
                          {(id, describedBy, invalid) => (
                            <div className="relative">
                              <Input
                                id={id}
                                aria-describedby={describedBy}
                                invalid={invalid}
                                type="number"
                                step={0.5}
                                min={0}
                                max={30}
                                value={Number.isFinite(v) ? v : ''}
                                onChange={(e) => {
                                  const n = e.target.value === '' ? NaN : Number(e.target.value)
                                  if (ex === draft.exams[0]) setDraft({ ...draft, weightage: n, weightageByExam: { ...draft.weightageByExam, [ex]: undefined } })
                                  else setDraft({ ...draft, weightageByExam: { ...draft.weightageByExam, [ex]: n } })
                                }}
                                className="pr-16"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-3">marks</span>
                            </div>
                          )}
                        </Field>
                      )
                    })}
                  </div>
                </section>

                <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line p-4">
                  <Switch
                    checked={!!draft.starter}
                    onCheckedChange={(v) => setDraft({ ...draft, starter: v })}
                    label="Starter chapter"
                    description="New students begin here: the starter plan uses these chapters before the first weekly test."
                  />
                </section>

                <section>
                  <h3 className="font-display text-base font-semibold">Prerequisite chapters</h3>
                  <p className="text-sm text-ink-3">The planner suggests these first when the student is weak in them.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(draft.prerequisites ?? []).map((pid) => (
                      <span key={pid} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary-50 pl-3 pr-1 text-sm font-semibold text-primary-800">
                        {chapters.find((c) => c.id === pid)?.name ?? pid}
                        <button className="flex size-6 items-center justify-center rounded-full hover:bg-primary-100" aria-label="Remove prerequisite" onClick={() => setDraft({ ...draft, prerequisites: draft.prerequisites?.filter((x) => x !== pid) })}>
                          <X className="size-3.5" />
                        </button>
                      </span>
                    ))}
                    <Select
                      size="sm"
                      className="w-64"
                      aria-label="Add prerequisite chapter"
                      value=""
                      onChange={(e) => e.target.value && setDraft({ ...draft, prerequisites: [...(draft.prerequisites ?? []), e.target.value] })}
                    >
                      <option value="">Add a chapter…</option>
                      {sameSubject
                        .filter((c) => !draft.prerequisites?.includes(c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Class {c.classLevel} · {c.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                </section>

                <section>
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold">Topics</h3>
                      <p className={cn('text-sm', Math.abs(topicSum - draft.weightage) > 0.6 ? 'font-medium text-warning-text' : 'text-ink-3')}>
                        Topic weightages add up to <span className="tabular">{topicSum}</span> of <span className="tabular">{Number.isFinite(draft.weightage) ? draft.weightage : '—'}</span> marks
                        {Math.abs(topicSum - draft.weightage) > 0.6 && ' (check the split)'}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Plus />}
                      onClick={() => {
                        const t: Topic = { id: `${draft.id}--new-${uid('t').slice(-5)}`, chapterId: draft.id, name: '', weightage: 0 }
                        setDraft({ ...draft, topics: [...draft.topics, t] })
                      }}
                    >
                      Add topic
                    </Button>
                  </div>
                  {showErrors && errors.topics && <p className="mt-2 text-sm font-medium text-danger-text">{errors.topics}</p>}
                  <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
                    {draft.topics.map((t, i) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                        <span className="tabular w-6 text-center text-caption font-semibold text-ink-3">{i + 1}</span>
                        <Input
                          aria-label={`Topic ${i + 1} name`}
                          invalid={showErrors && !!errors[`t-${t.id}`]}
                          value={t.name}
                          placeholder="Topic name"
                          onChange={(e) => setTopic(t.id, { name: e.target.value })}
                          className="h-10 min-w-0 flex-1 basis-48"
                        />
                        <div className="relative w-28">
                          <Input aria-label={`Topic ${i + 1} weightage`} type="number" step={0.1} min={0} max={30} className="h-10 pr-12" value={Number.isFinite(t.weightage) ? t.weightage : ''} onChange={(e) => setTopic(t.id, { weightage: e.target.value === '' ? NaN : Number(e.target.value) })} />
                          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-caption text-ink-3">marks</span>
                        </div>
                        <IconButton label="Move topic up" size="sm" disabled={i === 0} onClick={() => moveTopic(i, -1)}>
                          <ArrowUp />
                        </IconButton>
                        <IconButton label="Move topic down" size="sm" disabled={i === draft.topics.length - 1} onClick={() => moveTopic(i, 1)}>
                          <ArrowDown />
                        </IconButton>
                        <IconButton label="Edit topic details" size="sm" onClick={() => choose({ chapterId: draft.id, topicId: t.id })} disabled={dirty && !saved?.topics.some((x) => x.id === t.id)}>
                          <BookOpen />
                        </IconButton>
                        <IconButton label="Remove topic" size="sm" onClick={() => setDraft({ ...draft, topics: draft.topics.filter((x) => x.id !== t.id) })}>
                          <Trash2 />
                        </IconButton>
                        {showErrors && errors[`t-${t.id}`] && <p className="w-full pl-8 text-sm font-medium text-danger-text">{errors[`t-${t.id}`]}</p>}
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="flex justify-end border-t border-line pt-4">
                  <Button variant="ghost" className="text-danger-text hover:bg-danger-subtle" leftIcon={<Trash2 />} onClick={() => setConfirmDelete(true)}>
                    Delete chapter
                  </Button>
                </div>
              </>
            )}
          </Card>
        )}
      </div>

      {/* Leaving the current item with unsaved changes */}
      <Modal
        open={!!pending}
        onOpenChange={(o) => !o && (setPending(null), setPendingExam(null))}
        title="Discard unsaved changes?"
        description={`Your changes to ${draft?.name || 'this chapter'} are not saved.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => (setPending(null), setPendingExam(null))}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (pending === 'exam' && pendingExam) {
                  setExam(pendingExam)
                  setOpen(new Set([`${pendingExam}:12`]))
                  applySel(null)
                } else applySel(pending as Sel)
                setPending(null)
                setPendingExam(null)
              }}
            >
              Discard
            </Button>
          </>
        }
      />

      {/* Planner warning */}
      <Modal
        open={confirmSave}
        onOpenChange={setConfirmSave}
        title="This changes how plans are made"
        description="Weightage and prerequisites feed the planner directly. New plans for every student studying this chapter will use the new values."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmSave(false)}>
              Cancel
            </Button>
            <Button onClick={() => (setConfirmSave(false), doSave())}>Save anyway</Button>
          </>
        }
      >
        {draft && (
          <div className="flex items-start gap-3 rounded-2xl bg-warning-subtle/70 p-3.5 text-sm text-warning-text">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p>
              {draft.exams.map((e) => `${studentsByExam[e]} ${EXAM_META[e].name}`).join(' and ')} students study {draft.name}. Plans already approved do not change.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${draft?.name}?`}
        description="The chapter and its topics are removed from the syllabus. Questions and notes stay in the bank but are no longer shown to students. This cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!draft) return
                db.update((d) => {
                  d.chapters = d.chapters.filter((c) => c.id !== draft.id)
                  audit(d, user.id, 'syllabus', 'Deleted chapter', `${draft.name} (Class ${draft.classLevel} ${SUBJECT_NAME[draft.subject]})`, '/admin/syllabus')
                })
                setConfirmDelete(false)
                applySel(null)
                toast.success('Chapter deleted')
              }}
            >
              Delete chapter
            </Button>
          </>
        }
      />

      {addOpen && (
        <AddChapterModal
          exam={exam}
          board={board}
          {...addOpen}
          existing={chapters}
          onClose={() => setAddOpen(null)}
          onAdd={(c) => {
            db.update((d) => {
              d.chapters.push(c)
              audit(d, user.id, 'syllabus', 'Added chapter', `${c.name} (Class ${c.classLevel} ${SUBJECT_NAME[c.subject]})`, '/admin/syllabus')
            })
            setAddOpen(null)
            setOpen((s) => new Set([...s, `${exam}:${c.classLevel}`, `${exam}:${c.classLevel}:${c.subject}`, c.id]))
            applySel({ chapterId: c.id })
            toast.success('Chapter added', { description: 'Add its topics and weightage next.' })
          }}
        />
      )}
      {importOpen && (
        <ImportModal
          exam={exam}
          board={board}
          existing={chapters}
          onClose={() => setImportOpen(false)}
          onImport={(list, topicsAdded) => {
            db.update((d) => {
              for (const c of list) {
                const i = d.chapters.findIndex((x) => x.id === c.id)
                if (i >= 0) d.chapters[i] = c
                else d.chapters.push(c)
              }
              audit(d, user.id, 'syllabus', 'Imported syllabus CSV', `${EXAM_META[exam].name} · ${list.length} chapters, ${topicsAdded} topics`, '/admin/syllabus')
            })
            setImportOpen(false)
            toast.success(`Imported ${list.length} chapters`, { description: `${topicsAdded} topics added or updated.` })
          }}
        />
      )}
    </div>
  )
}

function TopicEditor({ topic, error, options, onChange, onBack }: { topic: Topic; error?: string; options: (Topic & { chapter: string })[]; onChange: (p: Partial<Topic>) => void; onBack: () => void }) {
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="text-sm font-semibold text-primary-700 hover:underline">
        ← Back to the chapter
      </button>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_200px]">
        <Field label="Topic name" required error={error}>
          {(id, describedBy, invalid) => <Input id={id} aria-describedby={describedBy} invalid={invalid} value={topic.name} maxLength={80} onChange={(e) => onChange({ name: e.target.value })} />}
        </Field>
        <Field label="Weightage" hint="Expected marks">
          {(id, describedBy) => <Input id={id} aria-describedby={describedBy} type="number" step={0.1} min={0} max={30} value={Number.isFinite(topic.weightage) ? topic.weightage : ''} onChange={(e) => onChange({ weightage: e.target.value === '' ? NaN : Number(e.target.value) })} />}
        </Field>
      </div>
      <section>
        <h3 className="font-display text-base font-semibold">Prerequisite topics</h3>
        <p className="text-sm text-ink-3">Students who are weak in these get them in their plan before this topic.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(topic.prerequisites ?? []).map((pid) => (
            <span key={pid} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary-50 pl-3 pr-1 text-sm font-semibold text-primary-800">
              {options.find((o) => o.id === pid)?.name ?? pid}
              <button className="flex size-6 items-center justify-center rounded-full hover:bg-primary-100" aria-label="Remove prerequisite" onClick={() => onChange({ prerequisites: topic.prerequisites?.filter((x) => x !== pid) })}>
                <X className="size-3.5" />
              </button>
            </span>
          ))}
          <Select size="sm" className="w-72" aria-label="Add prerequisite topic" value="" onChange={(e) => e.target.value && onChange({ prerequisites: [...(topic.prerequisites ?? []), e.target.value] })}>
            <option value="">Add a topic…</option>
            {options
              .filter((o) => !topic.prerequisites?.includes(o.id))
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.chapter} · {o.name}
                </option>
              ))}
          </Select>
        </div>
      </section>
    </div>
  )
}

function AddChapterModal({ exam, board, subject, classLevel, existing, onClose, onAdd }: { exam: ExamId; board: Board; subject: SubjectId; classLevel: ClassLevel; existing: Chapter[]; onClose: () => void; onAdd: (c: Chapter) => void }) {
  const [name, setName] = useState('')
  const [weightage, setWeightage] = useState(3)
  const [touched, setTouched] = useState(false)
  const id = `${board === 'NCERT' ? '' : 'msb-'}${PREFIX[subject]}-${classLevel}-${slug(name)}`
  const err = name.trim().length < 2 ? 'Enter the chapter name.' : existing.some((c) => c.id === id) ? 'This chapter already exists.' : undefined
  const exams: ExamId[] = board === 'NCERT' ? (subject === 'maths' ? ['JEE'] : subject === 'biology' ? ['NEET'] : ['JEE', 'NEET']) : ['CET']
  const order = existing.filter((c) => c.subject === subject && c.classLevel === classLevel && c.board === board).length + 1
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Add a chapter to Class ${classLevel} ${SUBJECT_NAME[subject]}`}
      description={`${board} book. It is added at the end (chapter ${order}); drag it to reorder.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setTouched(true)
              if (err) return
              onAdd({ id, subject, classLevel, name: name.trim(), order, weightage, board, exams, topics: [{ id: `${id}--overview`, chapterId: id, name: 'Overview', weightage }] })
            }}
          >
            Add chapter
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Chapter name" required error={touched ? err : undefined}>
          {(fid, describedBy, invalid) => <Input id={fid} aria-describedby={describedBy} invalid={invalid} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}
        </Field>
        <Field label="Weightage" hint={`Expected marks out of 100 in a ${EXAM_META[exam].name} subject paper`}>
          {(fid, describedBy) => <Input id={fid} aria-describedby={describedBy} type="number" min={0} max={30} step={0.5} value={weightage} onChange={(e) => setWeightage(Number(e.target.value))} />}
        </Field>
      </div>
    </Modal>
  )
}

const SAMPLE = `class,subject,chapter,chapter_weightage,topic,topic_weightage
12,Physics,Current Electricity,5,Drift velocity,1
12,Physics,Semiconductor Electronics,4,Zener diode,1`

function ImportModal({ exam, board, existing, onClose, onImport }: { exam: ExamId; board: Board; existing: Chapter[]; onClose: () => void; onImport: (list: Chapter[], topics: number) => void }) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean)
    if (lines.length < 2) return { chapters: [] as Chapter[], topics: 0, errors: [] as string[], rows: 0 }
    const head = lines[0].split(',').map((h) => h.trim().toLowerCase())
    const need = ['class', 'subject', 'chapter', 'topic']
    const missing = need.filter((n) => !head.includes(n))
    if (missing.length) return { chapters: [], topics: 0, errors: [`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`], rows: 0 }
    const col = (row: string[], n: string) => row[head.indexOf(n)]?.trim() ?? ''
    const map = new Map<string, Chapter>()
    const errors: string[] = []
    let topics = 0
    lines.slice(1).forEach((line, i) => {
      const row = line.split(',')
      const cl = Number(col(row, 'class')) as ClassLevel
      const subject = (Object.keys(SUBJECT_NAME) as SubjectId[]).find((s) => SUBJECT_NAME[s].toLowerCase() === col(row, 'subject').toLowerCase() || s === col(row, 'subject').toLowerCase())
      const cname = col(row, 'chapter')
      const tname = col(row, 'topic')
      if (cl !== 11 && cl !== 12) return errors.push(`Row ${i + 2}: class must be 11 or 12.`)
      if (!subject) return errors.push(`Row ${i + 2}: unknown subject “${col(row, 'subject')}”.`)
      if (!cname || !tname) return errors.push(`Row ${i + 2}: chapter and topic are required.`)
      const id = `${board === 'NCERT' ? '' : 'msb-'}${PREFIX[subject]}-${cl}-${slug(cname)}`
      let c = map.get(id) ?? (existing.find((x) => x.id === id) ? structuredClone(existing.find((x) => x.id === id)!) : undefined)
      if (!c) {
        c = { id, subject, classLevel: cl, name: cname, order: existing.filter((x) => x.subject === subject && x.classLevel === cl && x.board === board).length + 1 + [...map.values()].filter((x) => x.subject === subject && x.classLevel === cl).length, weightage: Number(col(row, 'chapter_weightage')) || 2, board, exams: board === 'NCERT' ? (subject === 'maths' ? ['JEE'] : subject === 'biology' ? ['NEET'] : ['JEE', 'NEET']) : ['CET'], topics: [] }
      }
      const tid = `${id}--${slug(tname)}`
      const tw = Number(col(row, 'topic_weightage')) || 0.5
      const t = c.topics.find((x) => x.id === tid)
      if (t) t.weightage = tw
      else c.topics.push({ id: tid, chapterId: id, name: tname, weightage: tw })
      topics++
      map.set(id, c)
    })
    return { chapters: [...map.values()], topics, errors, rows: lines.length - 1 }
  }, [text, existing, board])

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={`Import syllabus CSV · ${EXAM_META[exam].name}`}
      description="Paste rows or choose a file. Existing chapters are matched by class, subject and name; new topics are added to them."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!parsed.chapters.length || parsed.errors.length > 0} onClick={() => onImport(parsed.chapters, parsed.topics)}>
            Import {parsed.chapters.length ? `${parsed.chapters.length} chapters` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong p-4 text-sm font-semibold text-primary-700 hover:border-primary-300 hover:bg-primary-50/50">
          <FileUp className="size-5" aria-hidden /> Choose a CSV file
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => e.target.files?.[0] && setText(await e.target.files[0].text())} />
        </label>
        <Field label="Or paste CSV" hint={<button type="button" className="font-semibold text-primary-700 hover:underline" onClick={() => setText(SAMPLE)}>Use the sample format</button>}>
          {(id, describedBy) => <Textarea id={id} aria-describedby={describedBy} rows={6} className="font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE} />}
        </Field>
        {parsed.errors.length > 0 && (
          <ul className="space-y-1 rounded-2xl bg-danger-subtle/70 p-3 text-sm text-danger-text" role="alert">
            {parsed.errors.slice(0, 6).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {parsed.chapters.length > 0 && !parsed.errors.length && (
          <div className="rounded-2xl border border-line p-3 text-sm">
            <p className="font-semibold">
              Ready: {parsed.rows} rows → {parsed.chapters.length} chapters
            </p>
            <ul className="mt-2 space-y-1 text-ink-2">
              {parsed.chapters.slice(0, 6).map((c) => (
                <li key={c.id}>
                  Class {c.classLevel} {SUBJECT_NAME[c.subject]} · {c.name} {existing.some((x) => x.id === c.id) ? <Badge tone="info">Update</Badge> : <Badge tone="success">New</Badge>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
