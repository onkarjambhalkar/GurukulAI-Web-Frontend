import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Archive, BookOpen, CheckCircle2, FileText, HelpCircle, PencilLine, PlayCircle, Users, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { FLAG_REASON, resolveFlag, type Flag, type FlagKind, type FlagReason } from '@/data/services/reports'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Textarea } from '@/components/ui/field'
import { Avatar, ChipGroup } from '@/components/ui/misc'
import { Modal } from '@/components/ui/overlay'
import { RichText } from '@/components/common/tex'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, initialsOf, pluralize } from '@/lib/utils'
import { AdminHeader, DifficultyBadge, FilterSelect, useAdmin, VerificationBadge } from '../parts'

const KIND: Record<FlagKind, { label: string; icon: ReactNode }> = {
  question: { label: 'Question', icon: <HelpCircle /> },
  note: { label: 'Notes', icon: <FileText /> },
  textbook: { label: 'Textbook', icon: <BookOpen /> },
  video: { label: 'Video', icon: <PlayCircle /> },
}

const STATUS_LABEL: Record<Flag['status'], string> = { open: 'Open', fixed: 'Fixed', retired: 'Question retired', dismissed: 'Dismissed' }

function flagsData(d: DB) {
  const names = new Map(d.users.map((u) => [u.id, u.name]))
  const chapters = new Map(d.chapters.map((c) => [c.id, c.name]))
  const questions = new Map(d.questions.map((q) => [q.id, q]))
  return { flags: d.flags, names, chapters, questions }
}

/** AD-09 Flagged items: student reports on questions, notes, textbook and videos. Fix, retire or dismiss. */
export default function FlagsPage() {
  usePageMeta({ title: 'Flagged items', hideDesktopTitle: true })
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<'open' | 'resolved'>('open')
  const [kind, setKind] = useState<'all' | FlagKind>('all')
  const [reason, setReason] = useState<'all' | FlagReason>('all')
  const [action, setAction] = useState<null | 'fixed' | 'retired' | 'dismissed'>(null)
  const x = useDb(flagsData)

  const list = useMemo(
    () =>
      x.flags
        .filter((f) => (tab === 'open' ? f.status === 'open' : f.status !== 'open'))
        .filter((f) => kind === 'all' || f.kind === kind)
        .filter((f) => reason === 'all' || f.reason === reason)
        .sort((a, b) => (tab === 'open' ? b.reportedBy.length - a.reportedBy.length || b.updatedAt.localeCompare(a.updatedAt) : b.updatedAt.localeCompare(a.updatedAt))),
    [x.flags, tab, kind, reason],
  )
  const openId = params.get('open')
  const current = list.find((f) => f.id === openId) ?? list[0]
  const select = (id: string) => setParams({ open: id }, { replace: true })
  const openCount = x.flags.filter((f) => f.status === 'open').length

  const q = current?.kind === 'question' ? x.questions.get(current.itemId) : undefined
  const contentLink = current && current.kind !== 'question' ? `/admin/content/${encodeURIComponent(`${current.kind === 'note' ? 'notes' : current.kind}:${current.chapterId}`)}` : undefined

  return (
    <div>
      <AdminHeader title="Flagged items" subtitle="Problems students report on questions, notes, the textbook and videos. Reports on the same item are grouped." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ChipGroup
          label="Status"
          value={tab}
          onChange={(v) => {
            setTab(v)
            setParams({}, { replace: true })
          }}
          options={[
            { value: 'open', label: 'Open', count: openCount },
            { value: 'resolved', label: 'Resolved', count: x.flags.length - openCount },
          ]}
        />
        <span className="mx-1 h-6 w-px bg-line" aria-hidden />
        <FilterSelect label="Item type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All items' }, ...(Object.keys(KIND) as FlagKind[]).map((k) => ({ value: k, label: KIND[k].label }))]} />
        <FilterSelect label="Reason" value={reason} onChange={setReason} options={[{ value: 'all', label: 'All reasons' }, ...(Object.keys(FLAG_REASON) as FlagReason[]).map((k) => ({ value: k, label: FLAG_REASON[k] }))]} />
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 />}
            title={tab === 'open' ? 'No open reports' : 'Nothing resolved yet'}
            body={tab === 'open' ? 'When students report a wrong answer or an unclear note, it shows up here.' : 'Reports you fix, retire or dismiss are kept here.'}
          />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start">
          <Card padded={false} className="overflow-hidden">
            <ul className="max-h-[calc(100dvh-260px)] divide-y divide-line overflow-y-auto" aria-label="Reports">
              {list.map((f) => (
                <li key={f.id}>
                  <button
                    onClick={() => select(f.id)}
                    aria-current={current?.id === f.id}
                    className={cn('flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-gray-50', current?.id === f.id && 'bg-primary-50/70 hover:bg-primary-50')}
                  >
                    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]', f.status === 'open' ? 'bg-danger-subtle text-danger-text' : 'bg-gray-100 text-ink-3')} aria-hidden>
                      {KIND[f.kind].icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-semibold text-ink">{FLAG_REASON[f.reason]}</span>
                      </span>
                      <RichText as="span" text={f.preview} className="mt-0.5 line-clamp-2 text-sm text-ink-2" />
                      <span className="mt-1 block truncate text-caption text-ink-3">
                        {KIND[f.kind].label} · {x.chapters.get(f.chapterId)} · {formatRelative(f.updatedAt)}
                      </span>
                    </span>
                    {f.status === 'open' ? (
                      <Badge tone={f.reportedBy.length > 1 ? 'danger' : 'neutral'} icon={<Users aria-hidden />} className="self-start">
                        {f.reportedBy.length}
                      </Badge>
                    ) : (
                      <Badge tone={f.status === 'dismissed' ? 'neutral' : 'success'} className="self-start">
                        {STATUS_LABEL[f.status]}
                      </Badge>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          {current && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral" icon={KIND[current.kind].icon}>
                      {KIND[current.kind].label}
                    </Badge>
                    <Badge tone={current.status === 'open' ? 'danger' : 'success'}>{STATUS_LABEL[current.status]}</Badge>
                  </div>
                  <h2 className="t-h2 mt-2">{FLAG_REASON[current.reason]}</h2>
                  <p className="mt-1 text-sm text-ink-3">
                    {x.chapters.get(current.chapterId)} · first reported {formatDate(current.createdAt)} · {pluralize(current.reportedBy.length, 'student')}
                  </p>
                </div>
                {current.status === 'open' && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" leftIcon={<XCircle />} onClick={() => setAction('dismissed')}>
                      Dismiss
                    </Button>
                    {current.kind === 'question' && (
                      <Button variant="secondary" leftIcon={<Archive />} onClick={() => setAction('retired')}>
                        Retire
                      </Button>
                    )}
                    <Button leftIcon={<CheckCircle2 />} onClick={() => setAction('fixed')}>
                      Mark as fixed
                    </Button>
                  </div>
                )}
              </div>

              <section aria-label="Reported item" className="rounded-2xl border border-line bg-gray-50/60 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Reported item</p>
                  {q ? (
                    <Link to={`/admin/questions/${q.id}?from=flags`} className={buttonClasses('ghost', 'sm')}>
                      <PencilLine className="size-4" /> Open in question editor
                    </Link>
                  ) : contentLink ? (
                    <Link to={contentLink} className={buttonClasses('ghost', 'sm')}>
                      <PencilLine className="size-4" /> Open in content editor
                    </Link>
                  ) : null}
                </div>
                {q ? (
                  <div>
                    <div className="mb-2 flex flex-wrap gap-2">
                      <Badge tone="neutral">{q.type === 'mcq' ? 'MCQ' : 'Numerical'}</Badge>
                      <DifficultyBadge value={q.difficulty} />
                      <VerificationBadge value={q.verification} short />
                      {q.status === 'retired' && <Badge tone="danger">Retired</Badge>}
                    </div>
                    <RichText text={q.stem} className="text-ink" />
                    {q.type === 'mcq' && q.options && (
                      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                        {q.options.map((o, i) => (
                          <li key={i} className={cn('flex items-start gap-2 rounded-xl border px-3 py-2 text-sm', i === q.answer ? 'border-success/40 bg-success-subtle/60' : 'border-line bg-card')}>
                            <span className="font-bold text-ink-3">{String.fromCharCode(65 + i)}</span>
                            <RichText as="span" text={o} />
                            {i === q.answer && <CheckCircle2 className="ml-auto size-4 shrink-0 text-success-text" aria-label="Correct answer" />}
                          </li>
                        ))}
                      </ol>
                    )}
                    {q.type === 'numerical' && (
                      <p className="mt-3 text-sm">
                        Answer key: <strong className="tabular">{q.answer}</strong> {q.unit} {q.tolerance != null && <span className="text-ink-3">(± {q.tolerance})</span>}
                      </p>
                    )}
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Solution</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
                        {q.solution.map((s, i) => (
                          <li key={i}>
                            <RichText as="span" text={s} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                ) : (
                  <p className="text-ink">{current.preview}</p>
                )}
              </section>

              <section aria-label="What students said">
                <h3 className="font-display text-base font-semibold">What students said</h3>
                <ul className="mt-3 space-y-3">
                  {current.comments.map((c, i) => (
                    <li key={i} className="flex gap-3">
                      <Avatar initials={initialsOf(x.names.get(c.studentId) ?? 'S')} size="sm" />
                      <div className="min-w-0 rounded-2xl rounded-tl-md bg-gray-50 px-3.5 py-2.5">
                        <p className="text-sm font-semibold">
                          {x.names.get(c.studentId) ?? 'Student'} <span className="font-normal text-ink-3">· {formatRelative(c.at)}</span>
                        </p>
                        <p className="mt-0.5 text-ink-2">{c.text}</p>
                      </div>
                    </li>
                  ))}
                  {current.reportedBy.length > current.comments.length && <li className="text-sm text-ink-3">{pluralize(current.reportedBy.length - current.comments.length, 'more student')} reported it without a comment.</li>}
                </ul>
              </section>

              {current.status !== 'open' && (
                <section className="rounded-2xl border border-success/25 bg-success-subtle/50 p-4">
                  <p className="font-semibold text-success-text">
                    {STATUS_LABEL[current.status]} by {x.names.get(current.resolvedBy ?? '') ?? 'an admin'} · {formatRelative(current.updatedAt)}
                  </p>
                  {current.resolution && <p className="mt-1 text-ink-2">{current.resolution}</p>}
                </section>
              )}
            </Card>
          )}
        </div>
      )}

      {current && action && (
        <ResolveModal
          action={action}
          flag={current}
          onClose={() => setAction(null)}
          onDone={(note) => {
            resolveFlag(current.id, user.id, action, note || undefined)
            setAction(null)
            setParams({}, { replace: true })
            toast.success(action === 'fixed' ? 'Marked as fixed' : action === 'retired' ? 'Question retired' : 'Report dismissed', {
              description: action === 'retired' ? 'Students will not see it in practice or tests.' : `${pluralize(current.reportedBy.length, 'student')} reported this item.`,
            })
          }}
        />
      )}
    </div>
  )
}

function ResolveModal({ action, flag, onClose, onDone }: { action: 'fixed' | 'retired' | 'dismissed'; flag: Flag; onClose: () => void; onDone: (note: string) => void }) {
  const [note, setNote] = useState('')
  const title = action === 'fixed' ? 'Mark this report as fixed?' : action === 'retired' ? 'Retire this question?' : 'Dismiss this report?'
  const body =
    action === 'fixed'
      ? 'Use this after you have corrected the item. Say what you changed so the team can see it in the activity log.'
      : action === 'retired'
        ? 'The question is taken out of practice and tests. Past results are kept.'
        : 'Use this when the item is correct. Say why, so the team does not check it again.'
  const needNote = action !== 'retired'
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={body}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={action === 'retired' ? 'danger' : 'primary'} disabled={needNote && note.trim().length < 5} onClick={() => onDone(note.trim())}>
            {action === 'fixed' ? 'Mark as fixed' : action === 'retired' ? 'Retire question' : 'Dismiss report'}
          </Button>
        </>
      }
    >
      <Field label={action === 'fixed' ? 'What did you change?' : action === 'dismissed' ? 'Why is the item correct?' : 'Note (optional)'} required={needNote} hint={flag.kind === 'question' && action === 'fixed' ? 'Edit the question first in the question editor.' : undefined}>
        {(id, describedBy) => <Textarea id={id} aria-describedby={describedBy} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </Modal>
  )
}

