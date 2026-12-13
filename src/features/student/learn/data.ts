import { db, type DB } from '@/data/db'
import type { ActivityEvent, Chapter, ChapterProgress, Difficulty, NoteContent, PracticeAnswer, PracticeSession, Question, SubjectId, TestDef, TextbookSection, Topic } from '@/data/types'
import { EXAM_META } from '@/data/types'
import { chaptersOfStudent, currentPlan, findChapter, studentOf } from '@/data/services/students'
import { isCorrect, pickQuestions, testStatus } from '@/data/services/loop'
import { DEFAULT_PREFS, type ReadingState, type StudyPrefs } from '@/data/seed/student'
import { updateMastery } from '@/lib/mastery'
import { uid } from '@/lib/utils'

/**
 * Read and write helpers for the Learn area (ST-06 to ST-13).
 * Everything works on the local store; when the API is ready only this file changes.
 */

/* ------------------------------------------------------------------ syllabus */

/** The student's chapter by id, or null when it is not in their syllabus. */
export function studentChapter(d: DB, studentId: string, chapterId?: string) {
  if (!chapterId) return null
  return chaptersOfStudent(d, studentId).find((c) => c.id === chapterId) ?? null
}

export function chapterOfTopic(d: DB, studentId: string, topicId?: string): { topic: Topic; chapter: Chapter } | null {
  if (!topicId) return null
  for (const c of chaptersOfStudent(d, studentId)) {
    const t = c.topics.find((x) => x.id === topicId)
    if (t) return { topic: t, chapter: c }
  }
  return null
}

export function boardLabel(d: DB, studentId: string) {
  return EXAM_META[studentOf(d, studentId).exam].board
}

/** Previous and next chapter in the same subject (by class, then order). */
export function neighbours(d: DB, studentId: string, chapter: Chapter) {
  const list = chaptersOfStudent(d, studentId).filter((c) => c.subject === chapter.subject)
  const i = list.findIndex((c) => c.id === chapter.id)
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null, index: i, total: list.length }
}

/** Chapter number inside its class book, e.g. "Chapter 3". */
export const chapterNo = (c: Chapter) => `Chapter ${c.order}`

/* ------------------------------------------------------------------ content */

/**
 * Maharashtra Board chapters (ids "msb-…") share the exam-oriented notes and questions of their
 * NCERT twin until board-specific items are added. The textbook is never shared: it is the board's own book.
 */
function twinOf(chapterId: string) {
  return chapterId.startsWith('msb-') ? chapterId.slice(4) : null
}

function contentChapterIds(chapterId: string) {
  const t = twinOf(chapterId)
  return t ? [chapterId, t] : [chapterId]
}

/** Published short notes for a chapter, or null. */
export function notesFor(d: DB, chapterId: string): NoteContent | null {
  for (const id of contentChapterIds(chapterId)) {
    const n = d.notes.find((x) => x.chapterId === id && x.status === 'published')
    if (n) return n
  }
  return null
}

/** The chapter's textbook sections in book order. */
export function sectionsFor(d: DB, chapterId: string): TextbookSection[] {
  return d.textbook.filter((s) => s.chapterId === chapterId)
}

/** The student's topic id for a question (maps an NCERT topic onto its Maharashtra Board twin). */
export function topicIdFor(q: Question, chapter: Chapter) {
  return chapter.topics.find((t) => t.id === q.topicId || t.id === `msb-${q.topicId}`)?.id ?? q.topicId
}

/** Practice questions the student can see for a chapter (active, checked, for their exam). */
export function chapterQuestions(d: DB, studentId: string, chapter: Chapter): Question[] {
  const exam = studentOf(d, studentId).exam
  const ids = new Set(contentChapterIds(chapter.id))
  return d.questions.filter((q) => ids.has(q.chapterId) && q.status === 'active' && q.verification !== 'unverified' && q.verification !== 'failed' && q.exams.includes(exam))
}

export function questionCountByTopic(d: DB, studentId: string, chapter: Chapter) {
  const map = new Map<string, number>()
  for (const q of chapterQuestions(d, studentId, chapter)) {
    const t = topicIdFor(q, chapter)
    map.set(t, (map.get(t) ?? 0) + 1)
  }
  return map
}

/* ------------------------------------------------------------------ progress */

export function progressOf(d: DB, studentId: string, chapterId: string): ChapterProgress | undefined {
  return d.progress.find((p) => p.studentId === studentId && p.chapterId === chapterId)
}

function ensureProgress(d: DB, studentId: string, chapterId: string): ChapterProgress {
  let p = progressOf(d, studentId, chapterId)
  if (!p) {
    p = { studentId, chapterId, textbookRead: 0, notesRead: false, videoWatched: 0, videoPosition: 0, practiceDone: 0 }
    d.progress.push(p)
  }
  return p
}

/** Insert or update one activity event (one per study visit, so the parent feed stays readable). */
function upsertActivity(d: DB, e: ActivityEvent) {
  const i = d.activity.findIndex((x) => x.id === e.id)
  if (i >= 0) d.activity[i] = e
  else d.activity.unshift(e)
}

export function readingOf(d: DB, studentId: string, chapterId: string): ReadingState | undefined {
  return d.readingState.find((r) => r.studentId === studentId && r.chapterId === chapterId)
}

/** Textbook % read: the larger of saved progress and sections read. */
export function textbookPct(d: DB, studentId: string, chapterId: string) {
  const p = progressOf(d, studentId, chapterId)
  const total = sectionsFor(d, chapterId).length
  const read = readingOf(d, studentId, chapterId)?.readSections.length ?? 0
  return Math.max(p?.textbookRead ?? 0, total ? Math.round((read / total) * 100) : 0)
}

export function prefsOf(d: DB, studentId: string): StudyPrefs {
  return d.studyPrefs.find((p) => p.studentId === studentId) ?? { studentId, ...DEFAULT_PREFS }
}

export function setPrefs(studentId: string, patch: Partial<Omit<StudyPrefs, 'studentId'>>) {
  db.update((d) => {
    const p = d.studyPrefs.find((x) => x.studentId === studentId)
    if (p) Object.assign(p, patch)
    else d.studyPrefs.push({ studentId, ...DEFAULT_PREFS, ...patch })
  })
}

/** Save where the student is in the book, which sections are read, and log the reading visit. */
export function saveReading(studentId: string, chapter: Chapter, opts: { sectionId: string; read?: string; markAll?: boolean; visitId: string; minutes: number }) {
  db.update((d) => {
    const now = new Date().toISOString()
    const sections = sectionsFor(d, chapter.id)
    let r = readingOf(d, studentId, chapter.id)
    if (!r) {
      r = { studentId, chapterId: chapter.id, readSections: [], updatedAt: now }
      d.readingState.push(r)
    }
    r.sectionId = opts.sectionId
    r.updatedAt = now
    if (opts.markAll) r.readSections = sections.map((s) => s.id)
    else if (opts.read && !r.readSections.includes(opts.read)) r.readSections.push(opts.read)
    const p = ensureProgress(d, studentId, chapter.id)
    const pct = sections.length ? Math.round((r.readSections.filter((id) => sections.some((s) => s.id === id)).length / sections.length) * 100) : 0
    p.textbookRead = opts.markAll ? 100 : Math.max(p.textbookRead, pct)
    p.lastOpened = { kind: 'textbook', at: now, sectionId: opts.sectionId }
    // One activity event per visit, once the student has actually read something.
    if (opts.read || opts.markAll || opts.minutes >= 1 || d.activity.some((a) => a.id === `act_tb_${opts.visitId}`)) {
      upsertActivity(d, { id: `act_tb_${opts.visitId}`, studentId, type: 'textbook', at: now, minutes: Math.max(1, Math.round(opts.minutes)), chapterId: chapter.id, title: `Read textbook: ${chapter.name}`, value: p.textbookRead })
    }
  })
}

export function markNotesRead(studentId: string, chapter: Chapter, minutes: number) {
  db.update((d) => {
    const now = new Date().toISOString()
    const p = ensureProgress(d, studentId, chapter.id)
    p.notesRead = true
    p.lastOpened = { kind: 'notes', at: now }
    upsertActivity(d, { id: uid('act'), studentId, type: 'notes', at: now, minutes: Math.max(1, Math.round(minutes)), chapterId: chapter.id, title: `Read notes: ${chapter.name}`, value: 100 })
  })
}

/** Remember that the notes were opened (for "Continue learning"). */
export function touchNotes(studentId: string, chapterId: string) {
  db.update((d) => {
    ensureProgress(d, studentId, chapterId).lastOpened = { kind: 'notes', at: new Date().toISOString() }
  })
}

export function saveVideo(studentId: string, chapter: Chapter, opts: { position: number; duration: number; maxReached: number; visitId: string; watchedSec: number }) {
  db.update((d) => {
    const now = new Date().toISOString()
    const p = ensureProgress(d, studentId, chapter.id)
    const ended = opts.duration > 0 && opts.position >= opts.duration - 2
    p.videoPosition = ended ? 0 : Math.round(opts.position)
    if (opts.duration > 0) p.videoWatched = Math.max(p.videoWatched, Math.min(100, Math.round((opts.maxReached / opts.duration) * 100)))
    if (ended) p.videoWatched = 100
    p.lastOpened = { kind: 'video', at: now }
    if (opts.watchedSec >= 20) {
      upsertActivity(d, { id: `act_v_${opts.visitId}`, studentId, type: 'video', at: now, minutes: Math.max(1, Math.round(opts.watchedSec / 60)), chapterId: chapter.id, title: `Watched video: ${chapter.name}`, value: p.videoWatched })
    }
  })
}

/* ------------------------------------------------------------------ chapter hub */

export type StepKey = 'A' | 'B' | 'C' | 'D' | 'E'

const TASK_STEP: Record<string, StepKey> = { lesson: 'A', notes: 'B', video: 'C', practice: 'D', test: 'E' }

/** The step to suggest: the plan's next task in this chapter, else the first unfinished step. */
export function suggestedStep(d: DB, studentId: string, chapter: Chapter): { step: StepKey; reason: string } {
  const p = progressOf(d, studentId, chapter.id)
  const hasBook = sectionsFor(d, chapter.id).length > 0
  const complete: Record<StepKey, boolean> = {
    A: !hasBook || textbookPct(d, studentId, chapter.id) >= 100,
    B: !!p?.notesRead || !notesFor(d, chapter.id),
    C: (p?.videoWatched ?? 0) >= 90,
    D: false,
    E: false,
  }
  const { active } = currentPlan(d, studentId)
  const task = active?.tasks.find((t) => !t.done && t.chapterId === chapter.id && !complete[TASK_STEP[t.type]])
  if (task) return { step: TASK_STEP[task.type], reason: 'In your plan this week' }
  if (hasBook && textbookPct(d, studentId, chapter.id) < 100) return { step: 'A', reason: 'Next step in this chapter' }
  if (!p?.notesRead && notesFor(d, chapter.id)) return { step: 'B', reason: 'Next step in this chapter' }
  if ((p?.videoWatched ?? 0) < 90) return { step: 'C', reason: 'Next step in this chapter' }
  if ((p?.practiceDone ?? 0) < 10) return { step: 'D', reason: 'Next step in this chapter' }
  if (p?.chapterTestScore == null) return { step: 'E', reason: 'Next step in this chapter' }
  return { step: 'D', reason: 'Keep your mastery fresh' }
}

export function chapterTests(d: DB, studentId: string, chapterId: string) {
  const list = d.tests.filter((t) => t.kind === 'chapter' && t.studentId === studentId && t.chapterId === chapterId)
  const open = list.find((t) => testStatus(d, t) !== 'done' && t.questionIds.length > 0) ?? null
  const done = list
    .map((t) => ({ t, a: d.attempts.find((a) => a.testId === t.id && a.status === 'submitted') }))
    .filter((x) => x.a)
    .sort((x, y) => (y.a!.submittedAt ?? '').localeCompare(x.a!.submittedAt ?? ''))
  return { open, last: done[0]?.t ?? null as TestDef | null, lastScore: done[0]?.a?.result?.score }
}

/** Whether the question bank has enough to build a chapter test for this chapter. */
export function chapterTestReady(d: DB, studentId: string, chapterId: string) {
  return pickQuestions(d, studentId, { chapterId, count: 10, seed: 1 }).length > 0
}

/* ------------------------------------------------------------------ search */

export interface SearchHit<T> {
  item: T
  score: number
}

export function norm(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '')
}

function scoreOf(text: string, q: string) {
  const t = norm(text)
  if (t === q) return 4
  if (t.startsWith(q)) return 3
  if (t.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 2
  if (t.includes(q)) return 1
  return 0
}

export function searchSyllabus(d: DB, studentId: string, query: string, subject?: SubjectId) {
  const q = norm(query.trim())
  if (!q) return { chapters: [], topics: [] }
  const chapters: SearchHit<Chapter>[] = []
  const topics: SearchHit<{ topic: Topic; chapter: Chapter }>[] = []
  for (const c of chaptersOfStudent(d, studentId)) {
    if (subject && c.subject !== subject) continue
    const cs = scoreOf(c.name, q)
    if (cs) chapters.push({ item: c, score: cs })
    for (const t of c.topics) {
      const ts = scoreOf(t.name, q)
      if (ts) topics.push({ item: { topic: t, chapter: c }, score: ts })
    }
  }
  const by = <T,>(a: SearchHit<T>, b: SearchHit<T>) => b.score - a.score
  return { chapters: chapters.sort(by).map((h) => h.item), topics: topics.sort(by).map((h) => h.item) }
}

/* ------------------------------------------------------------------ practice (ST-12, ST-13) */

export type PracticeDifficulty = Difficulty | 'mixed'

const DIFF_FACTOR: Record<Difficulty, number> = { easy: 0.8, medium: 1, hard: 1.2 }

function shuffle<T>(list: T[], seed: number) {
  let s = seed % 233280 || 7
  const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280
  return [...list].map((x) => ({ x, k: rand() })).sort((a, b) => a.k - b.k).map((o) => o.x)
}

export interface PracticeSet {
  questions: Question[]
  /** How many came from the topic itself; the rest are from the same chapter. */
  fromTopic: number
}

/**
 * Pick a practice set: the topic's questions at the chosen difficulty first, then the topic's other
 * questions, then the rest of the chapter. Never repeats a question inside one set.
 */
export function buildPracticeSet(d: DB, studentId: string, chapter: Chapter, topicId: string, difficulty: PracticeDifficulty, count: number, seed = Date.now()): PracticeSet {
  const all = chapterQuestions(d, studentId, chapter)
  const inTopic = all.filter((q) => topicIdFor(q, chapter) === topicId)
  const rest = all.filter((q) => topicIdFor(q, chapter) !== topicId)
  const fits = (q: Question) => difficulty === 'mixed' || q.difficulty === difficulty
  const ordered = [
    ...shuffle(inTopic.filter(fits), seed),
    ...shuffle(inTopic.filter((q) => !fits(q)), seed + 1),
    ...shuffle(rest.filter(fits), seed + 2),
    ...shuffle(rest.filter((q) => !fits(q)), seed + 3),
  ]
  let questions = ordered.slice(0, count)
  if (difficulty === 'mixed') {
    // Mixed sets go easy → hard so the student warms up.
    const rank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 }
    questions = [...questions].sort((a, b) => rank[a.difficulty] - rank[b.difficulty])
  }
  return { questions, fromTopic: questions.filter((q) => topicIdFor(q, chapter) === topicId).length }
}

export function masteryOf(d: DB, studentId: string, topicId: string) {
  return d.mastery.find((m) => m.studentId === studentId && m.topicId === topicId)?.value ?? null
}

export function startPractice(studentId: string, chapter: Chapter, topicId: string, difficulty: PracticeDifficulty, questionIds: string[]) {
  return db.update((d) => {
    const s: PracticeSession = {
      id: uid('prac'),
      studentId,
      topicId,
      chapterId: chapter.id,
      difficulty,
      count: questionIds.length,
      questionIds,
      answers: [],
      startedAt: new Date().toISOString(),
      masteryBefore: masteryOf(d, studentId, topicId),
      masteryAfter: masteryOf(d, studentId, topicId),
    }
    d.practice.push(s)
    return s.id
  })
}

/**
 * Record one answer: grade it, update mastery for the question's topic, count it in the chapter's
 * progress and keep one activity event for the whole session up to date.
 */
export function answerPractice(sessionId: string, answer: Omit<PracticeAnswer, 'correct'>) {
  return db.update((d) => {
    const s = d.practice.find((x) => x.id === sessionId)
    const q = d.questions.find((x) => x.id === answer.questionId)
    const chapter = s ? findChapter(d, s.chapterId) : null
    if (!s || !q || !chapter) return false
    const correct = isCorrect(q, answer.value)
    if (!s.answers.some((a) => a.questionId === q.id)) s.answers.push({ ...answer, correct })

    const topicId = topicIdFor(q, chapter)
    const rec = d.mastery.find((m) => m.studentId === s.studentId && m.topicId === topicId)
    const factor = DIFF_FACTOR[q.difficulty] * (answer.hintUsed ? 0.75 : 1)
    const next = updateMastery(rec?.value ?? null, correct, factor)
    const now = new Date().toISOString()
    if (rec) {
      rec.value = next
      rec.attempts++
      rec.updatedAt = now
    } else d.mastery.push({ studentId: s.studentId, topicId, value: next, attempts: 1, updatedAt: now })
    s.masteryAfter = masteryOf(d, s.studentId, s.topicId)

    ensureProgress(d, s.studentId, chapter.id).practiceDone++

    const right = s.answers.filter((a) => a.correct).length
    const secs = s.answers.reduce((x, a) => x + a.timeSec, 0)
    const topicName = chapter.topics.find((t) => t.id === s.topicId)?.name ?? chapter.name
    upsertActivity(d, {
      id: `act_${s.id}`,
      studentId: s.studentId,
      type: 'practice',
      at: now,
      minutes: Math.max(1, Math.round(secs / 60)),
      chapterId: chapter.id,
      topicId: s.topicId,
      title: `Practised ${topicName}`,
      value: Number((right / s.answers.length).toFixed(2)),
      detail: `${s.answers.length} ${s.answers.length === 1 ? 'question' : 'questions'}`,
    })
    return correct
  })
}

export function endPractice(sessionId: string) {
  db.update((d) => {
    const s = d.practice.find((x) => x.id === sessionId)
    if (s && !s.endedAt) s.endedAt = new Date().toISOString()
  })
}

/** Ending before the first answer leaves nothing behind. */
export function discardPractice(sessionId: string) {
  db.update((d) => {
    d.practice = d.practice.filter((x) => x.id !== sessionId || x.answers.length > 0)
  })
}

export function lastPractice(d: DB, studentId: string, topicId: string) {
  return d.practice
    .filter((p) => p.studentId === studentId && p.topicId === topicId && p.answers.length > 0)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
}

export const learnPaths = {
  practiceSummary: (topicId: string, sessionId: string) => `/practice/${topicId}/summary/${sessionId}`,
  practiceSession: (topicId: string, sessionId: string) => `/practice/${topicId}?session=${sessionId}`,
}
