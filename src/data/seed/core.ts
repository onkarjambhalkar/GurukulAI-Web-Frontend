import type {
  ActivityEvent,
  AppNotification,
  Attempt,
  AttemptResult,
  Chapter,
  ChapterProgress,
  ClassLevel,
  ExamId,
  ExamPattern,
  MasteryRecord,
  NoteContent,
  ParentProfile,
  Payment,
  Plan,
  PlanTask,
  PracticeSession,
  PricingPlan,
  Question,
  StudentProfile,
  StudyGroup,
  SubjectId,
  TestDef,
  TextbookSection,
  User,
  WeeklyScore,
  Weekday,
} from '@/data/types'
import { SUBJECT_NAME, subjectsFor, WEEKDAYS } from '@/data/types'
import { db, registerSeed } from '../db'
import { daysAgo, daysFromNow, lastWeekday, nextWeekday, startOfWeek, weekdayOf } from '../time'
import { NCERT_CHAPTERS, IDS } from './syllabus'
import { MSB_CHAPTERS } from './syllabus-msb'
import { seedNotes, seedQuestions, seedTextbook } from './content'
import { hash, rng } from './rng'
import { expectedGain, priority } from '@/lib/mastery'

export type DBUser = User & { password?: string }

export interface SubscriptionRow {
  studentId: string
  planId: string
  startedAt: string
  expiresAt: string
}

export interface OtpRow {
  key: string
  code: string
  expiresAt: string
  tries: number
  purpose: 'register' | 'login' | 'reset' | 'admin' | 'invite'
}

declare module '../db' {
  interface DB {
    users: DBUser[]
    students: StudentProfile[]
    parents: ParentProfile[]
    pricingPlans: PricingPlan[]
    subscriptions: SubscriptionRow[]
    payments: Payment[]
    chapters: Chapter[]
    questions: Question[]
    notes: NoteContent[]
    textbook: TextbookSection[]
    mastery: MasteryRecord[]
    progress: ChapterProgress[]
    activity: ActivityEvent[]
    plans: Plan[]
    examPatterns: ExamPattern[]
    tests: TestDef[]
    attempts: Attempt[]
    weeklyScores: WeeklyScore[]
    practice: PracticeSession[]
    notifications: AppNotification[]
    otps: OtpRow[]
  }
}

export const PASSWORD = 'Demo@123'
export const OTP = '123456'

/* ------------------------------------------------------------------ people */

export const U = {
  riya: 'u_riya',
  sneha: 'u_sneha',
  omkar: 'u_omkar',
  sunil: 'u_sunil',
  pranay: 'u_pranay',
  kajal: 'u_kajal',
  rahul: 'u_rahul',
  shivam: 'u_shivam',
  ankita: 'u_ankita',
  onkar: 'u_onkar',
}

const CITIES = ['Pune', 'Mumbai', 'Nashik', 'Nagpur', 'Kolhapur', 'Aurangabad', 'Solapur', 'Satara', 'Thane', 'Sangli', 'Latur', 'Amravati']

const OTHER_STUDENTS: [string, ExamId, ClassLevel, StudyGroup][] = [
  ['Aarav Joshi', 'JEE', 12, 'PCM'],
  ['Ananya Kulkarni', 'NEET', 12, 'PCB'],
  ['Vedant Deshpande', 'JEE', 11, 'PCM'],
  ['Sakshi Pawar', 'CET', 12, 'PCB'],
  ['Pranav Jadhav', 'JEE', 12, 'PCM'],
  ['Isha Bhosale', 'NEET', 11, 'PCB'],
  ['Rohan Gaikwad', 'CET', 12, 'PCM'],
  ['Tanvi Shinde', 'NEET', 12, 'PCB'],
  ['Siddharth More', 'JEE', 11, 'PCM'],
  ['Gauri Kale', 'CET', 11, 'PCB'],
  ['Yash Chavan', 'JEE', 12, 'PCM'],
  ['Mrunal Patwardhan', 'NEET', 12, 'PCB'],
  ['Kunal Wagh', 'CET', 12, 'PCM'],
  ['Neha Salunkhe', 'NEET', 11, 'PCB'],
  ['Atharva Thakur', 'JEE', 12, 'PCM'],
  ['Shruti Nair', 'NEET', 12, 'PCB'],
  ['Harsh Agarwal', 'JEE', 11, 'PCM'],
  ['Pooja Iyer', 'CET', 12, 'PCM'],
  ['Aditya Rane', 'JEE', 12, 'PCM'],
  ['Diya Mehta', 'NEET', 11, 'PCB'],
]

/** Parent invites a few students sent that the parent has not accepted yet (AD-15). Index into OTHER_STUDENTS. */
const OPEN_INVITES: Record<number, [string, number, 'pending' | 'expired']> = {
  5: ['Rekha Bhosale', 1, 'pending'],
  11: ['Sanjay Patwardhan', 15, 'expired'],
  14: ['Kavita Thakur', 5, 'pending'],
}

const slugName = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '.')

function seedUsers(): DBUser[] {
  const users: DBUser[] = [
    { id: U.riya, role: 'student', name: 'Riya Patil', email: 'student.jee@demo.gurukul', mobile: '9000000011', status: 'active', createdAt: daysAgo(256), lastActiveAt: daysAgo(0, 8, 40), password: PASSWORD },
    { id: U.sneha, role: 'student', name: 'Sneha Deshmukh', email: 'student.neet@demo.gurukul', mobile: '9000000012', status: 'active', createdAt: daysAgo(40), lastActiveAt: daysAgo(1, 19), password: PASSWORD },
    { id: U.omkar, role: 'student', name: 'Omkar Shinde', email: 'student.cet@demo.gurukul', mobile: '9000000013', status: 'active', createdAt: daysAgo(358), lastActiveAt: daysAgo(2, 18), password: PASSWORD },
    { id: U.sunil, role: 'parent', name: 'Sunil Patil', email: 'sunil.patil@demo.gurukul', mobile: '9000000001', status: 'active', createdAt: daysAgo(255), lastActiveAt: daysAgo(3, 21) },
    { id: U.pranay, role: 'admin', adminRole: 'super_admin', name: 'Pranay Mhaske', email: 'admin@demo.gurukul', mobile: '9000000101', status: 'active', createdAt: daysAgo(400), lastActiveAt: daysAgo(0, 9), password: PASSWORD },
    { id: U.kajal, role: 'admin', adminRole: 'mentor', name: 'Kajal Ubhe', email: 'mentor@demo.gurukul', mobile: '9000000102', status: 'active', createdAt: daysAgo(380), lastActiveAt: daysAgo(0, 8), password: PASSWORD },
    { id: U.rahul, role: 'admin', adminRole: 'mentor', name: 'Rahul Joshi', email: 'rahul.joshi@demo.gurukul', mobile: '9000000103', status: 'active', createdAt: daysAgo(200), lastActiveAt: daysAgo(1, 17), password: PASSWORD },
    { id: U.shivam, role: 'admin', adminRole: 'content_manager', name: 'Shivam Bagal', email: 'content@demo.gurukul', mobile: '9000000104', status: 'active', createdAt: daysAgo(390), lastActiveAt: daysAgo(0, 11), password: PASSWORD },
    { id: U.ankita, role: 'admin', adminRole: 'content_manager', name: 'Ankita Deshpande', email: 'ankita.deshpande@demo.gurukul', mobile: '9000000105', status: 'active', createdAt: daysAgo(150), lastActiveAt: daysAgo(2, 16), password: PASSWORD },
    { id: U.onkar, role: 'admin', adminRole: 'super_admin', name: 'Onkar Jambhalkar', email: 'onkar@demo.gurukul', mobile: '9000000106', status: 'active', createdAt: daysAgo(400), lastActiveAt: daysAgo(1, 22), password: PASSWORD },
  ]
  OTHER_STUDENTS.forEach(([name], i) => {
    const r = rng(hash(name))
    const created = r.int(20, 330)
    users.push({
      id: `u_s${i + 1}`,
      role: 'student',
      name,
      email: `${slugName(name)}@demo.gurukul`,
      mobile: `90000${String(20000 + i * 137).slice(0, 5)}`,
      status: i === 9 ? 'inactive' : 'active',
      createdAt: daysAgo(created),
      lastActiveAt: daysAgo(i === 9 ? 34 : r.int(0, 6), r.int(7, 22), r.int(0, 59)),
      password: PASSWORD,
    })
    // a parent for most students
    if (i % 3 !== 2) {
      const last = name.split(' ')[1]
      const pname = `${r.pick(['Rajesh', 'Sunita', 'Anil', 'Vaishali', 'Mahesh', 'Meena', 'Prakash', 'Smita'])} ${last}`
      users.push({ id: `u_p${i + 1}`, role: 'parent', name: pname, mobile: `91000${String(30000 + i * 211).slice(0, 5)}`, status: 'active', createdAt: daysAgo(created - 1), lastActiveAt: daysAgo(r.int(0, 12), 21) })
    }
  })
  return users
}

function seedStudents(): StudentProfile[] {
  const list: StudentProfile[] = [
    { userId: U.riya, classLevel: 12, exam: 'JEE', group: 'PCM', testDay: 'Sun', onboarding: 'done', parentId: U.sunil, mentorId: U.kajal, city: 'Pune', notify: { email: true, sms: true }, parentInvite: { name: 'Sunil Patil', mobile: '9000000001', email: 'sunil.patil@demo.gurukul', status: 'accepted', token: 'riya-parent', sentAt: daysAgo(256) } },
    { userId: U.sneha, classLevel: 11, exam: 'NEET', group: 'PCB', testDay: 'Sat', onboarding: 'done', mentorId: U.kajal, city: 'Nashik', notify: { email: true, sms: false }, parentInvite: { name: 'Vandana Deshmukh', mobile: '9000000002', status: 'pending', token: 'demo-invite', sentAt: daysAgo(2) } },
    { userId: U.omkar, classLevel: 12, exam: 'CET', group: 'PCM', testDay: 'Sun', onboarding: 'done', mentorId: U.rahul, city: 'Kolhapur', notify: { email: false, sms: true }, parentInvite: { name: 'Vijay Shinde', mobile: '9000000003', status: 'expired', token: 'expired-invite', sentAt: daysAgo(20) } },
  ]
  OTHER_STUDENTS.forEach(([name, exam, cls, group], i) => {
    const r = rng(hash(name) + 1)
    const hasParent = i % 3 !== 2
    list.push({
      userId: `u_s${i + 1}`,
      classLevel: cls,
      exam,
      group,
      testDay: r.pick(['Sat', 'Sun', 'Sun', 'Sun', 'Fri'] as Weekday[]),
      onboarding: 'done',
      parentId: hasParent ? `u_p${i + 1}` : undefined,
      mentorId: i % 2 ? U.kajal : U.rahul,
      city: r.pick(CITIES),
      notify: { email: true, sms: r.chance(0.6) },
      parentInvite: hasParent
        ? { name: 'Parent', mobile: `91000${String(30000 + i * 211).slice(0, 5)}`, status: 'accepted', token: `inv-${i + 1}`, sentAt: daysAgo(100) }
        : OPEN_INVITES[i]
          ? { name: OPEN_INVITES[i][0], mobile: `98220${String(41000 + i * 377).slice(0, 5)}`, status: OPEN_INVITES[i][2], token: `inv-${i + 1}`, sentAt: daysAgo(OPEN_INVITES[i][1], 18) }
          : undefined,
    })
  })
  return list
}

function seedParents(): ParentProfile[] {
  const out: ParentProfile[] = [{ userId: U.sunil, childIds: [U.riya], notify: { email: true, sms: true } }]
  OTHER_STUDENTS.forEach((_, i) => {
    if (i % 3 !== 2) out.push({ userId: `u_p${i + 1}`, childIds: [`u_s${i + 1}`], notify: { email: false, sms: true } })
  })
  return out
}

const INCLUDES = [
  'Textbook, notes and video lectures for every chapter',
  'Unlimited practice questions with step-by-step solutions',
  'Weekly subject tests and a combined test in the real exam pattern',
  'A personal study plan, checked by a mentor every week',
  'Progress reports for your parent',
]

function seedPricing(): PricingPlan[] {
  return [
    { id: 'plan_jee', exam: 'JEE', name: 'JEE Main · Full year', price: 4999, validity: 'one_year', includes: INCLUDES, active: true, updatedAt: daysAgo(64, 12) },
    { id: 'plan_neet', exam: 'NEET', name: 'NEET-UG · Full year', price: 4999, validity: 'one_year', includes: INCLUDES, active: true, updatedAt: daysAgo(64, 12) },
    { id: 'plan_cet', exam: 'CET', name: 'MHT-CET · Until exam', price: 3499, validity: 'exam_date', examDate: daysFromNow(128, 23, 59), includes: INCLUDES, active: true, updatedAt: daysAgo(30, 16) },
    { id: 'plan_jee_2025', exam: 'JEE', name: 'JEE Main · Launch offer', price: 3999, validity: 'one_year', includes: INCLUDES.slice(0, 4), active: false, archived: true, updatedAt: daysAgo(120, 11) },
  ]
}

const planIdFor = (exam: ExamId) => (exam === 'JEE' ? 'plan_jee' : exam === 'NEET' ? 'plan_neet' : 'plan_cet')

/** Students who renewed for another year recently (AD-17 shows these as recent payments). */
const RENEWALS: Record<string, { daysAgo: number; byParent: boolean; coupon?: string; method: Payment['method'] }> = {
  u_s20: { daysAgo: 12, byParent: true, coupon: 'PARENT15', method: 'UPI' },
  u_s5: { daysAgo: 4, byParent: false, method: 'Card' },
}

function seedSubscriptions(): SubscriptionRow[] {
  const students = db.peek().students ?? []
  return students.map((s, i) => {
    let start = 256
    let end = 109
    if (s.userId === U.sneha) [start, end] = [40, 325]
    else if (s.userId === U.omkar) [start, end] = [358, 5]
    else if (s.userId !== U.riya) {
      const r = rng(hash(s.userId))
      start = r.int(20, 330)
      end = 365 - start
      if (i % 7 === 4) end = r.int(1, 6) // expiring soon
      if (i % 9 === 5) end = -r.int(3, 30) // expired
    }
    if (RENEWALS[s.userId]) end += 365
    return { studentId: s.userId, planId: planIdFor(s.exam), startedAt: daysAgo(start, 11), expiresAt: daysFromNow(end, 23, 59) }
  })
}

function seedPayments(): Payment[] {
  const d = db.peek()
  const plans = d.pricingPlans ?? []
  const users = d.users ?? []
  const out: Payment[] = []
  let inv = 4800
  for (const sub of d.subscriptions ?? []) {
    const st = (d.students ?? []).find((s) => s.userId === sub.studentId)!
    const u = users.find((x) => x.id === sub.studentId)!
    const plan = plans.find((p) => p.id === sub.planId)!
    const r = rng(hash(sub.studentId) + 7)
    const byParent = !!st.parentId && r.chance(0.45)
    const isRiya = sub.studentId === U.riya
    const coupon = isRiya || r.chance(0.3) ? 'GURUKUL10' : undefined
    const discount = coupon ? Math.round(plan.price * 0.1) : 0
    if (!isRiya && r.chance(0.25)) {
      out.push({ id: `pay_f_${sub.studentId}`, studentId: sub.studentId, payer: 'student', payerName: u.name, planId: plan.id, amount: plan.price - discount, coupon, discount, status: 'failed', razorpayId: `pay_${hash(sub.studentId + 'f').toString(36).slice(0, 12)}`, method: 'Card', at: new Date(new Date(sub.startedAt).getTime() - 3600_000).toISOString() })
    }
    inv += 12
    out.push({
      id: `pay_${sub.studentId}`,
      studentId: sub.studentId,
      payer: isRiya ? 'student' : byParent ? 'parent' : 'student',
      payerName: byParent && !isRiya ? (users.find((x) => x.id === st.parentId)?.name ?? u.name) : u.name,
      planId: plan.id,
      amount: plan.price - discount,
      coupon,
      discount,
      status: 'success',
      razorpayId: isRiya ? 'pay_NX4k2Q8vT1aZ9m' : `pay_${hash(sub.studentId).toString(36).slice(0, 14)}`,
      method: isRiya ? 'UPI' : r.pick(['UPI', 'UPI', 'Card', 'Netbanking'] as const),
      methodDetail: isRiya ? 'riya.patil@okaxis' : undefined,
      invoiceNo: isRiya ? 'INV-2026-004812' : `INV-2026-00${inv}`,
      at: sub.startedAt,
    })
  }
  for (const [id, rn] of Object.entries(RENEWALS)) {
    const st = (d.students ?? []).find((s) => s.userId === id)
    const plan = plans.find((p) => p.id === (st ? planIdFor(st.exam) : ''))
    if (!st || !plan) continue
    const discount = rn.coupon === 'PARENT15' ? Math.round(plan.price * 0.15) : 0
    inv += 12
    out.push({
      id: `pay_renew_${id}`,
      studentId: id,
      payer: rn.byParent && st.parentId ? 'parent' : 'student',
      payerName: (rn.byParent && st.parentId ? users.find((x) => x.id === st.parentId)?.name : users.find((x) => x.id === id)?.name) ?? '',
      planId: plan.id,
      amount: plan.price - discount,
      coupon: rn.coupon,
      discount: discount || undefined,
      status: 'success',
      razorpayId: `pay_${hash(id + 'renew').toString(36).slice(0, 14)}`,
      method: rn.method,
      invoiceNo: `INV-2026-00${inv}`,
      at: daysAgo(rn.daysAgo, 19, 25),
    })
  }
  out.push({ id: 'pay_f_recent_s12', studentId: 'u_s12', payer: 'student', payerName: 'Mrunal Patwardhan', planId: 'plan_neet', amount: 4999, status: 'failed', razorpayId: 'pay_fl3kq8z2mv', method: 'Card', methodDetail: 'Card declined by bank', at: daysAgo(3, 20, 40) })
  out.push({ id: 'pay_pending_1', studentId: 'u_s3', payer: 'parent', payerName: 'Anil Deshpande', planId: 'plan_jee', amount: 4999, status: 'pending', razorpayId: 'pay_pend8f1kq2', method: 'Netbanking', at: daysAgo(0, 9, 12) })
  out.push({ id: 'pay_refund_1', studentId: 'u_s8', payer: 'student', payerName: 'Tanvi Shinde', planId: 'plan_neet', amount: 4999, status: 'refunded', razorpayId: 'pay_rfnd2x9kd0', method: 'UPI', at: daysAgo(48, 14) })
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

function seedChapters(): Chapter[] {
  // CET uses Maharashtra Board chapters; until they are filled in, relabel the NCERT list.
  const cet: Chapter[] = MSB_CHAPTERS.length
    ? MSB_CHAPTERS
    : NCERT_CHAPTERS.map((c) => ({
        ...c,
        id: `msb-${c.id}`,
        board: 'Maharashtra Board' as const,
        exams: ['CET'] as ExamId[],
        topics: c.topics.map((t) => ({ ...t, id: `msb-${t.id}`, chapterId: `msb-${c.id}` })),
      }))
  return [...NCERT_CHAPTERS, ...cet]
}

export function chaptersFor(chapters: Chapter[], exam: ExamId, group: StudyGroup) {
  const subs = subjectsFor(exam, group)
  return chapters.filter((c) => c.exams.includes(exam) && subs.includes(c.subject)).sort((a, b) => a.subject.localeCompare(b.subject) || a.classLevel - b.classLevel || a.order - b.order)
}

/* ------------------------------------------------------------------ mastery */

const RIYA_MAP: Record<string, string> = {
  'physics-11': 'GGMGDDGGNNNNNN',
  'physics-12': 'GDWNNNNNNNNNNN',
  'chemistry-11': 'GMGDGDNNN',
  'chemistry-12': 'DGNNNNNNNN',
  'maths-11': 'MGGDGGDNNNNNNN',
  'maths-12': 'GGDGDGDNNNNNN',
}
const BAND_CENTER: Record<string, number> = { G: 0.67, M: 0.83, D: 0.5, W: 0.34 }
const RIYA_TOPIC: Record<string, number | null> = {
  [IDS.kirchhoff]: 0.32,
  [IDS.wheatstone]: 0.35,
  [IDS.ohm]: 0.58,
  [IDS.emf]: 0.44,
  [IDS.potentiometer]: null,
  [IDS.chemEq]: 0.48,
  [IDS.definite]: 0.51,
}

/** Which chapters a student has covered (has any mastery), by student. */
export function coveredChapterIds(studentId: string) {
  const ids = new Set<string>()
  const topicToChapter = new Map<string, string>()
  for (const c of db.get().chapters) for (const t of c.topics) topicToChapter.set(t.id, c.id)
  for (const m of db.get().mastery) if (m.studentId === studentId) ids.add(topicToChapter.get(m.topicId) ?? '')
  ids.delete('')
  return ids
}

function seedMastery(): MasteryRecord[] {
  const d = db.peek()
  const chapters = d.chapters ?? []
  const out: MasteryRecord[] = []
  const push = (studentId: string, topicId: string, value: number, r: ReturnType<typeof rng>) =>
    out.push({ studentId, topicId, value: Number(Math.max(0.05, Math.min(0.97, value)).toFixed(2)), attempts: r.int(4, 40), updatedAt: daysAgo(r.int(0, 20), r.int(8, 21)) })

  // Riya: the Figma sample
  const rr = rng(42)
  for (const c of chaptersFor(chapters, 'JEE', 'PCM')) {
    const band = RIYA_MAP[`${c.subject}-${c.classLevel}`]?.[c.order - 1] ?? 'N'
    if (band === 'N') continue
    for (const t of c.topics) {
      if (t.id in RIYA_TOPIC) {
        const v = RIYA_TOPIC[t.id]
        if (v != null) push(U.riya, t.id, v, rr)
        continue
      }
      push(U.riya, t.id, rr.around(BAND_CENTER[band], 0.05), rr)
    }
  }

  // Everyone else: cover the first part of the syllabus at their own level
  for (const s of d.students ?? []) {
    if (s.userId === U.riya) continue
    const r = rng(hash(s.userId) + 3)
    const skill = s.userId === U.sneha ? 0.55 : s.userId === U.omkar ? 0.62 : r.around(0.57, 0.17)
    const coverage = s.userId === U.sneha ? 0.25 : r.around(s.classLevel === 12 ? 0.55 : 0.3, 0.12)
    const list = chaptersFor(chapters, s.exam, s.group)
    const bySubject = new Map<string, Chapter[]>()
    for (const c of list) bySubject.set(c.subject, [...(bySubject.get(c.subject) ?? []), c])
    for (const chs of bySubject.values()) {
      const n = Math.max(1, Math.round(chs.length * coverage))
      for (const c of chs.slice(0, n)) for (const t of c.topics) push(s.userId, t.id, r.around(skill, 0.2), r)
    }
  }
  return out
}

function seedProgress(): ChapterProgress[] {
  const d = db.peek()
  const chapterOf = new Map<string, string>()
  for (const c of d.chapters ?? []) for (const t of c.topics) chapterOf.set(t.id, c.id)
  const seen = new Set<string>()
  const out: ChapterProgress[] = []
  for (const m of d.mastery ?? []) {
    const cid = chapterOf.get(m.topicId)
    if (!cid) continue
    const key = `${m.studentId}|${cid}`
    if (seen.has(key)) continue
    seen.add(key)
    const r = rng(hash(key))
    out.push({
      studentId: m.studentId,
      chapterId: cid,
      textbookRead: r.pick([100, 100, 80, 60]),
      notesRead: r.chance(0.85),
      videoWatched: r.pick([100, 100, 70, 40, 0]),
      videoPosition: 0,
      practiceDone: r.int(8, 60),
      chapterTestScore: r.chance(0.7) ? r.int(40, 92) : undefined,
      lastOpened: { kind: r.pick(['notes', 'textbook', 'video'] as const), at: daysAgo(r.int(3, 60), r.int(8, 21)) },
    })
  }
  // Riya is mid-way through Current Electricity
  const ce = out.find((p) => p.studentId === U.riya && p.chapterId === IDS.currentElectricity)
  if (ce) Object.assign(ce, { textbookRead: 60, notesRead: true, videoWatched: 45, videoPosition: 268, practiceDone: 18, chapterTestScore: undefined, lastOpened: { kind: 'video', at: daysAgo(0, 7, 55) } })
  return out
}

/* ------------------------------------------------------------------ activity */

function seedActivity(): ActivityEvent[] {
  const d = db.peek()
  const chapters = d.chapters ?? []
  const out: ActivityEvent[] = []
  const name = (id: string) => chapters.find((c) => c.id === id)?.name ?? 'Chapter'
  const topic = (id: string) => chapters.flatMap((c) => c.topics).find((t) => t.id === id)?.name ?? 'Topic'
  // Riya: minutes for the last 21 days (this week matches the Figma time chart). Weekly tests
  // are on Sundays (Riya's test day): 7 and 14 days ago Riya took Physics, Chemistry and Maths.
  const minutes = [90, 40, 70, 125, 50, 105, 80, 180, 95, 30, 85, 110, 45, 75, 180, 65, 100, 55, 90, 40, 120]
  const TEST_DAYS: Record<number, [SubjectId, number][]> = {
    7: [['physics', 41], ['chemistry', 38], ['maths', 34]],
    14: [['physics', 32], ['chemistry', 33], ['maths', 29]],
  }
  const r = rng(7)
  for (let back = 0; back < minutes.length; back++) {
    const total = minutes[back]
    const now = new Date()
    if (back === 0 && now.getHours() < 9) continue
    const tests = TEST_DAYS[back]
    if (tests) {
      tests.forEach(([subject, score], i) => {
        const nm = SUBJECT_NAME[subject]
        out.push({ id: `act_r_${back}_t${i}`, studentId: U.riya, type: 'test', at: daysAgo(back, 10 + i, 55 + i * 2), minutes: 60, title: `Weekly test: ${nm}`, value: score, detail: `${score} / 100` })
      })
      continue
    }
    const parts: [ActivityEvent['type'], number][] = [['notes', Math.round(total * 0.3)], ['video', Math.round(total * 0.35)], ['practice', total - Math.round(total * 0.3) - Math.round(total * 0.35)]]
    // Today she studied in the morning; other days in the evening.
    const startHour = back === 0 ? 7 : 17
    parts.forEach(([type, mins], i) => {
      const ch = back < 7 ? IDS.currentElectricity : r.pick(['phy-11-oscillations', 'che-11-equilibrium', 'mat-12-integrals', 'phy-12-electrostatic-potential-and-capacitance'])
      const tp = back < 7 ? r.pick([IDS.kirchhoff, IDS.wheatstone, IDS.emf]) : undefined
      const base = { id: `act_r_${back}_${i}`, studentId: U.riya, at: daysAgo(back, startHour + i, 10 + i * 9), minutes: mins, chapterId: ch }
      if (type === 'notes') out.push({ ...base, type, title: `Read notes: ${name(ch)}`, value: 100 })
      else if (type === 'video') out.push({ ...base, type, title: `Watched video: ${name(ch)}`, value: r.pick([45, 70, 100]) })
      else out.push({ ...base, type, topicId: tp, title: `Practised ${tp ? topic(tp) : name(ch)}`, value: r.pick([0.6, 0.67, 0.75, 0.8]), detail: `${r.int(8, 20)} questions` })
    })
  }
  // Everyone else: a lighter study history for the last four weeks, ending on their last active day.
  const users = d.users ?? []
  for (const st of (d.students ?? []).filter((x) => x.userId !== U.riya)) {
    const u = users.find((x) => x.id === st.userId)
    if (!u) continue
    const rs = rng(hash(st.userId) + 3)
    const lastBack = u.lastActiveAt ? Math.max(0, Math.round((Date.now() - new Date(u.lastActiveAt).getTime()) / 86400000)) : 0
    const subs = subjectsFor(st.exam, st.group)
    const pool = chapters.filter((c) => subs.includes(c.subject) && c.exams.includes(st.exam) && (st.exam === 'CET' ? c.id.startsWith('msb-') : !c.id.startsWith('msb-')))
    if (!pool.length) continue
    const keen = rs.pick([0.45, 0.6, 0.75, 0.85])
    for (let back = lastBack; back < 28; back++) {
      if (back !== lastBack && !rs.chance(keen)) continue
      const n = rs.int(1, 3)
      for (let k = 0; k < n; k++) {
        const ch = rs.pick(pool)
        const type = rs.pick(['notes', 'video', 'practice', 'practice'] as const)
        const mins = type === 'practice' ? rs.int(15, 45) : type === 'video' ? rs.int(12, 40) : rs.int(10, 30)
        const base = { id: `act_${st.userId}_${back}_${k}`, studentId: st.userId, at: daysAgo(back, 16 + k * 2, rs.int(0, 50)), minutes: mins, chapterId: ch.id }
        if (type === 'notes') out.push({ ...base, type, title: `Read notes: ${ch.name}`, value: 100 })
        else if (type === 'video') out.push({ ...base, type, title: `Watched video: ${ch.name}`, value: rs.pick([40, 65, 90, 100]) })
        else {
          const tp = rs.pick(ch.topics)
          out.push({ ...base, type, topicId: tp?.id, title: `Practised ${tp?.name ?? ch.name}`, value: rs.pick([0.4, 0.55, 0.6, 0.7, 0.8, 0.9]), detail: `${rs.int(6, 20)} questions` })
        }
      }
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

/* ------------------------------------------------------------------ plans */

const DAYS_BEFORE = (testDay: Weekday) => {
  const i = WEEKDAYS.indexOf(testDay)
  return [...WEEKDAYS.slice(i + 1), ...WEEKDAYS.slice(0, i)]
}

export function buildTasks(focus: { topicId: string; chapterId: string; name: string; chapterName: string }[], testDay: Weekday, doneUntil?: Weekday): PlanTask[] {
  const days = DAYS_BEFORE(testDay)
  const tasks: PlanTask[] = []
  let k = 0
  focus.slice(0, 3).forEach((f, i) => {
    const d1 = days[Math.min(i * 2, days.length - 1)]
    const d2 = days[Math.min(i * 2 + 1, days.length - 1)]
    tasks.push({ id: `t${k++}`, day: d1, type: 'notes', title: `Read notes: ${f.name}`, chapterId: f.chapterId, topicId: f.topicId, minutes: 20, done: false })
    tasks.push({ id: `t${k++}`, day: d1, type: 'video', title: `Watch: ${f.chapterName} (part ${i + 1})`, chapterId: f.chapterId, topicId: f.topicId, minutes: 25, done: false })
    tasks.push({ id: `t${k++}`, day: d2, type: 'practice', title: `Practise ${f.name}`, chapterId: f.chapterId, topicId: f.topicId, minutes: 30, done: false })
  })
  const last = days[days.length - 1]
  tasks.push({ id: `t${k++}`, day: last, type: 'test', title: `Chapter test: ${focus[0]?.chapterName ?? 'revision'}`, chapterId: focus[0]?.chapterId, minutes: 40, done: false })
  if (doneUntil) {
    const stop = days.indexOf(doneUntil)
    for (const t of tasks) if (days.indexOf(t.day) < stop) t.done = true
  }
  return tasks
}

export function focusFor(studentId: string, subject: SubjectId, n = 3) {
  const d = db.peek().chapters ? db.peek() : db.get()
  const chapters = (d.chapters ?? []).filter((c) => c.subject === subject)
  const mastery = new Map((d.mastery ?? []).filter((m) => m.studentId === studentId).map((m) => [m.topicId, m.value]))
  const candidates = chapters.flatMap((c) =>
    c.topics
      .filter((t) => mastery.has(t.id) && (mastery.get(t.id) ?? 1) < 0.6)
      .map((t) => ({ t, c, m: mastery.get(t.id) ?? null })),
  )
  return candidates
    .map(({ t, c, m }) => ({
      topicId: t.id,
      chapterId: c.id,
      subject,
      name: t.name,
      chapterName: c.name,
      mastery: m,
      priority: Number(priority(c.weightage, m).toFixed(2)),
      expectedGain: Number((expectedGain(c.weightage, m) * 1.4 + 1.2).toFixed(1)),
      reason: m != null && m < 0.4 ? `Weak (${Math.round(m * 100)}%) and worth ${c.weightage} marks in the paper` : `Developing (${Math.round((m ?? 0) * 100)}%); close to Good with one more practice set`,
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, n)
}

function seedPlans(): Plan[] {
  const d = db.peek()
  const plans: Plan[] = []
  const today = weekdayOf()
  // Riya's history: 12 → 20 → 30 → 40, now 40 → 50
  const hist: [number, number, number, number][] = [
    [12, 20, 21, 5],
    [20, 30, 32, 3],
    [30, 40, 41, 1],
  ]
  hist.forEach(([from, to, score, wk], i) => {
    plans.push({
      id: `plan_riya_${i + 1}`,
      studentId: U.riya,
      subject: 'physics',
      from,
      to,
      status: 'completed',
      source: i === 0 ? 'starter' : 'ai',
      createdAt: lastWeekday('Mon', wk + 1),
      weekStart: lastWeekday('Mon', wk + 1),
      focus: [],
      tasks: [],
      approvedBy: U.kajal,
      approvedByName: 'Kajal Ubhe',
      approvedAt: lastWeekday('Mon', wk + 1, false, 11),
      resultScore: score,
    })
  })
  const rf = focusFor(U.riya, 'physics')
  // On test day (Sunday) the whole week is done: everything but Saturday's work is ticked off.
  const doneUntil = today === 'Sun' ? 'Sat' : today
  plans.push({
    id: 'plan_riya_4',
    studentId: U.riya,
    subject: 'physics',
    from: 40,
    to: 50,
    status: 'active',
    source: 'ai',
    createdAt: lastWeekday('Sun', 0, false, 14),
    weekStart: startOfWeek(),
    focus: rf.map(({ topicId, chapterId, subject, reason, expectedGain, mastery, priority }) => ({ topicId, chapterId, subject, reason, expectedGain, mastery, priority })),
    tasks: buildTasks(rf, 'Sun', doneUntil),
    approvedBy: U.kajal,
    approvedByName: 'Kajal Ubhe',
    approvedAt: lastWeekday('Mon', 0, true, 11),
    previousPlanId: 'plan_riya_3',
  })

  // Other students: active plans, and a review queue for AD-10
  const students = (d.students ?? []).filter((s) => s.userId !== U.riya)
  students.forEach((s, i) => {
    const subs = subjectsFor(s.exam, s.group)
    const r = rng(hash(s.userId) + 11)
    const subject = r.pick(subs)
    const base = r.pick([20, 30, 40, 50, 60])
    const f = focusFor(s.userId, subject)
    if (!f.length) return
    const focus = f.map(({ topicId, chapterId, subject, reason, expectedGain, mastery, priority }) => ({ topicId, chapterId, subject, reason, expectedGain, mastery, priority }))
    plans.push({
      id: `plan_${s.userId}_a`,
      studentId: s.userId,
      subject,
      from: base - 10,
      to: base,
      status: r.pick(['active', 'active', 'reinforcing'] as const),
      source: 'ai',
      createdAt: lastWeekday(s.testDay, 0, false, 15),
      weekStart: startOfWeek(),
      focus,
      tasks: buildTasks(f, s.testDay, today),
      approvedBy: s.mentorId,
      approvedByName: s.mentorId === U.kajal ? 'Kajal Ubhe' : 'Rahul Joshi',
      approvedAt: lastWeekday(s.testDay, 0, false, 18),
    })
    if (i % 3 === 0 || i === 1) {
      const hrs = r.int(2, 70)
      plans.push({
        id: `plan_${s.userId}_b`,
        studentId: s.userId,
        subject,
        from: base,
        to: base + 10,
        status: 'under_review',
        source: 'ai',
        createdAt: new Date(Date.now() - hrs * 3600_000).toISOString(),
        weekStart: startOfWeek(),
        focus: focus.map((x) => ({ ...x, expectedGain: Number((x.expectedGain + 0.8).toFixed(1)) })),
        tasks: buildTasks(f, s.testDay),
        assignedTo: i % 2 ? s.mentorId : undefined,
        previousPlanId: `plan_${s.userId}_a`,
      })
    }
  })
  return plans
}

/* ------------------------------------------------------------------ tests */

export function seedExamPatterns(): ExamPattern[] {
  return [
    { exam: 'JEE', perSubject: { questions: 25, mcq: 20, numerical: 5, durationMin: 60 }, combined: { questionsPerSubject: 25, durationMin: 180 }, marking: { correct: 4, wrong: -1, numericalWrong: -1 } },
    { exam: 'NEET', perSubject: { questions: 45, mcq: 45, numerical: 0, durationMin: 50 }, combined: { questionsPerSubject: 45, durationMin: 200 }, marking: { correct: 4, wrong: -1, numericalWrong: 0 } },
    { exam: 'CET', perSubject: { questions: 50, mcq: 50, numerical: 0, durationMin: 45 }, combined: { questionsPerSubject: 50, durationMin: 180 }, marking: { correct: 2, wrong: 0, numericalWrong: 0 } },
  ]
}

const RIYA_SCORES: Record<'physics' | 'chemistry' | 'maths', number[]> = {
  physics: [15, 21, 27, 32, 32, 41],
  chemistry: [22, 25, 24, 30, 33, 38],
  maths: [18, 20, 26, 25, 29, 34],
}

/** Split a target score into correct / wrong / skipped for `n` questions at +4/−1. */
export function splitScore(target: number, n: number, max = n * 4) {
  const t = Math.round((target / 100) * max)
  for (let c = 0; c <= n; c++) {
    const w = 4 * c - t
    if (w >= 0 && c + w <= n && w <= Math.max(2, Math.round((n - c) * 0.6))) return { correct: c, wrong: w, skipped: n - c - w }
  }
  const c = Math.max(0, Math.min(n, Math.round(t / 4)))
  return { correct: c, wrong: 0, skipped: n - c }
}

function seedTestsAndAttempts() {
  const d = db.peek()
  const questions = d.questions ?? []
  const chapters = d.chapters ?? []
  const covered = new Set<string>()
  const chapterOf = new Map<string, string>()
  for (const c of chapters) for (const t of c.topics) chapterOf.set(t.id, c.id)
  for (const m of d.mastery ?? []) if (m.studentId === U.riya) covered.add(chapterOf.get(m.topicId) ?? '')
  const tests: TestDef[] = []
  const attempts: Attempt[] = []
  const scores: WeeklyScore[] = []

  for (const subject of ['physics', 'chemistry', 'maths'] as const) {
    const pool = questions.filter((q) => q.subject === subject && covered.has(q.chapterId))
    RIYA_SCORES[subject].forEach((score, idx) => {
      const weeksBack = 5 - idx
      const date = lastWeekday('Sun', weeksBack, false, 10)
      const id = `wt_riya_${subject}_${weeksBack}`
      const n = Math.min(25, pool.length)
      const qs = pool.slice(0, n)
      const split = splitScore(score, 25)
      tests.push({ id, kind: 'weekly', studentId: U.riya, subject, title: `Weekly test: ${subject[0].toUpperCase() + subject.slice(1)}`, durationMin: 60, questionIds: qs.map((q) => q.id), marking: { correct: 4, wrong: -1 }, scheduledFor: date, createdAt: date })
      // answers for the questions we have, following the split as far as possible
      const answers: Attempt['answers'] = {}
      qs.forEach((q, i) => {
        const kind = i < Math.round((split.correct / 25) * n) ? 'c' : i < Math.round(((split.correct + split.wrong) / 25) * n) ? 'w' : 's'
        const wrongVal = q.type === 'mcq' ? (q.answer + 1) % 4 : q.answer * 1.5
        answers[q.id] = { value: kind === 'c' ? q.answer : kind === 'w' ? wrongVal : null, marked: false, visited: true, timeSec: 60 + ((i * 37) % 150) }
      })
      const byTopic = new Map<string, { correct: number; wrong: number; skipped: number; chapterId: string }>()
      qs.forEach((q) => {
        const a = answers[q.id]
        const e = byTopic.get(q.topicId) ?? { correct: 0, wrong: 0, skipped: 0, chapterId: q.chapterId }
        if (a.value == null) e.skipped++
        else if (a.value === q.answer) e.correct++
        else e.wrong++
        byTopic.set(q.topicId, e)
      })
      const mOf = (tid: string) => (d.mastery ?? []).find((m) => m.studentId === U.riya && m.topicId === tid)?.value ?? null
      const prev = idx > 0 ? RIYA_SCORES[subject][idx - 1] : undefined
      const result: AttemptResult = {
        score,
        maxScore: 100,
        ...split,
        accuracy: split.correct + split.wrong ? split.correct / (split.correct + split.wrong) : 0,
        timeSec: 52 * 60 + idx * 40,
        bySubject: [{ subject, score, max: 100 }],
        byTopic: [...byTopic.entries()].map(([topicId, e]) => {
          const after = mOf(topicId)
          const before = after == null ? null : Number(Math.max(0.05, after - (e.correct - e.wrong) * 0.03 - 0.02).toFixed(2))
          return { topicId, chapterId: e.chapterId, correct: e.correct, wrong: e.wrong, skipped: e.skipped, masteryBefore: before, masteryAfter: after }
        }),
        previousScore: prev,
        milestone: subject === 'physics' ? { subject, from: [12, 12, 20, 20, 30, 30][idx], to: [20, 20, 30, 30, 40, 40][idx], met: [false, true, false, true, false, true][idx] } : undefined,
        planUpdate: subject === 'physics' ? 'updated' : 'unchanged',
      }
      const attemptId = `att_${id}`
      attempts.push({ id: attemptId, testId: id, studentId: U.riya, status: 'submitted', startedAt: date, submittedAt: new Date(new Date(date).getTime() + result.timeSec * 1000).toISOString(), answers, result })
      scores.push({ studentId: U.riya, subject, date, score, max: 100, testId: id, attemptId })
    })
  }
  // upcoming weekly tests on Riya's next test day
  const next = nextWeekday('Sun', 9)
  for (const subject of ['physics', 'chemistry', 'maths'] as const) {
    tests.push({ id: `wt_riya_${subject}_next`, kind: 'weekly', studentId: U.riya, subject, title: `Weekly test: ${subject[0].toUpperCase() + subject.slice(1)}`, durationMin: 60, questionIds: [], marking: { correct: 4, wrong: -1 }, scheduledFor: next, createdAt: daysAgo(1) })
  }
  tests.push({ id: 'wt_riya_combined_next', kind: 'combined', studentId: U.riya, title: 'Weekly combined test', durationMin: 180, questionIds: [], marking: { correct: 4, wrong: -1 }, scheduledFor: next, createdAt: daysAgo(1) })

  // Everyone else: score history only
  for (const s of d.students ?? []) {
    if (s.userId === U.riya || s.userId === U.sneha) continue
    const r = rng(hash(s.userId) + 21)
    const planA = (d.plans ?? []).find((p) => p.id === `plan_${s.userId}_a`)
    const planB = (d.plans ?? []).find((p) => p.id === `plan_${s.userId}_b`)
    for (const subject of subjectsFor(s.exam, s.group)) {
      let v = r.int(14, 45)
      const walk: { score: number; missed: boolean }[] = []
      for (let w = 5; w >= 0; w--) {
        const missed = r.chance(0.06)
        v = Math.max(5, Math.min(92, v + r.int(-4, 9)))
        walk.push({ score: v, missed })
      }
      // The plan subject follows the plans: the score before plan A set its start, and a plan
      // under review means the latest test met plan A's target.
      if (planA && planA.subject === subject) {
        const last = planB ? planA.to + r.int(1, 7) : planA.from + r.int(1, 6)
        const before = planB ? planA.from + r.int(1, 6) : planA.from - r.int(2, 8)
        walk[5] = { score: last, missed: false }
        walk[4] = { score: Math.max(5, before), missed: false }
        for (let k = 3; k >= 0; k--) walk[k] = { score: Math.max(5, walk[k + 1].score - r.int(-2, 6)), missed: walk[k].missed }
      }
      walk.forEach((x, k) => {
        scores.push({ studentId: s.userId, subject, date: lastWeekday(s.testDay, 5 - k, false, 10), score: x.missed ? 0 : x.score, max: 100, missed: x.missed })
      })
    }
  }
  return { tests, attempts, scores }
}

let cachedTests: ReturnType<typeof seedTestsAndAttempts> | null = null
const testsSeed = (fresh = false) => (fresh || !cachedTests ? (cachedTests = seedTestsAndAttempts()) : cachedTests)

/* ------------------------------------------------------------------ notifications */

function seedNotifications(): AppNotification[] {
  const n = (userId: string, type: AppNotification['type'], title: string, body: string, to: string, at: string, read: boolean): AppNotification => ({ id: `n_${userId}_${title.length}_${at.slice(5, 13)}`, userId, type, title, body, to, at, read })
  return [
    n(U.riya, 'test_due', 'Weekly tests open on Sunday', 'Physics, Chemistry and Maths, plus the combined test. Your plan this week prepares you for them.', '/tests', daysAgo(0, 7, 30), false),
    n(U.riya, 'plan_ready', 'Your new plan is ready: Physics 40 → 50', 'Kajal Ubhe approved it. Start with Kirchhoff\'s laws.', '/plan', lastWeekday('Mon', 0, true, 11), false),
    n(U.riya, 'result_out', 'Physics result: 41 / 100', 'Up 9 marks from last week. You reached the 40-mark milestone.', '/tests', lastWeekday('Sun', 0, false, 11), true),
    n(U.riya, 'result_out', 'Chemistry result: 38 / 100', 'Up 5 marks from last week.', '/tests', lastWeekday('Sun', 0, false, 12), true),
    n(U.riya, 'system', 'New notes for Current Electricity', 'Short notes with formulas and a solved example are now available.', `/learn/physics/${IDS.currentElectricity}/notes`, daysAgo(9, 16), true),
    n(U.sunil, 'parent_alert', 'Weekly report for Riya is ready', 'Study time, test scores and plan progress for last week. Physics went up by 9 marks.', '/parent/reports/latest', daysAgo(6, 8), false),
    n(U.sunil, 'result_out', 'Riya\'s Physics result: 41 / 100', 'Up 9 marks. Riya reached the 40-mark milestone.', '/parent/results/att_wt_riya_physics_0', lastWeekday('Sun', 0, false, 11), true),
    n(U.omkar, 'subscription_expiring', 'Your plan ends in 5 days', 'Renew now to keep your study plan and weekly tests.', '/billing', daysAgo(0, 9), false),
    n(U.pranay, 'plan_review', '7 plans are waiting for review', 'The oldest has waited almost 3 days.', '/admin/plans', daysAgo(0, 8), false),
    n(U.pranay, 'flag', '3 new problem reports', 'Students reported 2 questions and 1 note.', '/admin/flags', daysAgo(0, 7), false),
    n(U.pranay, 'system', 'A payment is pending', 'Anil Deshpande paid by netbanking; Razorpay has not confirmed it yet.', '/admin/payments', daysAgo(0, 9, 15), true),
    n(U.kajal, 'plan_review', '4 plans assigned to you', 'Approve or send back before the students\' next study day.', '/admin/plans', daysAgo(0, 8), false),
  ]
}

/* ------------------------------------------------------------------ register */

registerSeed('users', seedUsers, 1)
registerSeed('students', seedStudents, 2)
registerSeed('parents', seedParents, 3)
registerSeed('pricingPlans', seedPricing, 3)
registerSeed('subscriptions', seedSubscriptions, 4)
registerSeed('payments', seedPayments, 5)
registerSeed('chapters', seedChapters, 1)
registerSeed('questions', seedQuestions, 2)
registerSeed('notes', seedNotes, 2)
registerSeed('textbook', seedTextbook, 2)
registerSeed('mastery', seedMastery, 6)
registerSeed('progress', seedProgress, 7)
registerSeed('activity', seedActivity, 7)
registerSeed('plans', seedPlans, 8)
registerSeed('examPatterns', seedExamPatterns, 2)
registerSeed('tests', () => testsSeed(true).tests, 9)
registerSeed('attempts', () => testsSeed().attempts, 9.1)
registerSeed('weeklyScores', () => testsSeed().scores, 9.2)
registerSeed('practice', () => [], 9)
registerSeed('notifications', seedNotifications, 9)
registerSeed('otps', () => [], 1)
