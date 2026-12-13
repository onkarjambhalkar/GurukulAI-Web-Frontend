/**
 * Core data types shared by every screen and by the mock backend.
 * When the Spring Boot API format is agreed, change these (and src/api/*) only.
 * Area-specific types live next to their API functions (src/api/admin.ts, …).
 */

export type Role = 'student' | 'parent' | 'admin'
export type AdminRole = 'super_admin' | 'content_manager' | 'mentor'
export type ExamId = 'JEE' | 'NEET' | 'CET'
export type StudyGroup = 'PCM' | 'PCB'
export type SubjectId = 'physics' | 'chemistry' | 'maths' | 'biology'
export type ClassLevel = 11 | 12
export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'
export type Board = 'NCERT' | 'Maharashtra Board'
export type Difficulty = 'easy' | 'medium' | 'hard'

export const WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAY_LONG: Record<Weekday, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' }

export const SUBJECT_NAME: Record<SubjectId, string> = { physics: 'Physics', chemistry: 'Chemistry', maths: 'Maths', biology: 'Biology' }

export const EXAM_META: Record<ExamId, { name: string; long: string; board: Board }> = {
  JEE: { name: 'JEE Main', long: 'Joint Entrance Examination (Main)', board: 'NCERT' },
  NEET: { name: 'NEET-UG', long: 'National Eligibility cum Entrance Test', board: 'NCERT' },
  CET: { name: 'MHT-CET', long: 'Maharashtra Common Entrance Test', board: 'Maharashtra Board' },
}

export function subjectsFor(exam: ExamId, group?: StudyGroup): SubjectId[] {
  if (exam === 'JEE') return ['physics', 'chemistry', 'maths']
  if (exam === 'NEET') return ['physics', 'chemistry', 'biology']
  return group === 'PCB' ? ['physics', 'chemistry', 'biology'] : ['physics', 'chemistry', 'maths']
}

/* ------------------------------------------------------------------ Users */

export interface User {
  id: string
  role: Role
  name: string
  email?: string
  mobile?: string
  adminRole?: AdminRole
  status: 'active' | 'inactive' | 'locked'
  createdAt: string
  lastActiveAt?: string
  /** Admin taken off the team (AD-20). They cannot sign in; their past actions stay in the log. */
  removedAt?: string
}

export interface Session {
  token: string
  user: User
}

export type OnboardingStep = 'exam' | 'plan' | 'checkout' | 'syllabus' | 'done'

export interface ParentInvite {
  name: string
  mobile: string
  email?: string
  status: 'pending' | 'accepted' | 'expired'
  token: string
  sentAt: string
}

export interface StudentProfile {
  userId: string
  classLevel: ClassLevel
  exam: ExamId
  group: StudyGroup
  testDay: Weekday
  onboarding: OnboardingStep
  parentId?: string
  parentInvite?: ParentInvite
  mentorId?: string
  city?: string
  notify: { email: boolean; sms: boolean }
}

export interface ParentProfile {
  userId: string
  childIds: string[]
  notify: { email: boolean; sms: boolean }
}

/** GET /api/me */
export interface Me {
  user: User
  student?: StudentProfile & { subscription: SubscriptionInfo }
  parent?: ParentProfile & { children: ChildSummary[] }
}

export interface ChildSummary {
  id: string
  name: string
  classLevel: ClassLevel
  exam: ExamId
  group: StudyGroup
}

/* ------------------------------------------------------------------ Subscription */

export interface PricingPlan {
  id: string
  exam: ExamId
  name: string
  /** Sample price in rupees until the team sets the real one in AD-16. */
  price: number
  validity: 'one_year' | 'exam_date'
  /** For `exam_date` plans: access ends on this day. */
  examDate?: string
  includes: string[]
  active: boolean
  archived?: boolean
  updatedAt?: string
}

export type SubscriptionStatus = 'active' | 'expiring' | 'expired' | 'none'

export interface SubscriptionInfo {
  status: SubscriptionStatus
  planId?: string
  planName?: string
  startedAt?: string
  expiresAt?: string
  daysLeft?: number
}

export interface Payment {
  id: string
  studentId: string
  payer: 'student' | 'parent'
  payerName: string
  planId: string
  amount: number
  coupon?: string
  discount?: number
  status: 'success' | 'failed' | 'pending' | 'refunded'
  razorpayId: string
  method: 'UPI' | 'Card' | 'Netbanking'
  methodDetail?: string
  invoiceNo?: string
  at: string
}

/* ------------------------------------------------------------------ Syllabus */

export interface Topic {
  id: string
  chapterId: string
  name: string
  /** Expected marks in a 100-mark subject paper. */
  weightage: number
  /** Topics to master first (topic ids). */
  prerequisites?: string[]
}

export interface Chapter {
  id: string
  subject: SubjectId
  classLevel: ClassLevel
  name: string
  order: number
  /** Expected marks in a 100-mark subject paper. */
  weightage: number
  board: Board
  exams: ExamId[]
  /** Weightage per exam when it differs from `weightage` (set in AD-02). */
  weightageByExam?: Partial<Record<ExamId, number>>
  topics: Topic[]
  starter?: boolean
  prerequisites?: string[]
}

/* ------------------------------------------------------------------ Content */

export interface NoteContent {
  chapterId: string
  keyIdeas: string[]
  formulas: { label: string; tex: string }[]
  example: { question: string; steps: string[]; answer: string }
  ai: boolean
  status: 'draft' | 'in_review' | 'published'
  updatedAt: string
  updatedBy: string
}

export type TextbookBlock =
  | { type: 'h'; text: string }
  | { type: 'p'; text: string }
  | { type: 'formula'; tex: string }
  | { type: 'example'; title: string; text: string }
  | { type: 'figure'; caption: string }

export interface TextbookSection {
  id: string
  chapterId: string
  title: string
  blocks: TextbookBlock[]
}

export interface VideoLecture {
  chapterId: string
  title: string
  durationSec: number
  src: string
  poster?: string
  timestamps: { t: number; label: string }[]
  status: 'processing' | 'ready' | 'failed'
}

export type QuestionSource = 'template' | 'llm' | 'manual'
export type Verification = 'sympy' | 'agreement' | 'unverified' | 'failed'

export interface Question {
  id: string
  chapterId: string
  topicId: string
  subject: SubjectId
  type: 'mcq' | 'numerical'
  difficulty: Difficulty
  /** May contain $inline$ and $$block$$ LaTeX. */
  stem: string
  /** Four options for MCQ. */
  options?: string[]
  /** MCQ: index of the correct option. Numerical: the value. */
  answer: number
  unit?: string
  tolerance?: number
  solution: string[]
  /** Why a wrong option is tempting, by option index. */
  distractors?: Record<number, string>
  hint?: string
  source: QuestionSource
  /** Set for questions made from a parameterised template (AD-08). */
  templateId?: string
  verification: Verification
  exams: ExamId[]
  status: 'active' | 'retired'
  usage: number
  updatedAt: string
  updatedBy: string
}

/** A question as a student sees it during a test or practice (no answer). */
export type PublicQuestion = Omit<Question, 'answer' | 'solution' | 'distractors' | 'source' | 'verification' | 'usage' | 'updatedBy' | 'status'>

/* ------------------------------------------------------------------ Learning state */

export interface MasteryRecord {
  studentId: string
  topicId: string
  value: number
  attempts: number
  updatedAt: string
}

export type ActivityType = 'textbook' | 'notes' | 'video' | 'practice' | 'test' | 'login'

export interface ActivityEvent {
  id: string
  studentId: string
  type: ActivityType
  at: string
  minutes: number
  chapterId?: string
  topicId?: string
  title: string
  /** video % watched, practice accuracy 0..1, test score, textbook % read */
  value?: number
  detail?: string
}

export interface ChapterProgress {
  studentId: string
  chapterId: string
  textbookRead: number
  notesRead: boolean
  videoWatched: number
  videoPosition: number
  practiceDone: number
  chapterTestScore?: number
  lastOpened?: { kind: 'textbook' | 'notes' | 'video'; at: string; sectionId?: string }
}

/* ------------------------------------------------------------------ Plans */

export type PlanStatus = 'under_review' | 'active' | 'reinforcing' | 'advanced' | 'completed' | 'sent_back' | 'superseded'

export type PlanTaskType = 'lesson' | 'notes' | 'video' | 'practice' | 'test'

export interface PlanTask {
  id: string
  day: Weekday
  type: PlanTaskType
  title: string
  chapterId?: string
  topicId?: string
  minutes: number
  done: boolean
}

export interface FocusTopic {
  topicId: string
  chapterId: string
  subject: SubjectId
  reason: string
  expectedGain: number
  mastery: number | null
  priority: number
}

export interface Plan {
  id: string
  studentId: string
  subject: SubjectId
  from: number
  to: number
  status: PlanStatus
  source: 'starter' | 'ai' | 'mentor'
  createdAt: string
  weekStart: string
  focus: FocusTopic[]
  tasks: PlanTask[]
  approvedBy?: string
  approvedByName?: string
  approvedAt?: string
  assignedTo?: string
  reviewNote?: string
  previousPlanId?: string
  /** For history: the weekly test score that closed this plan. */
  resultScore?: number
}

/* ------------------------------------------------------------------ Tests */

export type TestKind = 'weekly' | 'combined' | 'chapter'

export interface ExamPattern {
  exam: ExamId
  perSubject: { questions: number; mcq: number; numerical: number; durationMin: number }
  combined: { questionsPerSubject: number; durationMin: number }
  marking: { correct: number; wrong: number; numericalWrong: number }
}

export interface TestDef {
  id: string
  kind: TestKind
  studentId: string
  subject?: SubjectId
  chapterId?: string
  title: string
  durationMin: number
  questionIds: string[]
  marking: { correct: number; wrong: number }
  /** Date the weekly test opens (the student's test day). */
  scheduledFor?: string
  createdAt: string
}

export type TestStatus = 'upcoming' | 'available' | 'in_progress' | 'done' | 'missed'

export interface AnswerState {
  value: number | null
  marked: boolean
  visited: boolean
  timeSec: number
}

export interface TopicResult {
  topicId: string
  chapterId: string
  correct: number
  wrong: number
  skipped: number
  masteryBefore: number | null
  masteryAfter: number | null
}

export interface AttemptResult {
  score: number
  maxScore: number
  correct: number
  wrong: number
  skipped: number
  accuracy: number
  timeSec: number
  bySubject: { subject: SubjectId; score: number; max: number }[]
  byTopic: TopicResult[]
  previousScore?: number
  milestone?: { subject: SubjectId; from: number; to: number; met: boolean }
  planUpdate: 'pending_review' | 'updated' | 'unchanged'
  newPlanId?: string
}

export interface Attempt {
  id: string
  testId: string
  studentId: string
  status: 'in_progress' | 'submitted'
  startedAt: string
  submittedAt?: string
  answers: Record<string, AnswerState>
  result?: AttemptResult
}

/** One weekly test score: the main series for trends (ST-21, PA-03, AD-18). */
export interface WeeklyScore {
  studentId: string
  subject: SubjectId | 'combined'
  date: string
  score: number
  max: number
  testId?: string
  attemptId?: string
  missed?: boolean
}

/* ------------------------------------------------------------------ Practice */

export interface PracticeAnswer {
  questionId: string
  value: number | null
  correct: boolean
  timeSec: number
  hintUsed?: boolean
}

export interface PracticeSession {
  id: string
  studentId: string
  topicId: string
  chapterId: string
  difficulty: Difficulty | 'mixed'
  count: number
  questionIds: string[]
  answers: PracticeAnswer[]
  startedAt: string
  endedAt?: string
  masteryBefore: number | null
  masteryAfter: number | null
}

/* ------------------------------------------------------------------ Notifications */

export type NotificationType =
  | 'plan_ready'
  | 'plan_review'
  | 'test_due'
  | 'result_out'
  | 'subscription_expiring'
  | 'subscription_expired'
  | 'parent_alert'
  | 'flag'
  | 'payment'
  | 'system'

export interface AppNotification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  to?: string
  at: string
  read: boolean
}

/* ------------------------------------------------------------------ Helpers */

export interface Paged<T> {
  items: T[]
  total: number
}

export interface ApiErrorBody {
  message: string
  code?: string
  fields?: Record<string, string>
}
