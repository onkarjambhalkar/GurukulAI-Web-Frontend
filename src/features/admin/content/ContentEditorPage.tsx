import { useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowDown, ArrowUp, BookOpen, CheckCircle2, Eye, EyeOff, FileText, Heading2, History, Image, Lightbulb, ListOrdered, Pilcrow, Plus, Save, Send, Sigma, Sparkles, Trash2, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { Chapter, TextbookBlock, TextbookSection } from '@/data/types'
import { SUBJECT_NAME } from '@/data/types'
import type { ContentItem, ContentStatus } from '@/data/seed/admin-content'
import { aiNotesDraft } from '@/data/seed/admin-content'
import { RichText, Tex } from '@/components/common/tex'
import { AiBadge, Badge } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/field'
import { Drawer, Menu, MenuContent, MenuItem, MenuTrigger, Modal } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, sleep, uid } from '@/lib/utils'
import { AdminHeader, useAdmin, useUnsavedChanges } from '../parts'
import { KIND_LABEL, STATUS, publish, publishBlocker, stamp, unpublish } from './actions'
import { StatusBadge } from './ContentLibraryPage'

type NoteDraft = NonNullable<ContentItem['notesDraft']>

const emptyNotes = (chapterId: string): NoteDraft => ({ chapterId, keyIdeas: ['', ''], formulas: [], example: { question: '', steps: [''], answer: '' }, ai: false })

/** AD-05 Notes and textbook editor. */
export default function ContentEditorPage() {
  const { id = '' } = useParams()
  const item = useDb((d) => d.contentItems.find((x) => x.id === id), [id])
  const chapter = useDb((d) => (item ? d.chapters.find((c) => c.id === item.chapterId) : undefined), [item?.chapterId])
  usePageMeta({ title: item && chapter ? `${KIND_LABEL[item.kind]} · ${chapter.name}` : 'Content editor', back: '/admin/content', hideDesktopTitle: true })

  if (item?.kind === 'video') return <Navigate to="/admin/content?kind=video" replace />
  if (!item || !chapter)
    return (
      <Card>
        <EmptyState
          icon={<FileText />}
          title="This content item does not exist"
          body="It may have been removed with its chapter. Go back to the library to find the chapter."
          action={
            <Link to="/admin/content" className="font-semibold text-primary-700 hover:underline">
              Back to the content library
            </Link>
          }
        />
      </Card>
    )
  return item.kind === 'notes' ? <NotesEditor key={item.id} item={item} chapter={chapter} /> : <TextbookEditor key={item.id} item={item} chapter={chapter} />
}

/* ------------------------------------------------------------------ shared header and workflow */

interface WorkflowProps {
  item: ContentItem
  chapter: Chapter
  dirty: boolean
  hasPendingChanges: boolean
  validate: () => string[]
  save: (status: ContentStatus, note: string) => void
  discard: () => void
  extraActions?: ReactNode
}

function useWorkflow({ item, dirty, hasPendingChanges, validate, save, discard }: WorkflowProps) {
  const { user } = useAdmin()
  const [errors, setErrors] = useState<string[]>([])
  const [changesOpen, setChangesOpen] = useState(false)
  const check = () => {
    const e = validate()
    setErrors(e)
    if (e.length) toast.error('Fix the problems listed at the top first.')
    return !e.length
  }
  const live = item.status === 'published'
  const saveDraft = () => {
    save(live ? 'published' : item.status === 'missing' ? 'draft' : item.status, live ? 'Saved changes (not published yet)' : 'Saved draft')
    setErrors([])
    toast.success('Saved', { description: live ? 'Students still see the published version until you publish the changes.' : undefined })
  }
  const sendForReview = () => {
    if (!check()) return
    save('in_review', 'Sent for review')
    toast.success('Sent for review', { description: 'Another member of the content team checks it before it is published.' })
  }
  const approve = () => {
    if (!check()) return
    if (dirty || item.status !== 'published' || hasPendingChanges) save(item.status === 'published' ? 'published' : item.status === 'missing' ? 'draft' : item.status, 'Saved before publishing')
    let ok = false
    db.update((d) => {
      ok = publish(d, item.id, user.id, item.status === 'in_review' ? 'Approved and published' : live ? 'Published changes' : 'Published')
    })
    if (ok) toast.success(live ? 'Changes published' : 'Published', { description: 'Students see it in the app now.' })
    else toast.error('Cannot publish yet', { description: publishBlocker(db.get(), db.get().contentItems.find((x) => x.id === item.id)!) ?? undefined })
  }
  const requestChanges = (note: string) => {
    save('draft', `Changes requested: ${note}`)
    setChangesOpen(false)
    toast('Sent back to draft', { description: 'The editor sees your note in the version history.' })
  }
  const takeDown = () => {
    db.update((d) => unpublish(d, item.id, user.id))
    toast('Unpublished', { description: 'Students no longer see it. It is kept as a draft.' })
  }
  const discardPending = () => {
    db.update((d) => {
      const it = d.contentItems.find((x) => x.id === item.id)!
      it.notesDraft = undefined
      it.textbookDraft = undefined
      stamp(d, it, user.id, 'published', 'Discarded unpublished changes')
    })
    discard()
    toast('Changes discarded')
  }
  return { errors, setErrors, saveDraft, sendForReview, approve, requestChanges, takeDown, discardPending, changesOpen, setChangesOpen, live }
}

function EditorHeader(props: WorkflowProps & { wf: ReturnType<typeof useWorkflow>; onHistory: () => void }) {
  const { item, chapter, dirty, hasPendingChanges, wf, onHistory, extraActions } = props
  const pending = wf.live && (hasPendingChanges || dirty)
  return (
    <>
      <AdminHeader
        crumbs={[{ label: 'Content library', to: '/admin/content' }, { label: `${SUBJECT_NAME[chapter.subject]} · Class ${chapter.classLevel}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {KIND_LABEL[item.kind]} · {chapter.name}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} />
            {pending && <Badge tone="warning">Changes not published</Badge>}
            {dirty && <Badge tone="warning">Unsaved</Badge>}
            {item.updatedAt && (
              <span className="text-sm text-ink-3">
                Last change {formatRelative(item.updatedAt)} by {item.updatedBy}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <IconButton label="Version history" variant="ghost" onClick={onHistory}>
              <History />
            </IconButton>
            {extraActions}
            {pending && hasPendingChanges && (
              <Button variant="ghost" size="sm" leftIcon={<Undo2 />} onClick={wf.discardPending}>
                Discard changes
              </Button>
            )}
            {item.status === 'published' && !pending && (
              <Button variant="secondary" size="sm" leftIcon={<EyeOff />} onClick={wf.takeDown}>
                Unpublish
              </Button>
            )}
            {item.status === 'in_review' && (
              <Button variant="secondary" size="sm" onClick={() => wf.setChangesOpen(true)}>
                Request changes
              </Button>
            )}
            <Button variant="secondary" size="sm" leftIcon={<Save />} disabled={!dirty} onClick={wf.saveDraft}>
              Save
            </Button>
            {(item.status === 'draft' || item.status === 'missing') && (
              <Button size="sm" leftIcon={<Send />} onClick={wf.sendForReview}>
                Send for review
              </Button>
            )}
            {item.status === 'in_review' && (
              <Button size="sm" leftIcon={<CheckCircle2 />} onClick={wf.approve}>
                Approve and publish
              </Button>
            )}
            {pending && (
              <Button size="sm" leftIcon={<Eye />} onClick={wf.approve}>
                Publish changes
              </Button>
            )}
          </>
        }
      />
      {wf.errors.length > 0 && (
        <Banner tone="danger" title="Fix these before it goes to students" className="mb-5">
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {wf.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Banner>
      )}
      {item.status === 'in_review' && !wf.errors.length && (
        <Banner tone="info" title="Waiting for review" className="mb-5">
          Read it the way a student would. Approve to publish it, or request changes with a note for the editor.
        </Banner>
      )}
      <RequestChangesModal open={wf.changesOpen} onOpenChange={wf.setChangesOpen} onSend={wf.requestChanges} />
    </>
  )
}

function RequestChangesModal({ open, onOpenChange, onSend }: { open: boolean; onOpenChange: (o: boolean) => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const err = note.trim().length < 10 ? 'Write at least 10 characters so the editor knows what to fix.' : undefined
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Request changes"
      description="It goes back to draft. Your note is saved in the version history."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => (setTouched(true), !err && (onSend(note.trim()), setNote(''), setTouched(false)))}>Send back to draft</Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {['A formula has a mistake', 'The solved example is unclear', 'Text does not match the book', 'Too long, cut it down'].map((s) => (
          <button key={s} type="button" onClick={() => setNote(s)} className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-ink-2 hover:border-primary-300 hover:bg-primary-50">
            {s}
          </button>
        ))}
      </div>
      <Field label="What needs to change" required error={touched ? err : undefined}>
        {(id, describedBy, invalid) => <Textarea id={id} aria-describedby={describedBy} invalid={invalid} rows={4} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </Modal>
  )
}

function HistoryDrawer({ item, open, onOpenChange }: { item: ContentItem; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Version history" description="Every save, review and publish of this item." width="md">
      {item.versions.length ? (
        <ol>
          {item.versions.map((v, i) => (
            <li key={v.id + v.at} className="relative flex gap-3 pb-6 last:pb-0">
              {i < item.versions.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-line" aria-hidden />}
              <span className={cn('mt-1 size-[15px] shrink-0 rounded-full border-2 bg-card', i === 0 ? 'border-primary-600' : 'border-line-strong')} aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{v.note}</p>
                <p className="mt-0.5 text-caption text-ink-3">
                  {v.id} · {formatDate(v.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {v.by}
                </p>
                <Badge tone={STATUS[v.status].tone} className="mt-1.5">
                  {STATUS[v.status].label}
                </Badge>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState icon={<History />} title="No versions yet" body="Save the first draft to start the history." compact />
      )}
    </Drawer>
  )
}

/* ------------------------------------------------------------------ notes */

function NotesEditor({ item, chapter }: { item: ContentItem; chapter: Chapter }) {
  const { user } = useAdmin()
  const published = useDb((d) => d.notes.find((n) => n.chapterId === chapter.id && n.status === 'published'), [chapter.id])
  const base: NoteDraft = item.notesDraft ?? (published ? { chapterId: published.chapterId, keyIdeas: published.keyIdeas, formulas: published.formulas, example: published.example, ai: published.ai } : emptyNotes(chapter.id))
  const [draft, setDraft] = useState<NoteDraft>(() => structuredClone(base))
  const [historyOpen, setHistoryOpen] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [confirmAi, setConfirmAi] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  const { prompt } = useUnsavedChanges(dirty)

  const validate = () => {
    const e: string[] = []
    if (draft.keyIdeas.filter((k) => k.trim()).length < 2) e.push('Add at least two key ideas.')
    draft.formulas.forEach((f, i) => {
      if (!f.label.trim() || !f.tex.trim()) e.push(`Formula ${i + 1} needs a name and the formula.`)
    })
    if (!draft.example.question.trim()) e.push('Write the question of the solved example.')
    if (!draft.example.steps.some((s) => s.trim())) e.push('Add at least one step to the solved example.')
    if (!draft.example.answer.trim()) e.push('Write the answer of the solved example.')
    return e
  }
  const clean = (n: NoteDraft): NoteDraft => ({ ...n, keyIdeas: n.keyIdeas.map((k) => k.trim()).filter(Boolean), example: { ...n.example, steps: n.example.steps.map((s) => s.trim()).filter(Boolean) } })
  const save = (status: ContentStatus, note: string) => {
    const c = clean(draft)
    db.update((d) => {
      const it = d.contentItems.find((x) => x.id === item.id)!
      it.notesDraft = c
      stamp(d, it, user.id, status, note)
    })
    setDraft(structuredClone(c))
  }
  const props: WorkflowProps = { item, chapter, dirty, hasPendingChanges: !!item.notesDraft && item.status === 'published', validate, save, discard: () => setDraft(structuredClone(published ? { chapterId: published.chapterId, keyIdeas: published.keyIdeas, formulas: published.formulas, example: published.example, ai: published.ai } : emptyNotes(chapter.id))) }
  const wf = useWorkflow(props)

  const generate = async () => {
    setConfirmAi(false)
    setGenerating(true)
    await sleep(1400)
    setDraft(aiNotesDraft(chapter))
    db.update((d) => {
      d.aiUsage.used += 3
      d.aiUsage.daily[d.aiUsage.daily.length - 1] += 3
    })
    setGenerating(false)
    wf.setErrors([])
    toast.success('Draft generated', { description: 'Check every line against the book before you send it for review.' })
  }
  const hasText = draft.keyIdeas.some((k) => k.trim()) || draft.example.question.trim()

  const setIdea = (i: number, v: string) => setDraft({ ...draft, keyIdeas: draft.keyIdeas.map((k, j) => (j === i ? v : k)) })
  const moveIdea = (i: number, dir: -1 | 1) => {
    const k = [...draft.keyIdeas]
    ;[k[i], k[i + dir]] = [k[i + dir], k[i]]
    setDraft({ ...draft, keyIdeas: k })
  }

  return (
    <div>
      {prompt}
      <EditorHeader
        {...props}
        wf={wf}
        onHistory={() => setHistoryOpen(true)}
        extraActions={
          <Button variant="secondary" size="sm" leftIcon={<Sparkles />} loading={generating} onClick={() => (hasText ? setConfirmAi(true) : generate())}>
            {generating ? 'Generating…' : 'Generate draft with AI'}
          </Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start">
        <div className={cn('min-w-0 space-y-5', generating && 'pointer-events-none opacity-60')} aria-busy={generating}>
          <Card>
            <SectionTitle icon={<Lightbulb />} title="Key ideas" hint={<>One idea per box. Put formulas between dollar signs, for example <code className="rounded bg-gray-100 px-1 font-mono text-[0.85em]">$V = IR$</code>.</>} aside={draft.ai && <AiBadge />} />
            <ol className="mt-4 space-y-3">
              {draft.keyIdeas.map((k, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="tabular mt-2.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-caption font-bold text-primary-700">{i + 1}</span>
                  <Textarea aria-label={`Key idea ${i + 1}`} rows={2} value={k} onChange={(e) => setIdea(i, e.target.value)} className="min-h-0 flex-1" />
                  <div className="flex flex-col">
                    <IconButton label="Move up" size="sm" disabled={i === 0} onClick={() => moveIdea(i, -1)}>
                      <ArrowUp />
                    </IconButton>
                    <IconButton label="Move down" size="sm" disabled={i === draft.keyIdeas.length - 1} onClick={() => moveIdea(i, 1)}>
                      <ArrowDown />
                    </IconButton>
                  </div>
                  <IconButton label={`Remove key idea ${i + 1}`} size="sm" className="mt-1" onClick={() => setDraft({ ...draft, keyIdeas: draft.keyIdeas.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ol>
            <Button variant="ghost" size="sm" className="mt-3" leftIcon={<Plus />} onClick={() => setDraft({ ...draft, keyIdeas: [...draft.keyIdeas, ''] })}>
              Add key idea
            </Button>
          </Card>

          <Card>
            <SectionTitle icon={<Sigma />} title="Formulas" hint="Write formulas in LaTeX. The preview shows how students see them." />
            <ul className="mt-4 space-y-3">
              {draft.formulas.map((f, i) => (
                <li key={i} className="grid gap-3 rounded-2xl border border-line p-3 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-start">
                  <Input aria-label={`Formula ${i + 1} name`} placeholder="Name, e.g. Ohm's law" value={f.label} onChange={(e) => setDraft({ ...draft, formulas: draft.formulas.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <div className="min-w-0">
                    <Input aria-label={`Formula ${i + 1} LaTeX`} placeholder="V = IR" className="font-mono text-sm" value={f.tex} onChange={(e) => setDraft({ ...draft, formulas: draft.formulas.map((x, j) => (j === i ? { ...x, tex: e.target.value } : x)) })} />
                    {f.tex.trim() && (
                      <div className="mt-2 rounded-xl bg-gray-50 px-3 ring-1 ring-line">
                        <Tex block className="my-1">
                          {f.tex}
                        </Tex>
                      </div>
                    )}
                  </div>
                  <IconButton label={`Remove formula ${i + 1}`} size="sm" onClick={() => setDraft({ ...draft, formulas: draft.formulas.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
            {!draft.formulas.length && <p className="mt-3 text-sm text-ink-3">No formulas yet. Chapters without formulas can leave this empty.</p>}
            <Button variant="ghost" size="sm" className="mt-3" leftIcon={<Plus />} onClick={() => setDraft({ ...draft, formulas: [...draft.formulas, { label: '', tex: '' }] })}>
              Add formula
            </Button>
          </Card>

          <Card>
            <SectionTitle icon={<ListOrdered />} title="Solved example" hint="A typical exam question, solved step by step." />
            <div className="mt-4 space-y-4">
              <Field label="Question">
                {(fid) => <Textarea id={fid} rows={3} value={draft.example.question} onChange={(e) => setDraft({ ...draft, example: { ...draft.example, question: e.target.value } })} />}
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold">Steps</p>
                <ol className="space-y-2">
                  {draft.example.steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="tabular mt-2.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-primary-200 text-caption font-bold text-primary-700">{i + 1}</span>
                      <Textarea aria-label={`Step ${i + 1}`} rows={2} className="min-h-0 flex-1" value={s} onChange={(e) => setDraft({ ...draft, example: { ...draft.example, steps: draft.example.steps.map((x, j) => (j === i ? e.target.value : x)) } })} />
                      <IconButton label={`Remove step ${i + 1}`} size="sm" className="mt-1" disabled={draft.example.steps.length === 1} onClick={() => setDraft({ ...draft, example: { ...draft.example, steps: draft.example.steps.filter((_, j) => j !== i) } })}>
                        <Trash2 />
                      </IconButton>
                    </li>
                  ))}
                </ol>
                <Button variant="ghost" size="sm" className="mt-2" leftIcon={<Plus />} onClick={() => setDraft({ ...draft, example: { ...draft.example, steps: [...draft.example.steps, ''] } })}>
                  Add step
                </Button>
              </div>
              <Field label="Answer">
                {(fid) => <Input id={fid} value={draft.example.answer} onChange={(e) => setDraft({ ...draft, example: { ...draft.example, answer: e.target.value } })} />}
              </Field>
            </div>
          </Card>
        </div>

        <PhonePreview title={`Notes · ${chapter.name}`}>
          <NotesPreview n={draft} />
        </PhonePreview>
      </div>

      <HistoryDrawer item={item} open={historyOpen} onOpenChange={setHistoryOpen} />
      <Modal
        open={confirmAi}
        onOpenChange={setConfirmAi}
        size="sm"
        title="Replace the current notes?"
        description="A new AI draft replaces everything in the editor. You can still leave without saving to keep the old text."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAi(false)}>
              Cancel
            </Button>
            <Button leftIcon={<Sparkles />} onClick={generate}>
              Replace with AI draft
            </Button>
          </>
        }
      />
    </div>
  )
}

function SectionTitle({ icon, title, hint, aside }: { icon: ReactNode; title: string; hint?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 [&_svg]:size-5">{icon}</span>
        <div>
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          {hint && <p className="text-sm text-ink-3">{hint}</p>}
        </div>
      </div>
      {aside}
    </div>
  )
}

function PhonePreview({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside aria-label="Student preview" className="xl:sticky xl:top-24">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-2">
        <Eye className="size-4" aria-hidden /> Student preview
      </p>
      <div className="overflow-hidden rounded-[28px] border-[6px] border-navy-900 bg-page shadow-raised">
        <div className="flex items-center gap-2 bg-card px-4 py-3 shadow-[0_1px_0_var(--color-line)]">
          <span className="truncate font-display text-sm font-semibold">{title}</span>
        </div>
        <div className="max-h-[calc(100dvh-260px)] min-h-96 overflow-y-auto p-3">{children}</div>
      </div>
    </aside>
  )
}

function NotesPreview({ n }: { n: NoteDraft }) {
  const ideas = n.keyIdeas.filter((k) => k.trim())
  const steps = n.example.steps.filter((s) => s.trim())
  return (
    <div className="space-y-3 text-[13px]">
      <div className="rounded-2xl bg-card p-4 shadow-card">
        <p className="flex items-center gap-2 font-display text-sm font-semibold">
          <Lightbulb className="size-4 text-primary-600" aria-hidden /> Key ideas
        </p>
        {ideas.length ? (
          <ol className="mt-3 space-y-2.5">
            {ideas.map((k, i) => (
              <li key={i} className="flex gap-2">
                <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-50 text-[11px] font-bold text-primary-700">{i + 1}</span>
                <RichText text={k} className="min-w-0 flex-1 text-ink" />
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-ink-3">Key ideas appear here.</p>
        )}
      </div>
      {n.formulas.some((f) => f.tex.trim()) && (
        <div className="rounded-2xl bg-card p-4 shadow-card">
          <p className="flex items-center gap-2 font-display text-sm font-semibold">
            <Sigma className="size-4 text-primary-600" aria-hidden /> Formulas
          </p>
          <ul className="mt-3 space-y-2">
            {n.formulas
              .filter((f) => f.tex.trim())
              .map((f, i) => (
                <li key={i} className="rounded-xl border border-line bg-gray-50/70 px-3 pb-1 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">{f.label || 'Formula'}</p>
                  <Tex block className="my-0.5">
                    {f.tex}
                  </Tex>
                </li>
              ))}
          </ul>
        </div>
      )}
      <div className="rounded-2xl bg-card p-4 shadow-card">
        <p className="flex items-center gap-2 font-display text-sm font-semibold">
          <ListOrdered className="size-4 text-primary-600" aria-hidden /> Solved example
        </p>
        <div className="mt-3 rounded-xl border border-primary-100 bg-primary-50/50 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-primary-700">Question</p>
          {n.example.question.trim() ? <RichText text={n.example.question} className="mt-0.5 text-ink" /> : <p className="mt-0.5 text-ink-3">The question appears here.</p>}
        </div>
        <ol className="mt-3 space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary-200 text-[10px] font-bold text-primary-700">{i + 1}</span>
              <RichText text={s} className="min-w-0 flex-1 text-ink" />
            </li>
          ))}
        </ol>
        {n.example.answer.trim() && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-success-subtle/70 p-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden />
            <RichText text={n.example.answer} className="font-semibold text-ink" />
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ textbook */

const BLOCK_META: Record<TextbookBlock['type'], { label: string; icon: ReactNode }> = {
  h: { label: 'Heading', icon: <Heading2 /> },
  p: { label: 'Paragraph', icon: <Pilcrow /> },
  formula: { label: 'Formula', icon: <Sigma /> },
  example: { label: 'Worked example', icon: <Lightbulb /> },
  figure: { label: 'Figure', icon: <Image /> },
}

const newBlock = (type: TextbookBlock['type']): TextbookBlock =>
  type === 'formula' ? { type, tex: '' } : type === 'example' ? { type, title: 'Example', text: '' } : type === 'figure' ? { type, caption: '' } : { type, text: '' }

function sectionEmpty(s: TextbookSection) {
  return !s.blocks.some((b) => ('text' in b && b.text.trim()) || (b.type === 'formula' && b.tex.trim()) || (b.type === 'figure' && b.caption.trim()))
}

function TextbookEditor({ item, chapter }: { item: ContentItem; chapter: Chapter }) {
  const { user } = useAdmin()
  const published = useDb((d) => d.textbook.filter((s) => s.chapterId === chapter.id), [chapter.id])
  const baseSections = item.textbookDraft ?? published
  const base = { book: item.book ?? '', sections: baseSections }
  const [draft, setDraft] = useState(() => structuredClone(base))
  const [sel, setSel] = useState(() => base.sections[0]?.id ?? '')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  const { prompt } = useUnsavedChanges(dirty)
  const section = draft.sections.find((s) => s.id === sel)

  const validate = () => {
    const e: string[] = []
    if (!draft.book.trim()) e.push('Name the book this chapter comes from.')
    if (!draft.sections.length) e.push('Add at least one section.')
    draft.sections.forEach((s, i) => {
      if (!s.title.trim()) e.push(`Section ${i + 1} needs a title.`)
      else if (sectionEmpty(s)) e.push(`“${s.title}” has no text yet.`)
    })
    return e
  }
  const save = (status: ContentStatus, note: string) => {
    const c = { book: draft.book.trim(), sections: draft.sections.map((s) => ({ ...s, title: s.title.trim() })) }
    db.update((d) => {
      const it = d.contentItems.find((x) => x.id === item.id)!
      it.book = c.book
      it.textbookDraft = c.sections
      stamp(d, it, user.id, status, note)
    })
    setDraft(structuredClone(c))
  }
  const props: WorkflowProps = { item, chapter, dirty, hasPendingChanges: !!item.textbookDraft && item.status === 'published', validate, save, discard: () => setDraft({ book: item.book ?? '', sections: structuredClone(published) }) }
  const wf = useWorkflow(props)

  const setSection = (patch: Partial<TextbookSection>) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sel ? { ...s, ...patch } : s)) })
  const setBlock = (i: number, b: TextbookBlock) => section && setSection({ blocks: section.blocks.map((x, j) => (j === i ? b : x)) })
  const moveBlock = (i: number, dir: -1 | 1) => {
    if (!section) return
    const b = [...section.blocks]
    ;[b[i], b[i + dir]] = [b[i + dir], b[i]]
    setSection({ blocks: b })
  }
  const moveSection = (i: number, dir: -1 | 1) => {
    const s = [...draft.sections]
    ;[s[i], s[i + dir]] = [s[i + dir], s[i]]
    setDraft({ ...draft, sections: s })
  }
  const addSection = () => {
    const s: TextbookSection = { id: uid(`${chapter.id}-s`), chapterId: chapter.id, title: `${chapter.order}.${draft.sections.length + 1} New section`, blocks: [{ type: 'p', text: '' }] }
    setDraft({ ...draft, sections: [...draft.sections, s] })
    setSel(s.id)
  }
  const done = draft.sections.filter((s) => !sectionEmpty(s)).length

  return (
    <div>
      {prompt}
      <EditorHeader {...props} wf={wf} onHistory={() => setHistoryOpen(true)} />

      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)_360px] xl:items-start">
        <Card padded={false} className="xl:sticky xl:top-24">
          <div className="border-b border-line p-4">
            <Field label="Book" hint="The printed book this text is entered from.">
              {(fid, describedBy) => <Input id={fid} aria-describedby={describedBy} value={draft.book} onChange={(e) => setDraft({ ...draft, book: e.target.value })} className="h-10 text-sm" />}
            </Field>
            <p className="mt-3 text-caption font-semibold text-ink-3">
              <span className="tabular">{done}</span> of <span className="tabular">{draft.sections.length}</span> sections have text
            </p>
          </div>
          <nav aria-label="Sections" className="max-h-[calc(100dvh-420px)] overflow-y-auto p-2">
            <ol className="space-y-0.5">
              {draft.sections.map((s, i) => (
                <li key={s.id} className={cn('group flex items-center rounded-lg', s.id === sel ? 'bg-primary-50' : 'hover:bg-gray-50')}>
                  <button onClick={() => setSel(s.id)} aria-current={s.id === sel ? 'true' : undefined} className={cn('flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-sm', s.id === sel ? 'font-semibold text-primary-800' : 'text-ink-2')}>
                    {sectionEmpty(s) ? <span className="size-2 shrink-0 rounded-full border border-gray-400" aria-label="No text yet" /> : <span className="size-2 shrink-0 rounded-full bg-success" aria-label="Has text" />}
                    <span className="truncate">{s.title || 'Untitled section'}</span>
                  </button>
                  <div className="hidden pr-1 group-hover:flex group-focus-within:flex">
                    <IconButton label="Move section up" size="sm" disabled={i === 0} onClick={() => moveSection(i, -1)}>
                      <ArrowUp />
                    </IconButton>
                    <IconButton label="Move section down" size="sm" disabled={i === draft.sections.length - 1} onClick={() => moveSection(i, 1)}>
                      <ArrowDown />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ol>
          </nav>
          <div className="border-t border-line p-2">
            <Button variant="ghost" size="sm" block leftIcon={<Plus />} onClick={addSection}>
              Add section
            </Button>
          </div>
        </Card>

        {section ? (
          <Card className="min-w-0">
            <div className="flex items-start gap-2">
              <Field label="Section title" className="flex-1">
                {(fid) => <Input id={fid} value={section.title} onChange={(e) => setSection({ title: e.target.value })} />}
              </Field>
              <IconButton label="Delete section" className="mt-7" onClick={() => setRemoveId(section.id)}>
                <Trash2 />
              </IconButton>
            </div>
            <ol className="mt-5 space-y-3">
              {section.blocks.map((b, i) => (
                <li key={i} className="rounded-2xl border border-line bg-card p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="flex items-center gap-1.5 text-caption font-bold uppercase tracking-wide text-ink-3 [&_svg]:size-3.5">
                      {BLOCK_META[b.type].icon}
                      {BLOCK_META[b.type].label}
                    </span>
                    <span className="ml-auto flex">
                      <IconButton label="Move block up" size="sm" disabled={i === 0} onClick={() => moveBlock(i, -1)}>
                        <ArrowUp />
                      </IconButton>
                      <IconButton label="Move block down" size="sm" disabled={i === section.blocks.length - 1} onClick={() => moveBlock(i, 1)}>
                        <ArrowDown />
                      </IconButton>
                      <IconButton label="Remove block" size="sm" onClick={() => setSection({ blocks: section.blocks.filter((_, j) => j !== i) })}>
                        <X />
                      </IconButton>
                    </span>
                  </div>
                  <BlockFields b={b} onChange={(nb) => setBlock(i, nb)} />
                </li>
              ))}
            </ol>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="secondary" size="sm" className="mt-4" leftIcon={<Plus />}>
                  Add block
                </Button>
              </MenuTrigger>
              <MenuContent align="start">
                {(Object.keys(BLOCK_META) as TextbookBlock['type'][]).map((t) => (
                  <MenuItem key={t} icon={BLOCK_META[t].icon} onSelect={() => setSection({ blocks: [...section.blocks, newBlock(t)] })}>
                    {BLOCK_META[t].label}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          </Card>
        ) : (
          <Card>
            <EmptyState icon={<BookOpen />} title="No sections yet" body="Add the first section of the chapter." action={<Button leftIcon={<Plus />} onClick={addSection}>Add section</Button>} />
          </Card>
        )}

        <PhonePreview title={chapter.name}>
          {section ? (
            <article className="rounded-2xl bg-card p-4 text-[14px] leading-relaxed shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{draft.book}</p>
              <h2 className="mt-1 font-display text-base font-semibold">{section.title}</h2>
              {sectionEmpty(section) ? <p className="mt-4 text-ink-3">The section text appears here as you type.</p> : section.blocks.map((b, i) => <PreviewBlock key={i} b={b} />)}
            </article>
          ) : (
            <p className="p-4 text-sm text-ink-3">Choose a section.</p>
          )}
        </PhonePreview>
      </div>

      <HistoryDrawer item={item} open={historyOpen} onOpenChange={setHistoryOpen} />
      <Modal
        open={!!removeId}
        onOpenChange={(o) => !o && setRemoveId(null)}
        size="sm"
        title="Delete this section?"
        description="Its text is removed from the draft. Students' reading progress for it is lost once you publish."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveId(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const rest = draft.sections.filter((s) => s.id !== removeId)
                setDraft({ ...draft, sections: rest })
                setSel(rest[0]?.id ?? '')
                setRemoveId(null)
              }}
            >
              Delete section
            </Button>
          </>
        }
      />
    </div>
  )
}

const rowsFor = (t: string) => Math.min(14, Math.max(3, Math.ceil(t.length / 58) + 1))

function BlockFields({ b, onChange }: { b: TextbookBlock; onChange: (b: TextbookBlock) => void }) {
  switch (b.type) {
    case 'h':
      return <Input aria-label="Heading" value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} className="font-semibold" />
    case 'p':
      return <Textarea aria-label="Paragraph" rows={rowsFor(b.text)} value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} placeholder="Type the paragraph. Use $…$ for formulas inside the text." />
    case 'formula':
      return (
        <div>
          <Input aria-label="Formula in LaTeX" className="font-mono text-sm" value={b.tex} onChange={(e) => onChange({ ...b, tex: e.target.value })} placeholder="\vec{F} = q\vec{E}" />
          {b.tex.trim() && (
            <div className="mt-2 rounded-xl bg-gray-50 px-3 ring-1 ring-line">
              <Tex block className="my-1">
                {b.tex}
              </Tex>
            </div>
          )}
        </div>
      )
    case 'example':
      return (
        <div className="space-y-2">
          <Input aria-label="Example title" value={b.title} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          <Textarea aria-label="Example text" rows={rowsFor(b.text)} value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} />
        </div>
      )
    case 'figure':
      return <Input aria-label="Figure caption" value={b.caption} placeholder="Caption, e.g. Fig. 3.2 A simple circuit" onChange={(e) => onChange({ ...b, caption: e.target.value })} />
  }
}

function PreviewBlock({ b }: { b: TextbookBlock }) {
  switch (b.type) {
    case 'h':
      return b.text.trim() ? <h3 className="mt-5 font-display font-semibold">{b.text}</h3> : null
    case 'p':
      return b.text.trim() ? <RichText text={b.text} className="mt-3 text-ink/90" /> : null
    case 'formula':
      return b.tex.trim() ? (
        <div className="my-3 rounded-xl bg-gray-50 px-3 ring-1 ring-line">
          <Tex block>{b.tex}</Tex>
        </div>
      ) : null
    case 'example':
      return (
        <aside className="my-4 rounded-xl border border-primary-100 bg-primary-50/50 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary-700">
            <Lightbulb className="size-3.5" aria-hidden /> {b.title}
          </p>
          {b.text.trim() && <RichText text={b.text} className="mt-1 text-ink" />}
        </aside>
      )
    case 'figure':
      return (
        <figure className="my-4">
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-line-strong text-caption font-semibold text-ink-3">
            <Image className="mr-1.5 size-4" aria-hidden /> Figure
          </div>
          {b.caption && <figcaption className="mt-1 text-center text-[12px] italic text-ink-3">{b.caption}</figcaption>}
        </figure>
      )
  }
}

