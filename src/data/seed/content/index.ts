import type { Chapter, ExamId, NoteContent, Question, SubjectId, TextbookSection, VideoLecture } from '@/data/types'
import { db } from '../../db'
import type { ContentPack } from './types'
import { physics } from './physics'
import { generateQuestions } from './generated'

/**
 * Content seed. Each subject file exports a ContentPack.
 * Add a subject: create ./<subject>.ts and list it here.
 */
const PACKS: { subject: SubjectId; pack: ContentPack }[] = [{ subject: 'physics', pack: physics }]

const EXAMS: Record<SubjectId, ExamId[]> = {
  physics: ['JEE', 'NEET', 'CET'],
  chemistry: ['JEE', 'NEET', 'CET'],
  maths: ['JEE', 'CET'],
  biology: ['NEET', 'CET'],
}

const AUTHORS = ['Ankita Deshpande', 'Shivam Bagal', 'AI studio']

export function seedQuestions(): Question[] {
  const out: Question[] = []
  for (const { subject, pack } of PACKS) {
    pack.questions.forEach((q, i) => {
      const n = out.length
      out.push({
        ...q,
        id: `q-${q.chapterId}-${i + 1}`,
        subject,
        source: n % 3 === 0 ? 'template' : n % 3 === 1 ? 'llm' : 'manual',
        verification: q.type === 'numerical' || n % 3 === 0 ? 'sympy' : 'agreement',
        exams: EXAMS[subject],
        status: 'active',
        usage: 40 + ((n * 37) % 900),
        updatedAt: new Date(Date.now() - ((n * 13) % 60) * 86400000).toISOString(),
        updatedBy: AUTHORS[n % AUTHORS.length],
      })
    })
  }
  // Template and conceptual questions for every subject (./generated.ts).
  const chapters = (db.peek().chapters ?? []) as Chapter[]
  const subjectOf = new Map(chapters.map((c) => [c.id, c.subject]))
  generateQuestions(chapters).forEach((g, i) => {
    const n = out.length
    const { templateId, ...q } = g
    // A few LLM questions are still waiting for a check, and a few old ones are retired,
    // so the question bank filters have something to show.
    const verification = g.source === 'template' ? 'sympy' : g.source === 'manual' ? 'agreement' : i % 11 === 5 ? 'unverified' : i % 29 === 7 ? 'failed' : 'agreement'
    out.push({
      ...q,
      ...(templateId ? { templateId } : {}),
      subject: subjectOf.get(g.chapterId) ?? 'physics',
      verification,
      status: i % 37 === 13 ? 'retired' : 'active',
      usage: g.source === 'template' ? 20 + ((n * 53) % 700) : 5 + ((n * 31) % 400),
      updatedAt: new Date(Date.now() - ((n * 7) % 90) * 86400000).toISOString(),
      updatedBy: g.source === 'manual' ? AUTHORS[n % 2] : 'AI studio',
    })
  })
  return out
}

export function seedNotes(): NoteContent[] {
  return PACKS.flatMap(({ pack }) =>
    pack.notes.map((n, i) => ({
      ...n,
      ai: n.ai ?? true,
      status: 'published' as const,
      updatedAt: new Date(Date.now() - (5 + i) * 86400000).toISOString(),
      updatedBy: 'Ankita Deshpande',
    })),
  )
}

export function seedTextbook(): TextbookSection[] {
  return PACKS.flatMap(({ pack }) => pack.textbook)
}

/** One free sample video stands in for every chapter until real lectures are uploaded. */
export const SAMPLE_VIDEO = {
  src: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  durationSec: 596,
}

export function videoFor(chapterId: string, chapterName: string): VideoLecture {
  return {
    chapterId,
    title: `${chapterName}: full lecture`,
    durationSec: SAMPLE_VIDEO.durationSec,
    src: SAMPLE_VIDEO.src,
    timestamps: [
      { t: 0, label: 'Introduction' },
      { t: 95, label: 'Key ideas' },
      { t: 260, label: 'Formulas' },
      { t: 410, label: 'Solved example' },
      { t: 540, label: 'Summary' },
    ],
    status: 'ready',
  }
}
