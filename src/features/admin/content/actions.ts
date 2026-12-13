import type { DB } from '@/data/db'
import type { NoteContent } from '@/data/types'
import { SUBJECT_NAME } from '@/data/types'
import { audit } from '@/data/services/reports'
import type { ContentItem, ContentKind, ContentStatus } from '@/data/seed/admin-content'
import { textbookOutline } from '@/data/seed/admin-content'

export const KIND_LABEL: Record<ContentKind, string> = { textbook: 'Textbook', notes: 'Notes', video: 'Video lecture' }

export const STATUS: Record<ContentStatus, { label: string; tone: 'success' | 'warning' | 'neutral' | 'review' }> = {
  published: { label: 'Published', tone: 'success' },
  in_review: { label: 'In review', tone: 'review' },
  draft: { label: 'Draft', tone: 'warning' },
  missing: { label: 'Missing', tone: 'neutral' },
}

export const editorPath = (id: string) => `/admin/content/${encodeURIComponent(id)}`

function nextVersion(item: ContentItem) {
  return `v${item.versions.length + 1}`
}

function label(d: DB, item: ContentItem) {
  const c = d.chapters.find((x) => x.id === item.chapterId)
  return `${KIND_LABEL[item.kind]} · ${c?.name ?? item.chapterId}${c ? ` (Class ${c.classLevel} ${SUBJECT_NAME[c.subject]}${c.board === 'NCERT' ? '' : ', MSB'})` : ''}`
}

/** Record a change on the item: version history, updated time and the activity log. */
export function stamp(d: DB, item: ContentItem, adminId: string, status: ContentStatus, note: string) {
  const name = d.users.find((u) => u.id === adminId)?.name ?? 'Admin'
  const at = new Date().toISOString()
  item.status = status
  item.updatedAt = at
  item.updatedBy = name
  item.versions.unshift({ id: nextVersion(item), at, by: name, note, status })
  audit(d, adminId, 'content', note, label(d, item), editorPath(item.id))
}

/** Can the item be published right now, and if not, why. */
export function publishBlocker(d: DB, item: ContentItem): string | null {
  if (item.kind === 'video') {
    if (!item.video) return 'Upload the lecture first.'
    if (item.video.state !== 'ready') return item.video.state === 'failed' ? 'The upload failed. Upload the file again.' : 'Wait until the video has finished processing.'
    return null
  }
  if (item.kind === 'notes') {
    const n = item.notesDraft ?? d.notes.find((x) => x.chapterId === item.chapterId)
    if (!n) return 'Write or generate the notes first.'
    if (n.keyIdeas.filter((k) => k.trim()).length < 2) return 'Add at least two key ideas.'
    return null
  }
  const sections = item.textbookDraft ?? d.textbook.filter((s) => s.chapterId === item.chapterId)
  if (!sections.length) return 'Add the chapter sections first.'
  const empty = sections.filter((s) => !s.blocks.some((b) => ('text' in b && b.text.trim()) || b.type === 'formula' || b.type === 'figure'))
  if (empty.length) return `${empty.length} ${empty.length === 1 ? 'section has' : 'sections have'} no text yet.`
  return null
}

export function publish(d: DB, id: string, adminId: string, note = 'Published') {
  const item = d.contentItems.find((x) => x.id === id)
  if (!item || publishBlocker(d, item)) return false
  const name = d.users.find((u) => u.id === adminId)?.name ?? 'Admin'
  const at = new Date().toISOString()
  if (item.kind === 'notes' && item.notesDraft) {
    const n: NoteContent = { ...item.notesDraft, chapterId: item.chapterId, status: 'published', updatedAt: at, updatedBy: name }
    d.notes = [...d.notes.filter((x) => x.chapterId !== item.chapterId), n]
    item.notesDraft = undefined
  }
  if (item.kind === 'textbook' && item.textbookDraft) {
    d.textbook = [...d.textbook.filter((s) => s.chapterId !== item.chapterId), ...item.textbookDraft]
    item.textbookDraft = undefined
  }
  stamp(d, item, adminId, 'published', note)
  return true
}

/** Take the item off the student app; the content stays as a draft. */
export function unpublish(d: DB, id: string, adminId: string) {
  const item = d.contentItems.find((x) => x.id === id)
  if (!item || item.status !== 'published') return
  if (item.kind === 'notes') {
    const n = d.notes.find((x) => x.chapterId === item.chapterId)
    if (n) {
      const { status: _s, updatedAt: _u, updatedBy: _b, ...rest } = n
      void _s, void _u, void _b
      item.notesDraft = rest
      d.notes = d.notes.filter((x) => x.chapterId !== item.chapterId)
    }
  }
  if (item.kind === 'textbook') {
    item.textbookDraft = d.textbook.filter((s) => s.chapterId === item.chapterId)
    d.textbook = d.textbook.filter((s) => s.chapterId !== item.chapterId)
  }
  stamp(d, item, adminId, 'draft', 'Unpublished')
}

/** Start a textbook chapter from the syllabus outline. */
export function startTextbook(d: DB, chapterId: string, adminId: string) {
  const c = d.chapters.find((x) => x.id === chapterId)
  const item = d.contentItems.find((x) => x.id === `textbook:${chapterId}`)
  if (!c || !item) return
  item.textbookDraft = textbookOutline(c)
  stamp(d, item, adminId, 'draft', 'Section outline created from the syllabus')
}

/** Begin a (simulated) upload to cloud storage. The library page moves it along. */
export function startUpload(d: DB, chapterId: string, adminId: string, file: { name: string; sizeMb: number }) {
  let item = d.contentItems.find((x) => x.id === `video:${chapterId}`)
  if (!item) {
    item = { id: `video:${chapterId}`, chapterId, kind: 'video', status: 'missing', source: 'upload', versions: [] }
    d.contentItems.push(item)
  }
  const replacing = item.status === 'published'
  item.video = { fileName: file.name, sizeMb: file.sizeMb, state: 'uploading', progress: 0 }
  stamp(d, item, adminId, replacing ? 'published' : 'draft', replacing ? `Replacing lecture with ${file.name}` : `Uploading ${file.name}`)
}

/** Advance uploads and processing. Returns ids that just became ready. */
export function tickUploads(d: DB) {
  const ready: string[] = []
  for (const item of d.contentItems) {
    const v = item.video
    if (!v || (v.state !== 'uploading' && v.state !== 'processing')) continue
    const step = v.state === 'uploading' ? Math.max(3, Math.round(4000 / Math.max(200, v.sizeMb))) : 6
    v.progress = Math.min(100, v.progress + step + Math.floor(Math.random() * 4))
    if (v.progress >= 100) {
      if (v.state === 'uploading') {
        v.state = 'processing'
        v.progress = 0
      } else {
        v.state = 'ready'
        v.progress = 100
        ready.push(item.id)
      }
    }
  }
  return ready
}
