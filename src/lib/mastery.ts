/**
 * Mastery and planner maths from the spec (Web_UI_Build_Plan.md › AI plan):
 *   mastery update  m ← m + α·d·(c − m), α = 0.3
 *   priority        P = w·(1 − m)·r
 *   target          m* = 0.75; milestones 30 → 50 → 70
 */

export type Band = 'none' | 'weak' | 'developing' | 'good' | 'mastered'

export const BANDS: Record<Band, { label: string; min: number }> = {
  none: { label: 'Not started', min: -1 },
  weak: { label: 'Weak', min: 0 },
  developing: { label: 'Developing', min: 0.4 },
  good: { label: 'Good', min: 0.6 },
  mastered: { label: 'Mastered', min: 0.75 },
}

export const ALPHA = 0.3
export const TARGET_MASTERY = 0.75
export const PREREQ_THRESHOLD = 0.6
export const MILESTONES = [30, 50, 70] as const

export function bandOf(m: number | null | undefined): Band {
  if (m == null) return 'none'
  if (m >= 0.75) return 'mastered'
  if (m >= 0.6) return 'good'
  if (m >= 0.4) return 'developing'
  return 'weak'
}

export const bandLabel = (m: number | null | undefined) => BANDS[bandOf(m)].label

/**
 * One answer's effect on a topic's mastery.
 * @param m current mastery (null = not started, treated as 0.3)
 * @param correct 1 if correct, 0 if wrong
 * @param difficulty 0.8 easy, 1 medium, 1.2 hard
 */
export function updateMastery(m: number | null, correct: boolean, difficulty = 1) {
  const cur = m ?? 0.3
  const next = cur + ALPHA * difficulty * ((correct ? 1 : 0) - cur)
  return Math.max(0, Math.min(1, Number(next.toFixed(3))))
}

/** P = w·(1 − m)·r  (w: weightage in marks, r: recency/relevance 0..1) */
export function priority(weightage: number, m: number | null, relevance = 1) {
  return weightage * (1 - (m ?? 0)) * relevance
}

/** Expected marks gain if the topic reaches the target mastery. */
export function expectedGain(weightage: number, m: number | null) {
  return Math.max(0, Number((weightage * (TARGET_MASTERY - (m ?? 0))).toFixed(1)))
}

/** Next milestone mark above the current score, e.g. 41 -> 50. */
export function nextMilestone(score: number) {
  return MILESTONES.find((x) => x > score) ?? 100
}
