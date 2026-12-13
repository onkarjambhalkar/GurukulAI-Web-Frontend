import { db, type DB } from '../db'
import type { Difficulty, Question } from '../types'
import type { AiItem, AiJob } from '../seed/admin-content'
import { TEMPLATES, varyCase } from '../seed/content/generated'
import { findTopic, userName } from './students'
import { audit } from './reports'
import { uid } from '@/lib/utils'

/**
 * AI studio (AD-08), simulated in the browser. A job asks for `count` questions on one topic:
 * - topics with a numerical template get new parameter values, so the answer is computed and SymPy-checked;
 * - other topics get LLM rewrites of conceptual questions, checked by 3-sample agreement;
 * - anything that matches the bank is rejected as a duplicate, and drafts the samples disagree on are rejected.
 */

const PREFIX = ['Choose the correct option. ', 'Select the right answer. ', 'Read carefully. ']

export function templatesForTopic(d: DB, topicId: string) {
  const f = findTopic(d, topicId)
  if (!f) return []
  const ncert = f.chapter.id.replace(/^msb-/, '')
  return TEMPLATES.filter((t) => t.chapterId === ncert && t.topic === f.topic.name && d.templateState?.[t.id]?.active !== false)
}

/** LLM calls a job of this size would use: one per template question, three per LLM question. */
export function estimateCalls(d: DB, topicId: string, count: number) {
  return templatesForTopic(d, topicId).length ? count : count * 3
}

export function buildItems(d: DB, opts: { topicId: string; difficulty: Difficulty | 'mixed'; count: number; seed: number; by: string }): AiItem[] {
  const f = findTopic(d, opts.topicId)
  if (!f) return []
  const { chapter, topic } = f
  const exams = chapter.exams
  const temps = templatesForTopic(d, opts.topicId).filter((t) => opts.difficulty === 'mixed' || t.difficulty === opts.difficulty)
  const bank = d.questions.filter((q) => q.topicId === opts.topicId || q.topicId === `msb-${opts.topicId}` || `msb-${q.topicId}` === opts.topicId)
  const seen = new Set(bank.map((q) => q.stem))
  const now = new Date().toISOString()
  const base = (i: number, q: Omit<Question, 'id' | 'chapterId' | 'topicId' | 'subject' | 'exams' | 'status' | 'usage' | 'updatedAt' | 'updatedBy'>): Question => ({
    ...q,
    id: `ai-${opts.seed.toString(36)}-${i + 1}`,
    chapterId: chapter.id,
    topicId: topic.id,
    subject: chapter.subject,
    exams,
    status: 'active',
    usage: 0,
    updatedAt: now,
    updatedBy: 'AI studio',
  })
  const items: AiItem[] = []
  for (let i = 0; i < opts.count; i++) {
    const id = `${opts.seed.toString(36)}-${i + 1}`
    if (temps.length) {
      const t = temps[i % temps.length]
      const c = t.cases[(i + opts.seed) % t.cases.length]
      const factor = [2, 3][(i + opts.seed) % 2] * (Math.floor(i / (temps.length * 2)) + 1)
      const v = varyCase(t, c, factor)
      const body = t.make(v ?? c, i + opts.seed)
      const q = base(i, { ...body, type: t.type, difficulty: t.difficulty, source: 'template', templateId: t.id, verification: 'sympy' })
      if (!v || seen.has(q.stem)) {
        const dup = bank.find((b) => b.stem === q.stem) ?? bank.find((b) => b.templateId === t.id)
        items.push({ id, question: { ...q, verification: 'unverified' }, outcome: 'rejected', reason: 'duplicate', duplicateOf: dup?.id, state: 'pending' })
      } else if (!Number.isFinite(q.answer)) {
        items.push({ id, question: { ...q, verification: 'failed' }, outcome: 'rejected', reason: 'unverified', state: 'pending' })
      } else {
        seen.add(q.stem)
        items.push({ id, question: q, outcome: 'accepted', state: 'pending' })
      }
      continue
    }
    const pool = bank.filter((b) => b.type === 'mcq' && b.options?.length === 4 && (opts.difficulty === 'mixed' || b.difficulty === opts.difficulty))
    const src = pool[i % Math.max(1, pool.length)]
    if (!src) {
      const q = base(i, { type: 'mcq', difficulty: opts.difficulty === 'mixed' ? 'medium' : opts.difficulty, stem: `Which statement about ${topic.name.toLowerCase()} is correct?`, options: ['Statement A', 'Statement B', 'Statement C', 'Statement D'], answer: 0, solution: ['The three samples chose different options.'], source: 'llm', verification: 'unverified' })
      items.push({ id, question: q, outcome: 'rejected', reason: i % 2 ? 'ambiguous' : 'unverified', state: 'pending' })
      continue
    }
    if (i % 3 === 2) {
      items.push({ id, question: base(i, { ...src, source: 'llm', verification: 'unverified' }), outcome: 'rejected', reason: 'duplicate', duplicateOf: src.id, state: 'pending' })
      continue
    }
    // Reworded with the options in a new order; the answer index follows its option.
    const shift = (i % 3) + 1
    const options = src.options!.map((_, k) => src.options![(k + shift) % 4])
    const answer = (src.answer - shift + 4) % 4
    const distractors = src.distractors ? Object.fromEntries(Object.entries(src.distractors).map(([k, v]) => [String((Number(k) - shift + 4) % 4), v])) : undefined
    const stem = PREFIX[i % PREFIX.length] + src.stem
    if (seen.has(stem)) {
      items.push({ id, question: base(i, { ...src, stem, source: 'llm', verification: 'unverified' }), outcome: 'rejected', reason: 'duplicate', duplicateOf: src.id, state: 'pending' })
      continue
    }
    seen.add(stem)
    const q = base(i, { type: 'mcq', difficulty: src.difficulty, stem, options, answer, distractors, solution: src.solution, hint: src.hint, source: 'llm', verification: 'agreement' })
    items.push({ id, question: q, outcome: 'accepted', state: 'pending' })
  }
  return items
}

/** Start a generation job. Returns the job id, or an error when the rate limit would be passed. */
export function startJob(opts: { topicId: string; difficulty: Difficulty | 'mixed'; count: number; adminId: string }): { ok: true; id: string } | { ok: false; error: string } {
  return db.update((d) => {
    const f = findTopic(d, opts.topicId)
    if (!f) return { ok: false as const, error: 'Choose a topic.' }
    const calls = estimateCalls(d, opts.topicId, opts.count)
    if (d.aiUsage.used + calls > d.aiUsage.limit) return { ok: false as const, error: `This job needs about ${calls} LLM calls and only ${d.aiUsage.limit - d.aiUsage.used} are left until the limit resets.` }
    const job: AiJob = { id: uid('job'), topicId: opts.topicId, chapterId: f.chapter.id, subject: f.chapter.subject, difficulty: opts.difficulty, count: opts.count, status: 'running', progress: 4, createdAt: new Date().toISOString(), createdBy: opts.adminId, items: [], calls }
    d.aiJobs.unshift(job)
    d.aiUsage.used += calls
    d.aiUsage.daily[d.aiUsage.daily.length - 1] += calls
    audit(d, opts.adminId, 'ai', 'Started generation job', `${f.topic.name} · ${opts.count} questions`, '/admin/ai')
    return { ok: true as const, id: job.id }
  })
}

/** Move running jobs forward; finished ones get their results. Called on a timer by the AI studio. */
export function tickJobs() {
  const running = db.get().aiJobs.some((j) => j.status === 'running')
  if (!running) return
  db.update((d) => {
    for (const j of d.aiJobs) {
      if (j.status !== 'running') continue
      j.progress = Math.min(100, j.progress + 9 + Math.round(Math.random() * 12))
      if (j.progress >= 100) {
        j.items = buildItems(d, { topicId: j.topicId, difficulty: j.difficulty, count: j.count, seed: parseInt(j.id.replace(/\D/g, '').slice(-6) || '7', 10), by: j.createdBy })
        j.status = 'done'
        j.finishedAt = new Date().toISOString()
      }
    }
  })
}

/** Add accepted items to the question bank (or discard them). */
export function decideItems(jobId: string, itemIds: string[], decision: 'approved' | 'discarded', adminId: string) {
  db.update((d) => {
    const j = d.aiJobs.find((x) => x.id === jobId)
    if (!j) return
    let n = 0
    for (const it of j.items) {
      if (!itemIds.includes(it.id) || it.state !== 'pending') continue
      it.state = decision
      if (decision === 'approved' && it.outcome === 'accepted') {
        d.questions.unshift({ ...it.question, updatedAt: new Date().toISOString(), updatedBy: userName(d, adminId) })
        n++
      }
    }
    const topic = findTopic(d, j.topicId)?.topic.name ?? ''
    audit(d, adminId, 'ai', decision === 'approved' ? 'Approved AI questions' : 'Discarded AI questions', `${topic} · ${decision === 'approved' ? n : itemIds.length} questions`, '/admin/ai')
  })
}
