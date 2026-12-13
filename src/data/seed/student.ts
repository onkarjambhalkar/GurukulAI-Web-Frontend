import { db, registerSeed } from '../db'
import { daysAgo } from '../time'
import { U } from './core'

/**
 * Extra collections for the student study screens (Learn area: ST-06 to ST-13).
 *
 *  - studyPrefs:   reader font size, video "Low data" switch and playback speed, per student.
 *  - readingState: where the student is in each chapter's textbook and which sections they have read.
 *
 * Both are seeded after the core data (order 20+), so they can read chapters, textbook and progress.
 */

export type ReaderFontSize = 0 | 1 | 2

export interface StudyPrefs {
  studentId: string
  /** 0 = normal, 1 = large, 2 = extra large. */
  fontSize: ReaderFontSize
  /** Video plays at the lowest quality to save mobile data. */
  lowData: boolean
  /** Video playback speed, e.g. 1 or 1.25. */
  speed: number
}

export interface ReadingState {
  studentId: string
  chapterId: string
  /** The section the student was last reading. */
  sectionId?: string
  /** Sections the student has read to the end. */
  readSections: string[]
  updatedAt: string
}

declare module '../db' {
  interface DB {
    studyPrefs: StudyPrefs[]
    readingState: ReadingState[]
  }
}

export const DEFAULT_PREFS: Omit<StudyPrefs, 'studentId'> = { fontSize: 0, lowData: false, speed: 1 }

function seedPrefs(): StudyPrefs[] {
  return [
    { studentId: U.riya, fontSize: 0, lowData: false, speed: 1.25 },
    { studentId: U.sneha, fontSize: 1, lowData: false, speed: 1 },
    // Omkar studies on mobile data in Kolhapur
    { studentId: U.omkar, fontSize: 0, lowData: true, speed: 1 },
  ]
}

/** Reading positions that match each student's seeded textbook progress. */
function seedReading(): ReadingState[] {
  const d = db.peek()
  const sections = d.textbook ?? []
  const out: ReadingState[] = []
  for (const p of d.progress ?? []) {
    if (!p.textbookRead) continue
    const list = sections.filter((s) => s.chapterId === p.chapterId)
    if (!list.length) continue
    const n = Math.min(list.length, Math.floor((p.textbookRead / 100) * list.length + 0.0001))
    const read = list.slice(0, n).map((s) => s.id)
    const current = list[Math.min(n, list.length - 1)]
    out.push({ studentId: p.studentId, chapterId: p.chapterId, sectionId: current?.id, readSections: read, updatedAt: p.lastOpened?.at ?? daysAgo(3) })
  }
  return out
}

registerSeed('studyPrefs', seedPrefs, 20)
registerSeed('readingState', seedReading, 21)
