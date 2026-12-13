import type { DB } from '@/data/db'
import { chaptersOfStudent, subjectsOfStudent } from '@/data/services/students'
import { WEEKDAYS, type Chapter, type FocusTopic, type OnboardingStep, type Plan, type PlanTask, type PlanTaskType, type Weekday } from '@/data/types'
import { startOfWeek } from '@/data/time'
import { expectedGain, priority } from '@/lib/mastery'
import { uid } from '@/lib/utils'

/* ------------------------------------------------------------------ step order */

const ORDER: OnboardingStep[] = ['exam', 'plan', 'checkout', 'syllabus', 'done']

export const STEP_PATH: Record<OnboardingStep, string> = {
  exam: '/onboarding/exam',
  plan: '/onboarding/plan',
  checkout: '/checkout',
  syllabus: '/onboarding/syllabus',
  done: '/home',
}

/**
 * Where a student on `current` should go instead of `page`, or null if they may stay.
 * Steps ahead of the current one are closed; after payment the exam and plan are fixed.
 */
export function redirectFor(page: 'exam' | 'plan' | 'syllabus', current: OnboardingStep): string | null {
  if (current === 'done') return '/home'
  const p = ORDER.indexOf(page)
  const c = ORDER.indexOf(current)
  if (p > c) return STEP_PATH[current]
  if (c >= ORDER.indexOf('syllabus') && p < c) return STEP_PATH.syllabus
  return null
}

/* ------------------------------------------------------------------ coupon kept for checkout */

const COUPON_KEY = 'gk.coupon'

export function readCoupon(): string | undefined {
  try {
    return sessionStorage.getItem(COUPON_KEY) ?? undefined
  } catch {
    return undefined
  }
}

export function saveCoupon(code: string | undefined) {
  if (code) sessionStorage.setItem(COUPON_KEY, code)
  else sessionStorage.removeItem(COUPON_KEY)
}

/* ------------------------------------------------------------------ starter plan */

/** The chapter each subject starts with: the one marked `starter`, else the first chapter. */
export function starterChapters(d: DB, studentId: string): Chapter[] {
  const chapters = chaptersOfStudent(d, studentId)
  return subjectsOfStudent(d, studentId)
    .map((s) => {
      const list = chapters.filter((c) => c.subject === s)
      return list.find((c) => c.starter) ?? list[0]
    })
    .filter((c): c is Chapter => !!c)
}

/** The study days in the week before the test day, in order (e.g. test on Sun → Mon … Sat). */
export function daysBefore(testDay: Weekday): Weekday[] {
  const i = WEEKDAYS.indexOf(testDay)
  return [...WEEKDAYS.slice(i + 1), ...WEEKDAYS.slice(0, i)]
}

const STEPS: { type: PlanTaskType; minutes: number; title: (c: Chapter) => string }[] = [
  { type: 'lesson', minutes: 30, title: (c) => `Read the textbook: ${c.name}` },
  { type: 'notes', minutes: 20, title: (c) => `Read notes: ${c.name}` },
  { type: 'video', minutes: 25, title: (c) => `Watch the lecture: ${c.name}` },
  { type: 'practice', minutes: 30, title: (c) => `Practise ${c.topics[0]?.name ?? c.name}` },
  { type: 'test', minutes: 40, title: (c) => `Chapter test: ${c.name}` },
]

/** Lesson → notes → video → practice → chapter test for each starter chapter, spread over the days before the test day. */
export function starterTasks(chapters: Chapter[], testDay: Weekday): PlanTask[] {
  const days = daysBefore(testDay)
  const seq = STEPS.flatMap((step) => chapters.map((c) => ({ step, c })))
  return seq.map(({ step, c }, i) => ({
    id: `t${i}`,
    day: days[Math.min(days.length - 1, Math.floor((i * days.length) / seq.length))],
    type: step.type,
    title: step.title(c),
    chapterId: c.id,
    topicId: step.type === 'practice' ? c.topics[0]?.id : undefined,
    minutes: step.minutes,
    done: false,
  }))
}

export function buildStarterPlan(d: DB, studentId: string, testDay: Weekday): Plan {
  const chapters = starterChapters(d, studentId)
  const focus: FocusTopic[] = chapters.map((c, i) => ({
    topicId: c.topics[0]?.id ?? c.id,
    chapterId: c.id,
    subject: c.subject,
    reason: 'Starter plan: every student begins with Chapter 1',
    expectedGain: expectedGain(c.weightage, null),
    mastery: null,
    priority: Number(priority(c.weightage, null).toFixed(2)) - i * 0.01,
  }))
  const now = new Date().toISOString()
  return {
    id: uid('plan'),
    studentId,
    subject: chapters[0]?.subject ?? 'physics',
    from: 0,
    to: 30,
    status: 'active',
    source: 'starter',
    createdAt: now,
    weekStart: startOfWeek(),
    focus,
    tasks: starterTasks(chapters, testDay),
  }
}

/** The first test day strictly after today. */
export function firstTestDate(day: Weekday) {
  const idx: Record<Weekday, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  const d = new Date()
  let diff = (idx[day] - d.getDay() + 7) % 7
  if (diff === 0) diff = 7
  d.setDate(d.getDate() + diff)
  d.setHours(9, 0, 0, 0)
  return d
}
