import type { Chapter, PlanTask, SubjectId } from '@/data/types'
import type { DB } from '@/data/db'

/** URL builders for student screens. Use these instead of writing paths by hand. */
export const paths = {
  home: '/home',
  learn: '/learn',
  subject: (s: SubjectId) => `/learn/${s}`,
  chapter: (c: Pick<Chapter, 'id' | 'subject'>) => `/learn/${c.subject}/${c.id}`,
  textbook: (c: Pick<Chapter, 'id' | 'subject'>) => `/learn/${c.subject}/${c.id}/textbook`,
  notes: (c: Pick<Chapter, 'id' | 'subject'>) => `/learn/${c.subject}/${c.id}/notes`,
  video: (c: Pick<Chapter, 'id' | 'subject'>) => `/learn/${c.subject}/${c.id}/video`,
  practice: (topicId: string) => `/practice/${topicId}`,
  tests: '/tests',
  testStart: (id: string) => `/tests/${id}/start`,
  testAttempt: (id: string) => `/tests/${id}/attempt`,
  testResult: (id: string) => `/tests/${id}/result`,
  testReview: (id: string) => `/tests/${id}/review`,
  plan: '/plan',
  milestone: (planId: string) => `/milestone/${planId}`,
  progress: '/progress',
  billing: '/billing',
}

/** Where a plan task's Start button goes. */
export function taskPath(d: DB, task: PlanTask): string | undefined {
  const c = task.chapterId ? d.chapters.find((x) => x.id === task.chapterId) : undefined
  switch (task.type) {
    case 'lesson':
      return c && paths.textbook(c)
    case 'notes':
      return c && paths.notes(c)
    case 'video':
      return c && paths.video(c)
    case 'practice':
      return task.topicId ? paths.practice(task.topicId) : c && paths.chapter(c)
    case 'test':
      return c ? `${paths.chapter(c)}?start=test` : paths.tests
  }
}
