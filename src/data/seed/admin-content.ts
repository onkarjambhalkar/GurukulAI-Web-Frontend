import type { Chapter, Difficulty, NoteContent, Question, SubjectId, TextbookSection } from '@/data/types'
import { db, registerSeed } from '../db'
import { daysAgo } from '../time'
import { hash, rng } from './rng'
import { TEMPLATES } from './content/generated'
import { buildItems } from '../services/ai'
import type { DB } from '../db'

/**
 * Demo collections for the content screens: content library (AD-04, AD-05) and AI studio (AD-08).
 */

/* ------------------------------------------------------------------ content library */

export type ContentKind = 'textbook' | 'notes' | 'video'
export type ContentStatus = 'missing' | 'draft' | 'in_review' | 'published'
export type ContentSource = 'book' | 'ai' | 'upload'

export interface ContentVersion {
  id: string
  at: string
  by: string
  note: string
  status: ContentStatus
}

export interface VideoUpload {
  fileName: string
  sizeMb: number
  state: 'uploading' | 'processing' | 'ready' | 'failed'
  progress: number
  error?: string
}

export interface ContentItem {
  /** `${kind}:${chapterId}` */
  id: string
  chapterId: string
  kind: ContentKind
  status: ContentStatus
  source: ContentSource
  /** Book the textbook text was entered from. */
  book?: string
  updatedAt?: string
  updatedBy?: string
  video?: VideoUpload
  /** Notes waiting for review or still a draft (published notes live in d.notes). */
  notesDraft?: Omit<NoteContent, 'status' | 'updatedAt' | 'updatedBy'>
  /** Textbook sections still being entered (published sections live in d.textbook). */
  textbookDraft?: TextbookSection[]
  versions: ContentVersion[]
}

export const contentId = (kind: ContentKind, chapterId: string) => `${kind}:${chapterId}`

const BOOK_SUBJECT: Record<SubjectId, string> = { physics: 'Physics', chemistry: 'Chemistry', maths: 'Mathematics', biology: 'Biology' }

export function bookName(c: Chapter) {
  return c.board === 'NCERT' ? `NCERT ${BOOK_SUBJECT[c.subject]}, Class ${c.classLevel}` : `Maharashtra State Board ${BOOK_SUBJECT[c.subject]}, Standard ${c.classLevel}`
}

/**
 * The AI notes draft for a chapter (AD-05 "Generate notes draft with AI"): key ideas from the
 * syllabus topics, formulas from the chapter's question templates and a solved example from one of them.
 */
export function aiNotesDraft(c: Chapter): NonNullable<ContentItem['notesDraft']> {
  const ncertId = c.id.replace(/^msb-/, '')
  const temps = TEMPLATES.filter((t) => t.chapterId === ncertId)
  const formulas = temps.filter((t, i, a) => a.findIndex((x) => x.formula === t.formula) === i).slice(0, 6).map((t) => ({ label: t.name, tex: t.formula }))
  const keyIdeas = c.topics.map((t) => {
    const tmp = temps.find((x) => x.topic === t.name)
    return tmp ? `${t.name}: learn to use ${tmp.name.toLowerCase()} and check units at every step.` : `${t.name}: know the definitions, the standard results and one solved example.`
  })
  const ex = temps.find((t) => t.type === 'numerical')
  let example: NonNullable<ContentItem['notesDraft']>['example'] = { question: `Write one solved example for ${c.topics[0]?.name ?? c.name}.`, steps: ['Add the steps of the solution here.'], answer: '—' }
  if (ex) {
    const q = ex.make(ex.cases[0], 0)
    example = { question: q.stem, steps: q.solution, answer: `${Number(q.answer.toFixed(3))}${q.unit ? ` ${q.unit}` : ''}` }
  }
  return { chapterId: c.id, keyIdeas, formulas, example, ai: true }
}

/** Section outline made from the syllabus topics, before the book text is entered. */
export function textbookOutline(c: Chapter): TextbookSection[] {
  return c.topics.map((t, i) => ({
    id: `${c.id}-s${i + 1}`,
    chapterId: c.id,
    title: `${c.order}.${i + 1} ${t.name}`,
    blocks: [{ type: 'p', text: '' }],
  }))
}

const EDITORS = ['Ankita Deshpande', 'Shivam Bagal']

function seedContent(): ContentItem[] {
  const d = db.peek()
  const chapters = d.chapters ?? []
  const notes = new Set((d.notes ?? []).filter((n) => n.status === 'published').map((n) => n.chapterId))
  const tb = new Set((d.textbook ?? []).map((s) => s.chapterId))
  const withTemplates = new Set(TEMPLATES.map((t) => t.chapterId))
  const out: ContentItem[] = []
  let reviewNotes = 0
  chapters.forEach((c, ci) => {
    const r = rng(hash(c.id) + 11)
    const ncert = c.board === 'NCERT'
    const by = EDITORS[ci % 2]

    // Textbook: entered section by section from the book.
    if (tb.has(c.id)) {
      out.push({ id: contentId('textbook', c.id), chapterId: c.id, kind: 'textbook', status: 'published', source: 'book', book: bookName(c), updatedAt: daysAgo(9, 16), updatedBy: 'Ankita Deshpande', versions: [
        { id: 'v3', at: daysAgo(9, 16), by: 'Ankita Deshpande', note: 'Published after proofreading', status: 'published' },
        { id: 'v2', at: daysAgo(11, 12), by: 'Shivam Bagal', note: 'Added section 3.3 and the solved examples', status: 'in_review' },
        { id: 'v1', at: daysAgo(15, 18), by: 'Ankita Deshpande', note: 'First three sections entered', status: 'draft' },
      ] })
    } else {
      const roll = r.next()
      const status: ContentStatus = ncert && c.subject === 'physics' && c.classLevel === 12 ? (roll < 0.5 ? 'in_review' : 'draft') : roll < 0.18 ? 'draft' : roll < 0.24 ? 'in_review' : 'missing'
      const at = daysAgo(r.int(1, 40), r.int(9, 19))
      out.push({
        id: contentId('textbook', c.id),
        chapterId: c.id,
        kind: 'textbook',
        status,
        source: 'book',
        book: bookName(c),
        ...(status !== 'missing' ? { updatedAt: at, updatedBy: by, textbookDraft: textbookOutline(c) } : {}),
        versions: status === 'missing' ? [] : [{ id: 'v1', at, by, note: status === 'in_review' ? 'All sections entered, sent for proofreading' : 'Section outline created from the syllabus', status }],
      })
    }

    // Maharashtra Board chapters use the notes and lecture of their NCERT twin; only the book text is their own.
    if (!ncert) return

    // Notes: AI draft from the chapter, checked and published by the content team.
    if (notes.has(c.id)) {
      out.push({ id: contentId('notes', c.id), chapterId: c.id, kind: 'notes', status: 'published', source: 'ai', updatedAt: daysAgo(5, 11), updatedBy: 'Ankita Deshpande', versions: [
        { id: 'v2', at: daysAgo(5, 11), by: 'Ankita Deshpande', note: 'Approved and published', status: 'published' },
        { id: 'v1', at: daysAgo(6, 15), by: 'AI studio', note: 'Notes draft generated with AI', status: 'in_review' },
      ] })
    } else if (ncert && withTemplates.has(c.id) && reviewNotes < 12) {
      reviewNotes++
      const at = daysAgo(r.int(1, 6), r.int(8, 20))
      out.push({ id: contentId('notes', c.id), chapterId: c.id, kind: 'notes', status: reviewNotes % 4 === 0 ? 'draft' : 'in_review', source: 'ai', updatedAt: at, updatedBy: 'AI studio', notesDraft: aiNotesDraft(c), versions: [{ id: 'v1', at, by: 'AI studio', note: 'Notes draft generated with AI', status: 'in_review' }] })
    } else {
      out.push({ id: contentId('notes', c.id), chapterId: c.id, kind: 'notes', status: 'missing', source: 'ai', versions: [] })
    }

    // Video: uploaded to Google Cloud Storage and converted for streaming (HLS).
    const slug = c.id.replace(/^(phy|che|mat|bio)-/, '')
    const file = `${slug}-lecture.mp4`
    const size = r.int(380, 1450)
    const vAt = daysAgo(r.int(3, 70), r.int(9, 20))
    let video: VideoUpload = { fileName: file, sizeMb: size, state: 'ready', progress: 100 }
    let status: ContentStatus = 'published'
    if (c.id === 'phy-12-wave-optics' || c.id === 'che-12-amines') {
      video = { fileName: file, sizeMb: size, state: 'processing', progress: c.id === 'che-12-amines' ? 35 : 72 }
      status = 'draft'
    } else if (c.id === 'mat-12-vector-algebra') {
      video = { fileName: file, sizeMb: size, state: 'failed', progress: 41, error: 'The upload stopped at 41%. Check the connection and upload the file again.' }
      status = 'draft'
    } else if (r.chance(0.12)) {
      out.push({ id: contentId('video', c.id), chapterId: c.id, kind: 'video', status: 'missing', source: 'upload', versions: [] })
      return
    }
    out.push({ id: contentId('video', c.id), chapterId: c.id, kind: 'video', status, source: 'upload', updatedAt: vAt, updatedBy: by, video, versions: [{ id: 'v1', at: vAt, by, note: status === 'published' ? 'Lecture uploaded and published' : 'Lecture uploaded', status }] })
  })
  return out
}

/* ------------------------------------------------------------------ AI studio */

export type RejectReason = 'duplicate' | 'ambiguous' | 'unverified'

export const REJECT_REASON: Record<RejectReason, string> = {
  duplicate: 'Duplicate of a question already in the bank',
  ambiguous: 'Ambiguous: more than one option can be argued as correct',
  unverified: 'Unverified: the three samples did not agree on the answer',
}

export interface AiItem {
  id: string
  question: Question
  outcome: 'accepted' | 'rejected'
  reason?: RejectReason
  /** For duplicates: the bank question it matches. */
  duplicateOf?: string
  state: 'pending' | 'approved' | 'discarded'
}

export interface AiJob {
  id: string
  topicId: string
  chapterId: string
  subject: SubjectId
  difficulty: Difficulty | 'mixed'
  count: number
  status: 'running' | 'done' | 'failed'
  progress: number
  createdAt: string
  createdBy: string
  finishedAt?: string
  items: AiItem[]
  /** LLM calls this job used. */
  calls: number
}

export interface AiUsage {
  /** LLM calls used in the current window. */
  used: number
  limit: number
  /** When the window resets. */
  resetsAt: string
  /** Calls per day, last 14 days, oldest first. */
  daily: number[]
}

declare module '../db' {
  interface DB {
    contentItems: ContentItem[]
    aiJobs: AiJob[]
    aiUsage: AiUsage
    templateState: Record<string, { active: boolean }>
  }
}

function seedUsage(): AiUsage {
  const r = rng(77)
  const reset = new Date()
  reset.setDate(1)
  reset.setMonth(reset.getMonth() + 1)
  reset.setHours(0, 0, 0, 0)
  return { used: 8420, limit: 10000, resetsAt: reset.toISOString(), daily: Array.from({ length: 14 }, () => r.int(180, 820)) }
}

function seedTemplateState(): Record<string, { active: boolean }> {
  // Two templates are switched off: their questions were too easy to guess.
  const off = new Set(['phy-dimensions', 'mat-radian'])
  return Object.fromEntries(TEMPLATES.map((t) => [t.id, { active: !off.has(t.id) }]))
}

/** Past jobs. Older ones were reviewed; their approved questions are added to the bank here. */
function seedJobs(): AiJob[] {
  const d = db.peek() as DB
  const plan: [string, Difficulty | 'mixed', number, number, 'reviewed' | 'pending' | 'failed', string][] = [
    ['phy-12-electrostatic-potential-and-capacitance--capacitors', 'mixed', 8, 0, 'pending', 'u_shivam'],
    ['bio-12-principles-of-inheritance-and-variation--mendels-laws', 'easy', 6, 1, 'pending', 'u_ankita'],
    ['phy-12-electromagnetic-induction--faradays-law', 'medium', 6, 2, 'reviewed', 'u_shivam'],
    ['mat-12-integrals--definite-integrals', 'easy', 5, 3, 'reviewed', 'u_ankita'],
    ['che-12-chemical-kinetics--half-life', 'easy', 4, 5, 'reviewed', 'u_shivam'],
    ['che-11-equilibrium--ionic-equilibrium-and-ph', 'easy', 6, 8, 'failed', 'u_ankita'],
  ]
  const out: AiJob[] = []
  plan.forEach(([topicId, difficulty, count, ago, state, by], k) => {
    const chapterId = topicId.split('--')[0]
    const chapter = d.chapters?.find((c) => c.id === chapterId)
    if (!chapter?.topics.some((t) => t.id === topicId)) return
    const createdAt = daysAgo(ago, 10 + k, 15)
    const finishedAt = daysAgo(ago, 10 + k, 17)
    const base = { id: `job_seed_${k + 1}`, topicId, chapterId, subject: chapter.subject, difficulty, count, createdAt, createdBy: by, calls: count * 2 }
    if (state === 'failed') {
      out.push({ ...base, status: 'failed', progress: 38, items: [], finishedAt })
      return
    }
    const items = buildItems(d, { topicId, difficulty, count, seed: 4100 + k * 37, by })
    if (state === 'reviewed') {
      for (const it of items) {
        it.state = it.outcome === 'accepted' ? 'approved' : 'discarded'
        if (it.state === 'approved') d.questions?.unshift({ ...it.question, usage: 12 + k * 9, updatedAt: finishedAt, updatedBy: by === 'u_shivam' ? 'Shivam Bagal' : 'Ankita Deshpande' })
      }
    }
    out.push({ ...base, status: 'done', progress: 100, items, finishedAt })
  })
  return out
}

registerSeed('contentItems', seedContent, 22)
registerSeed('aiJobs', seedJobs, 23)
registerSeed('aiUsage', seedUsage, 22)
registerSeed('templateState', seedTemplateState, 22)
