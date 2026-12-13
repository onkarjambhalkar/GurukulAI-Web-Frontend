import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AlertTriangle, BookOpen, CheckCircle2, Clock, Eye, EyeOff, FilePlus2, FileText, Film, History, PencilLine, RotateCcw, Upload, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { Board, Chapter, ClassLevel, SubjectId } from '@/data/types'
import { SUBJECT_NAME } from '@/data/types'
import type { ContentItem, ContentKind, ContentStatus } from '@/data/seed/admin-content'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { Field, SearchInput, Select } from '@/components/ui/field'
import { ChipGroup, StatTile } from '@/components/ui/misc'
import { Drawer, Modal } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminHeader, ExportButton, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import { KIND_LABEL, STATUS, editorPath, publish, publishBlocker, startTextbook, startUpload, tickUploads, unpublish } from './actions'

interface Row {
  item: ContentItem
  chapter: Chapter
}

const KIND_ICON: Record<ContentKind, typeof FileText> = { textbook: BookOpen, notes: FileText, video: Film }
const MAX_MB = 2048
/** Items that need someone come first. */
const PRIORITY: ContentStatus[] = ['in_review', 'draft', 'published', 'missing']
const SUBJECTS: SubjectId[] = ['physics', 'chemistry', 'maths', 'biology']

export function StatusBadge({ status }: { status: ContentStatus }) {
  return (
    <Badge tone={STATUS[status].tone} dot>
      {STATUS[status].label}
    </Badge>
  )
}

function VideoState({ item }: { item: ContentItem }) {
  const v = item.video
  if (!v) return <span className="text-ink-3">—</span>
  if (v.state === 'uploading' || v.state === 'processing')
    return (
      <div className="w-40">
        <p className="mb-1 flex items-center justify-between text-caption font-semibold text-ink-2">
          <span>{v.state === 'uploading' ? 'Uploading' : 'Processing for streaming'}</span>
          <span className="tabular">{v.progress}%</span>
        </p>
        <ProgressBar value={v.progress} size="xs" tone={v.state === 'uploading' ? 'primary' : 'accent'} label={v.state === 'uploading' ? 'Upload progress' : 'Processing progress'} />
      </div>
    )
  if (v.state === 'failed')
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-danger-text">
        <AlertTriangle className="size-4" aria-hidden /> Upload failed
      </span>
    )
  return (
    <span className="text-sm text-ink-2">
      {v.fileName} · <span className="tabular">{v.sizeMb >= 1024 ? `${(v.sizeMb / 1024).toFixed(1)} GB` : `${v.sizeMb} MB`}</span>
    </span>
  )
}

/** AD-04 Content library: textbook, notes and video lecture for every chapter. */
export default function ContentLibraryPage() {
  usePageMeta({ title: 'Content library', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const kind = (params.get('kind') as 'all' | ContentKind) ?? 'all'
  const status = (params.get('status') as 'all' | ContentStatus) ?? 'all'
  const [subject, setSubject] = useState<'all' | SubjectId>('all')
  const [board, setBoard] = useState<'all' | Board>('all')
  const [cls, setCls] = useState<'all' | '11' | '12'>('all')
  const [q, setQ] = useState('')
  const [upload, setUpload] = useState<{ chapterId?: string } | null>(null)
  const [addBook, setAddBook] = useState(false)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  const items = useDb((d) => d.contentItems)
  const chapters = useDb((d) => d.chapters)
  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters])
  const all: Row[] = useMemo(() => items.flatMap((item) => (chapterMap.get(item.chapterId) ? [{ item, chapter: chapterMap.get(item.chapterId)! }] : [])), [items, chapterMap])

  // Move uploads and processing along while the page is open.
  const busy = items.some((i) => i.video && (i.video.state === 'uploading' || i.video.state === 'processing'))
  useEffect(() => {
    if (!busy) return
    const t = window.setInterval(() => {
      let ready: string[] = []
      db.update((d) => {
        ready = tickUploads(d)
      })
      for (const id of ready) {
        const c = db.get().chapters.find((x) => `video:${x.id}` === id)
        toast.success('Lecture ready', { description: `${c?.name ?? 'The video'} has finished processing and can be published.` })
      }
    }, 900)
    return () => window.clearInterval(t)
  }, [busy])

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v === 'all') next.delete(k)
    else next.set(k, v)
    setParams(next, { replace: true })
    setSelected([])
  }

  const inKind = all.filter((r) => kind === 'all' || r.item.kind === kind)
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return inKind
      .filter((r) => status === 'all' || r.item.status === status)
      .filter((r) => subject === 'all' || r.chapter.subject === subject)
      .filter((r) => board === 'all' || r.chapter.board === board)
      .filter((r) => cls === 'all' || String(r.chapter.classLevel) === cls)
      .filter((r) => !s || r.chapter.name.toLowerCase().includes(s) || r.item.video?.fileName.toLowerCase().includes(s))
      .sort((a, b) => PRIORITY.indexOf(a.item.status) - PRIORITY.indexOf(b.item.status) || SUBJECTS.indexOf(a.chapter.subject) - SUBJECTS.indexOf(b.chapter.subject) || a.chapter.classLevel - b.chapter.classLevel || a.chapter.order - b.chapter.order || a.item.kind.localeCompare(b.item.kind))
  }, [inKind, status, subject, board, cls, q])

  const count = (s: ContentStatus) => all.filter((r) => r.item.status === s).length
  const processing = all.filter((r) => r.item.video && ['uploading', 'processing'].includes(r.item.video.state)).length
  const failed = all.filter((r) => r.item.video?.state === 'failed').length

  const doPublish = (id: string) => {
    const item = db.get().contentItems.find((x) => x.id === id)
    if (!item) return
    const why = publishBlocker(db.get(), item)
    if (why) return toast.error('Cannot publish yet', { description: why })
    db.update((d) => publish(d, id, user.id, item.status === 'in_review' ? 'Approved and published' : 'Published'))
    toast.success('Published', { description: 'Students see it in the app now.' })
  }
  const doUnpublish = (id: string) => {
    db.update((d) => unpublish(d, id, user.id))
    toast('Unpublished', { description: 'Students no longer see it. It is kept as a draft.' })
  }
  const bulkPublish = (ids: string[]) => {
    let ok = 0
    db.update((d) => {
      for (const id of ids) {
        const item = d.contentItems.find((x) => x.id === id)
        if (item && item.status !== 'published' && !publishBlocker(d, item) && publish(d, id, user.id, 'Published')) ok++
      }
    })
    setSelected([])
    if (ok) toast.success(`${ok} ${ok === 1 ? 'item' : 'items'} published`, { description: ok < ids.length ? `${ids.length - ok} could not be published yet: open them to see why.` : undefined })
    else toast.error('None of these can be published yet', { description: 'Open an item to see what it still needs.' })
  }

  const open = (r: Row) => {
    if (r.item.kind === 'video') {
      if (r.item.status === 'missing' || r.item.video?.state === 'failed') setUpload({ chapterId: r.chapter.id })
      else setHistoryId(r.item.id)
    } else if (r.item.kind === 'textbook' && r.item.status === 'missing') {
      db.update((d) => startTextbook(d, r.chapter.id, user.id))
      navigate(editorPath(r.item.id))
    } else navigate(editorPath(r.item.id))
  }

  const columns: Column<Row>[] = [
    {
      key: 'chapter',
      header: 'Chapter',
      sortValue: (r) => r.chapter.name,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.chapter.name}</p>
          <p className="text-caption text-ink-3">
            {SUBJECT_NAME[r.chapter.subject]} · Class {r.chapter.classLevel} · {r.chapter.board === 'NCERT' ? 'NCERT' : 'Maharashtra Board'}
          </p>
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Type',
      sortValue: (r) => r.item.kind,
      cell: (r) => {
        const Icon = KIND_ICON[r.item.kind]
        return (
          <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-2">
            <Icon className="size-4 text-ink-3" aria-hidden />
            {r.item.kind === 'video' ? 'Video' : KIND_LABEL[r.item.kind]}
          </span>
        )
      },
    },
    { key: 'status', header: 'Status', sortValue: (r) => PRIORITY.indexOf(r.item.status), cell: (r) => <StatusBadge status={r.item.status} /> },
    {
      key: 'source',
      header: 'Source',
      cell: (r) =>
        r.item.kind === 'video' ? (
          <VideoState item={r.item} />
        ) : r.item.kind === 'notes' ? (
          <span className="text-sm text-ink-2">{r.item.status === 'missing' ? '—' : 'AI draft, checked by the team'}</span>
        ) : (
          <span className="text-sm text-ink-2">{r.item.book}</span>
        ),
    },
    {
      key: 'updated',
      header: 'Last change',
      sortValue: (r) => r.item.updatedAt ?? '',
      cell: (r) =>
        r.item.updatedAt ? (
          <div className="text-sm">
            <p className="text-ink-2">{formatRelative(r.item.updatedAt)}</p>
            <p className="text-caption text-ink-3">{r.item.updatedBy}</p>
          </div>
        ) : (
          <span className="text-ink-3">—</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => {
        const it = r.item
        const primary =
          it.kind === 'video'
            ? it.status === 'missing'
              ? { label: 'Upload', icon: <Upload /> }
              : it.video?.state === 'failed'
                ? { label: 'Retry upload', icon: <RotateCcw /> }
                : { label: 'Details', icon: undefined }
            : it.status === 'missing'
              ? { label: it.kind === 'notes' ? 'Create' : 'Start', icon: <FilePlus2 /> }
              : it.status === 'in_review'
                ? { label: 'Review', icon: undefined }
                : { label: 'Edit', icon: undefined }
        return (
          <div className="flex items-center justify-end gap-1">
            <Button size="sm" variant={it.status === 'in_review' || it.video?.state === 'failed' ? 'primary' : 'secondary'} leftIcon={primary.icon} onClick={(e) => (e.stopPropagation(), open(r))}>
              {primary.label}
            </Button>
            <RowMenu
              actions={[
                ...(it.kind !== 'video' && it.status !== 'missing' ? [{ label: 'Open editor', icon: <PencilLine />, onSelect: () => navigate(editorPath(it.id)) }] : []),
                ...(it.kind === 'video' && it.status !== 'missing' ? [{ label: 'Replace video', icon: <UploadCloud />, onSelect: () => setUpload({ chapterId: it.chapterId }) }] : []),
                ...(it.status !== 'published' && it.status !== 'missing' ? [{ label: it.status === 'in_review' ? 'Approve and publish' : 'Publish', icon: <Eye />, onSelect: () => doPublish(it.id) }] : []),
                ...(it.status === 'published' ? [{ label: 'Unpublish', icon: <EyeOff />, onSelect: () => doUnpublish(it.id), danger: true }] : []),
                { label: 'Version history', icon: <History />, onSelect: () => setHistoryId(it.id), disabled: !it.versions.length, separatorBefore: true },
              ]}
            />
          </div>
        )
      },
    },
  ]

  const historyRow = historyId ? all.find((r) => r.item.id === historyId) : undefined

  return (
    <div>
      <AdminHeader
        title="Content library"
        subtitle="The textbook, notes and video lecture for every chapter. Students only see published items."
        actions={
          <>
            <ExportButton
              label="Export"
              onClick={() =>
                exportCsv(
                  'content-library',
                  rows.map((r) => ({ subject: SUBJECT_NAME[r.chapter.subject], class: r.chapter.classLevel, board: r.chapter.board, chapter: r.chapter.name, type: KIND_LABEL[r.item.kind], status: STATUS[r.item.status].label, updated: r.item.updatedAt ? formatDate(r.item.updatedAt) : '', by: r.item.updatedBy ?? '' })),
                )
              }
            />
            <Button variant="secondary" size="sm" leftIcon={<FilePlus2 />} onClick={() => setAddBook(true)}>
              Add textbook chapter
            </Button>
            <Button size="sm" leftIcon={<UploadCloud />} onClick={() => setUpload({})}>
              Upload video
            </Button>
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Waiting for review" value={count('in_review')} icon={<Clock />} to="/admin/content?status=in_review" delta="Notes and textbook to proofread" />
        <StatTile label="Published" value={count('published')} icon={<CheckCircle2 />} delta={`of ${all.length} items`} />
        <StatTile label="Drafts" value={count('draft')} icon={<PencilLine />} to="/admin/content?status=draft" delta={`${count('missing')} still missing`} />
        <StatTile label="Videos in progress" value={processing} icon={<Film />} to="/admin/content?kind=video" delta={failed ? `${failed} failed upload${failed > 1 ? 's' : ''}` : 'No failed uploads'} trend={failed ? 'down' : 'none'} />
      </div>

      <ChipGroup
        label="Type"
        className="mb-4"
        value={kind}
        onChange={(v) => setParam('kind', v)}
        options={[
          { value: 'all', label: 'All', count: all.length },
          { value: 'textbook', label: 'Textbook', count: all.filter((r) => r.item.kind === 'textbook').length },
          { value: 'notes', label: 'Notes', count: all.filter((r) => r.item.kind === 'notes').length },
          { value: 'video', label: 'Video lectures', count: all.filter((r) => r.item.kind === 'video').length },
        ]}
      />

      <DataTable
        caption="Content items"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.item.id}
        onRowClick={open}
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => (
          <Button size="sm" leftIcon={<Eye />} onClick={() => bulkPublish(ids)}>
            Publish selected
          </Button>
        )}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput size="sm" className="w-64" placeholder="Search chapters or files" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search content" />
            <FilterSelect
              label="Status"
              value={status}
              onChange={(v) => setParam('status', v)}
              options={[
                { value: 'all', label: 'Any status' },
                { value: 'in_review', label: 'In review' },
                { value: 'draft', label: 'Draft' },
                { value: 'published', label: 'Published' },
                { value: 'missing', label: 'Missing' },
              ]}
            />
            <FilterSelect label="Subject" value={subject} onChange={setSubject} options={[{ value: 'all', label: 'All subjects' }, ...(Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => ({ value: s, label: SUBJECT_NAME[s] }))]} />
            <FilterSelect label="Class" value={cls} onChange={setCls} options={[{ value: 'all', label: 'Class 11 and 12' }, { value: '11', label: 'Class 11' }, { value: '12', label: 'Class 12' }]} />
            <FilterSelect label="Board" value={board} onChange={setBoard} options={[{ value: 'all', label: 'All boards' }, { value: 'NCERT', label: 'NCERT' }, { value: 'Maharashtra Board', label: 'Maharashtra Board' }]} />
          </div>
        }
        empty={<EmptyState icon={<FileText />} title="No content matches" body="Try a different type, status or subject." compact />}
      />
      <p className="mt-3 text-caption text-ink-3">Maharashtra Board chapters show the notes and lecture of the matching NCERT chapter, so only their textbook is listed here.</p>

      {upload && <UploadModal initialChapter={upload.chapterId} chapters={chapters.filter((c) => c.board === 'NCERT')} items={items} onClose={() => setUpload(null)} />}
      {addBook && (
        <AddTextbookModal
          chapters={chapters.filter((c) => items.some((i) => i.id === `textbook:${c.id}` && i.status === 'missing'))}
          onClose={() => setAddBook(false)}
          onStart={(id) => {
            db.update((d) => startTextbook(d, id, user.id))
            setAddBook(false)
            navigate(editorPath(`textbook:${id}`))
          }}
        />
      )}
      <Drawer
        open={!!historyRow}
        onOpenChange={(o) => !o && setHistoryId(null)}
        title={historyRow ? `${KIND_LABEL[historyRow.item.kind]} · ${historyRow.chapter.name}` : ''}
        description={historyRow ? `${SUBJECT_NAME[historyRow.chapter.subject]} · Class ${historyRow.chapter.classLevel}` : undefined}
        width="md"
        footer={
          historyRow && (
            <>
              {historyRow.item.kind === 'video' && (
                <Button variant="secondary" leftIcon={<UploadCloud />} onClick={() => (setHistoryId(null), setUpload({ chapterId: historyRow.chapter.id }))}>
                  Replace video
                </Button>
              )}
              {historyRow.item.status === 'published' ? (
                <Button variant="secondary" leftIcon={<EyeOff />} onClick={() => doUnpublish(historyRow.item.id)}>
                  Unpublish
                </Button>
              ) : (
                historyRow.item.status !== 'missing' && (
                  <Button leftIcon={<Eye />} onClick={() => doPublish(historyRow.item.id)} disabled={!!publishBlocker(db.get(), historyRow.item)}>
                    Publish
                  </Button>
                )
              )}
            </>
          )
        }
      >
        {historyRow && <ItemDetails item={historyRow.item} />}
      </Drawer>
    </div>
  )
}

function ItemDetails({ item }: { item: ContentItem }) {
  const blocker = useDb((d) => (item.status === 'published' ? null : publishBlocker(d, item)), [item])
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <StatusBadge status={item.status} />
        {item.updatedAt && (
          <span className="text-sm text-ink-3">
            Changed {formatRelative(item.updatedAt)} by {item.updatedBy}
          </span>
        )}
      </div>
      {item.kind === 'video' && item.video && (
        <section className="rounded-2xl border border-line p-4">
          <div className="flex aspect-video items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 to-primary-800 text-white">
            {item.video.state === 'ready' ? <Film className="size-10 opacity-80" aria-hidden /> : <UploadCloud className="size-10 opacity-80" aria-hidden />}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-ink-3">File</dt>
              <dd className="truncate font-semibold">{item.video.fileName}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Size</dt>
              <dd className="tabular font-semibold">{item.video.sizeMb >= 1024 ? `${(item.video.sizeMb / 1024).toFixed(2)} GB` : `${item.video.sizeMb} MB`}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-3">Streaming</dt>
              <dd className="mt-1">
                <VideoState item={{ ...item, video: { ...item.video, fileName: 'Ready for streaming (HLS, 360p to 1080p)' } }} />
              </dd>
            </div>
          </dl>
          {item.video.error && <p className="mt-3 rounded-xl bg-danger-subtle/70 p-3 text-sm text-danger-text">{item.video.error}</p>}
        </section>
      )}
      {blocker && item.status !== 'missing' && (
        <p className="flex items-start gap-2 rounded-xl bg-warning-subtle/70 p-3 text-sm text-warning-text">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {blocker}
        </p>
      )}
      <section>
        <h3 className="font-display text-base font-semibold">Version history</h3>
        {item.versions.length ? (
          <ol className="mt-3 space-y-0">
            {item.versions.map((v, i) => (
              <li key={v.id + v.at} className="relative flex gap-3 pb-5 last:pb-0">
                {i < item.versions.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-line" aria-hidden />}
                <span className={cn('mt-1 size-[15px] shrink-0 rounded-full border-2 bg-card', i === 0 ? 'border-primary-600' : 'border-line-strong')} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{v.note}</p>
                  <p className="text-caption text-ink-3">
                    {v.id} · {formatDate(v.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {v.by} · {STATUS[v.status].label}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-ink-3">Nothing yet.</p>
        )}
      </section>
    </div>
  )
}

function UploadModal({ initialChapter, chapters, items, onClose }: { initialChapter?: string; chapters: Chapter[]; items: ContentItem[]; onClose: () => void }) {
  const { user } = useAdmin()
  const [chapterId, setChapterId] = useState(initialChapter ?? '')
  const [file, setFile] = useState<{ name: string; sizeMb: number; type: string } | null>(null)
  const [touched, setTouched] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const existing = items.find((i) => i.id === `video:${chapterId}`)
  const replacing = existing && existing.status !== 'missing' && existing.video?.state !== 'failed'
  const fileErr = !file ? 'Choose the lecture file.' : !/^video\//.test(file.type) && !/\.(mp4|mov|mkv|webm)$/i.test(file.name) ? 'Choose a video file (MP4, MOV, MKV or WebM).' : file.sizeMb > MAX_MB ? 'The file is larger than 2 GB. Compress it or split the lecture.' : undefined
  const chErr = !chapterId ? 'Choose the chapter.' : undefined

  const pick = (f?: File) => f && setFile({ name: f.name, sizeMb: Math.max(1, Math.round(f.size / 1048576)), type: f.type })
  const groups = (Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => ({ s, list: chapters.filter((c) => c.subject === s).sort((a, b) => a.classLevel - b.classLevel || a.order - b.order) }))

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={replacing ? 'Replace the video lecture' : 'Upload a video lecture'}
      description="The file goes to cloud storage and is converted for streaming. You can keep working while it uploads."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            leftIcon={<UploadCloud />}
            onClick={() => {
              setTouched(true)
              if (fileErr || chErr || !file) return
              db.update((d) => startUpload(d, chapterId, user.id, file))
              toast('Upload started', { description: `${file.name} · stay on this page until it finishes.` })
              onClose()
            }}
          >
            {replacing ? 'Upload and replace' : 'Start upload'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Chapter" required error={touched ? chErr : undefined} hint="Maharashtra Board chapters use this NCERT lecture.">
          {(id, describedBy, invalid) => (
            <Select id={id} aria-describedby={describedBy} invalid={invalid} value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">Choose a chapter…</option>
              {groups.map((g) => (
                <optgroup key={g.s} label={SUBJECT_NAME[g.s]}>
                  {g.list.map((c) => {
                    const it = items.find((i) => i.id === `video:${c.id}`)
                    return (
                      <option key={c.id} value={c.id}>
                        Class {c.classLevel} · {c.name}
                        {it && it.status !== 'missing' ? (it.video?.state === 'failed' ? ' (failed)' : ' (has a video)') : ''}
                      </option>
                    )
                  })}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
        {replacing && (
          <p className="flex items-start gap-2 rounded-xl bg-info-subtle/70 p-3 text-sm text-info-text">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Students keep watching the current lecture until the new one has finished processing.
          </p>
        )}
        <div>
          <p className="mb-1.5 text-sm font-semibold text-ink">
            Lecture file <span className="text-danger-text">*</span>
          </p>
          <div
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              pick(e.dataTransfer.files[0])
            }}
            className={cn('flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors', drag ? 'border-primary-500 bg-primary-50' : touched && fileErr ? 'border-danger bg-danger-subtle/30' : 'border-line-strong')}
          >
            <UploadCloud className="size-8 text-primary-600" aria-hidden />
            {file ? (
              <p className="text-sm">
                <span className="font-semibold">{file.name}</span> · <span className="tabular">{file.sizeMb} MB</span>
              </p>
            ) : (
              <p className="text-sm text-ink-2">Drag the file here, or</p>
            )}
            <Button size="sm" variant="secondary" onClick={() => input.current?.click()}>
              {file ? 'Choose another file' : 'Choose a file'}
            </Button>
            <input ref={input} type="file" accept="video/*,.mp4,.mov,.mkv,.webm" className="sr-only" aria-label="Lecture file" onChange={(e) => pick(e.target.files?.[0])} />
            <p className="text-caption text-ink-3">MP4, MOV, MKV or WebM, up to 2 GB</p>
          </div>
          {touched && fileErr && (
            <p className="mt-1.5 text-sm font-medium text-danger-text" role="alert">
              {fileErr}
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}

function AddTextbookModal({ chapters, onClose, onStart }: { chapters: Chapter[]; onClose: () => void; onStart: (id: string) => void }) {
  const [subject, setSubject] = useState<SubjectId>('physics')
  const [board, setBoard] = useState<Board>('NCERT')
  const [cls, setCls] = useState<ClassLevel>(12)
  const [id, setId] = useState('')
  const list = chapters.filter((c) => c.subject === subject && c.board === board && c.classLevel === cls).sort((a, b) => a.order - b.order)
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add a textbook chapter"
      description="Start entering a chapter from the book. Sections are created from the syllabus topics; you fill them in the editor."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!id} onClick={() => onStart(id)}>
            Create and open
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Board">
          {(fid) => (
            <Select id={fid} value={board} onChange={(e) => (setBoard(e.target.value as Board), setId(''))}>
              <option value="NCERT">NCERT</option>
              <option value="Maharashtra Board">Maharashtra Board</option>
            </Select>
          )}
        </Field>
        <Field label="Class">
          {(fid) => (
            <Select id={fid} value={cls} onChange={(e) => (setCls(Number(e.target.value) as ClassLevel), setId(''))}>
              <option value={11}>Class 11</option>
              <option value={12}>Class 12</option>
            </Select>
          )}
        </Field>
        <Field label="Subject">
          {(fid) => (
            <Select id={fid} value={subject} onChange={(e) => (setSubject(e.target.value as SubjectId), setId(''))}>
              {(Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => (
                <option key={s} value={s}>
                  {SUBJECT_NAME[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold">Chapters without a textbook</legend>
        {list.length ? (
          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {list.map((c) => (
              <label key={c.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors', id === c.id ? 'border-primary-500 bg-primary-50' : 'border-line hover:bg-gray-50')}>
                <input type="radio" name="tb-chapter" value={c.id} checked={id === c.id} onChange={() => setId(c.id)} className="size-4 accent-primary-600" />
                <span className="tabular w-5 text-caption text-ink-3">{c.order}</span>
                <span className="font-medium">{c.name}</span>
                <span className="ml-auto text-caption text-ink-3">{c.topics.length} sections</span>
              </label>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-gray-50 p-4 text-sm text-ink-3">Every chapter in this book already has a textbook item.</p>
        )}
      </fieldset>
    </Modal>
  )
}
