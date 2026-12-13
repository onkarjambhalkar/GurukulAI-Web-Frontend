import type { Difficulty, NoteContent, TextbookSection } from '@/data/types'

/** Authoring shape for one question in the content seed files. */
export interface QSeed {
  chapterId: string
  topicId: string
  type: 'mcq' | 'numerical'
  difficulty: Difficulty
  /** May use $inline$ and $$block$$ LaTeX (escape backslashes in TS strings: '\\frac'). */
  stem: string
  /** MCQ only: exactly four options. */
  options?: string[]
  /** MCQ: index 0-3 of the correct option. Numerical: the numeric answer. */
  answer: number
  unit?: string
  tolerance?: number
  solution: string[]
  /** MCQ: why each wrong option is tempting, keyed by option index. */
  distractors?: Record<number, string>
  hint?: string
}

export type NoteSeed = Omit<NoteContent, 'status' | 'updatedAt' | 'updatedBy' | 'ai'> & { ai?: boolean }

export type TextbookSeed = TextbookSection

export interface ContentPack {
  questions: QSeed[]
  notes: NoteSeed[]
  textbook: TextbookSeed[]
}
