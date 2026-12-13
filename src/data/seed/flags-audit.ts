import { db, registerSeed } from '../db'
import { daysAgo } from '../time'
import { U } from './core'

/* ------------------------------------------------------------------ Problem reports (AD-09) */

export type FlagKind = 'question' | 'note' | 'textbook' | 'video'
export type FlagReason = 'wrong_answer' | 'wrong_solution' | 'unclear' | 'typo' | 'video_issue' | 'other'

export const FLAG_REASON: Record<FlagReason, string> = {
  wrong_answer: 'The answer is wrong',
  wrong_solution: 'The solution has a mistake',
  unclear: 'The question is unclear',
  typo: 'Typo or formatting problem',
  video_issue: 'Video does not play or has a problem',
  other: 'Something else',
}

export interface Flag {
  id: string
  kind: FlagKind
  /** Question id, or the chapter id for notes, textbook and video. */
  itemId: string
  chapterId: string
  topicId?: string
  /** Short preview of the item, shown in the admin queue. */
  preview: string
  reason: FlagReason
  comments: { studentId: string; text: string; at: string }[]
  reportedBy: string[]
  status: 'open' | 'fixed' | 'retired' | 'dismissed'
  createdAt: string
  updatedAt: string
  resolvedBy?: string
  resolution?: string
}

/* ------------------------------------------------------------------ Admin activity log (AD-19) */

export type AuditArea = 'plans' | 'content' | 'questions' | 'syllabus' | 'exams' | 'pricing' | 'payments' | 'students' | 'parents' | 'team' | 'settings' | 'flags' | 'ai' | 'auth'

export interface AuditEntry {
  id: string
  at: string
  actorId: string
  actorName: string
  area: AuditArea
  /** What happened, in plain words: "Approved plan", "Edited question". */
  action: string
  /** What it happened to: "Riya Patil · Physics 40 → 50". */
  target: string
  /** Link to the item in the admin console. */
  to?: string
  detail?: string
}

declare module '../db' {
  interface DB {
    flags: Flag[]
    auditLog: AuditEntry[]
  }
}

function seedFlags(): Flag[] {
  const d = db.peek()
  const qs = (d.questions ?? []).filter((q) => q.chapterId === 'phy-12-current-electricity')
  const q1 = qs[1]
  const q2 = qs[3]
  const out: Flag[] = []
  if (q1)
    out.push({
      id: 'flag_1',
      kind: 'question',
      itemId: q1.id,
      chapterId: q1.chapterId,
      topicId: q1.topicId,
      preview: q1.stem,
      reason: 'wrong_answer',
      comments: [
        { studentId: U.riya, text: 'I got 2.4 A using the loop rule, the answer says 2 A.', at: daysAgo(0, 7, 20) },
        { studentId: 'u_s1', text: 'Same here, I think the key is wrong.', at: daysAgo(1, 20, 5) },
      ],
      reportedBy: [U.riya, 'u_s1'],
      status: 'open',
      createdAt: daysAgo(1, 20, 5),
      updatedAt: daysAgo(0, 7, 20),
    })
  if (q2)
    out.push({
      id: 'flag_2',
      kind: 'question',
      itemId: q2.id,
      chapterId: q2.chapterId,
      topicId: q2.topicId,
      preview: q2.stem,
      reason: 'unclear',
      comments: [{ studentId: 'u_s5', text: 'The figure is described but not shown.', at: daysAgo(0, 9) }],
      reportedBy: ['u_s5'],
      status: 'open',
      createdAt: daysAgo(0, 9),
      updatedAt: daysAgo(0, 9),
    })
  const q3 = (d.questions ?? []).find((q) => q.id === 'g-che-ph-strong-3')
  if (q3)
    out.push({
      id: 'flag_6',
      kind: 'question',
      itemId: q3.id,
      chapterId: q3.chapterId,
      topicId: q3.topicId,
      preview: q3.stem,
      reason: 'wrong_solution',
      comments: [
        { studentId: 'u_s7', text: 'The solution jumps from pOH to pH without saying pH + pOH = 14.', at: daysAgo(2, 21, 10) },
        { studentId: 'u_s13', text: 'Please explain the last step.', at: daysAgo(1, 18, 40) },
      ],
      reportedBy: ['u_s7', 'u_s13'],
      status: 'open',
      createdAt: daysAgo(2, 21, 10),
      updatedAt: daysAgo(1, 18, 40),
    })
  out.push(
    {
      id: 'flag_7',
      kind: 'textbook',
      itemId: 'phy-12-current-electricity',
      chapterId: 'phy-12-current-electricity',
      preview: 'Textbook: Current Electricity, drift velocity example',
      reason: 'typo',
      comments: [{ studentId: 'u_s4', text: 'The example uses 10^28 for n but the working uses 10^29.', at: daysAgo(3, 17, 25) }],
      reportedBy: ['u_s4'],
      status: 'open',
      createdAt: daysAgo(3, 17, 25),
      updatedAt: daysAgo(3, 17, 25),
    },
    {
      id: 'flag_3',
      kind: 'note',
      itemId: 'che-11-chemical-bonding-and-molecular-structure',
      chapterId: 'che-11-chemical-bonding-and-molecular-structure',
      preview: 'Notes: Chemical Bonding and Molecular Structure, bond order formula',
      reason: 'typo',
      comments: [{ studentId: U.sneha, text: 'Bond order formula shows Nb + Na instead of Nb − Na.', at: daysAgo(0, 8, 30) }],
      reportedBy: [U.sneha],
      status: 'open',
      createdAt: daysAgo(0, 8, 30),
      updatedAt: daysAgo(0, 8, 30),
    },
    {
      id: 'flag_4',
      kind: 'video',
      itemId: 'phy-11-oscillations',
      chapterId: 'phy-11-oscillations',
      preview: 'Video: Oscillations, full lecture',
      reason: 'video_issue',
      comments: [{ studentId: 'u_s9', text: 'Audio drops after 6 minutes.', at: daysAgo(6, 19) }],
      reportedBy: ['u_s9'],
      status: 'fixed',
      createdAt: daysAgo(6, 19),
      updatedAt: daysAgo(4, 11),
      resolvedBy: U.shivam,
      resolution: 'Re-uploaded the lecture.',
    },
    {
      id: 'flag_5',
      kind: 'question',
      itemId: 'q-mat-12-integrals-2',
      chapterId: 'mat-12-integrals',
      preview: 'Evaluate the integral by substitution',
      reason: 'other',
      comments: [{ studentId: 'u_s3', text: 'Too hard for practice.', at: daysAgo(9, 18) }],
      reportedBy: ['u_s3'],
      status: 'dismissed',
      createdAt: daysAgo(9, 18),
      updatedAt: daysAgo(8, 10),
      resolvedBy: U.ankita,
      resolution: 'Question is correct; difficulty is marked hard.',
    },
  )
  return out
}

function seedAudit(): AuditEntry[] {
  const a = (n: number, h: number, actorId: string, actorName: string, area: AuditArea, action: string, target: string, to?: string, detail?: string): AuditEntry => ({
    id: `audit_${n}`,
    at: daysAgo(Math.floor(n / 3), h, (n * 7) % 60),
    actorId,
    actorName,
    area,
    action,
    target,
    to,
    detail,
  })
  return [
    a(0, 9, U.kajal, 'Kajal Ubhe', 'plans', 'Approved plan', 'Riya Patil · Physics 40 → 50', '/admin/students/u_riya'),
    a(1, 11, U.shivam, 'Shivam Bagal', 'content', 'Published notes', 'Current Electricity', '/admin/content'),
    a(2, 12, U.pranay, 'Pranay Mhaske', 'auth', 'Logged in', 'Admin console'),
    a(3, 16, U.ankita, 'Ankita Deshpande', 'questions', 'Edited question', 'Kirchhoff’s laws · numerical', '/admin/questions'),
    a(4, 10, U.rahul, 'Rahul Joshi', 'plans', 'Sent plan back to AI', 'Omkar Shinde · Chemistry 25 → 35', undefined, 'Focus topics too hard for this week.'),
    a(5, 14, U.shivam, 'Shivam Bagal', 'ai', 'Approved AI questions', '18 questions · Thermodynamics', '/admin/ai'),
    a(6, 9, U.pranay, 'Pranay Mhaske', 'pricing', 'Changed sample price', 'MHT-CET plan · ₹3,999 → ₹3,499', '/admin/pricing'),
    a(7, 15, U.ankita, 'Ankita Deshpande', 'syllabus', 'Reordered topics', 'Thermodynamics (Class 11 Chemistry)', '/admin/syllabus'),
    a(8, 17, U.kajal, 'Kajal Ubhe', 'plans', 'Edited and approved plan', 'Sneha Deshmukh · Biology 30 → 40'),
    a(9, 11, U.pranay, 'Pranay Mhaske', 'payments', 'Extended subscription', 'Rohan Gaikwad · +7 days', '/admin/payments', 'Payment stuck at bank, extended while it settles.'),
    a(10, 13, U.shivam, 'Shivam Bagal', 'flags', 'Fixed reported item', 'Video: Oscillations', '/admin/flags'),
    a(11, 10, U.onkar, 'Onkar Jambhalkar', 'team', 'Invited admin', 'Rahul Joshi · Mentor', '/admin/team'),
    a(12, 16, U.ankita, 'Ankita Deshpande', 'content', 'Uploaded video', 'Integrals: full lecture', '/admin/content'),
    a(13, 12, U.pranay, 'Pranay Mhaske', 'settings', 'Edited message template', 'Weekly report (SMS)', '/admin/settings'),
    a(14, 9, U.ankita, 'Ankita Deshpande', 'flags', 'Dismissed report', 'Evaluate the integral by substitution', '/admin/flags'),
    a(15, 18, U.kajal, 'Kajal Ubhe', 'students', 'Assigned mentor', 'Sneha Deshmukh → Kajal Ubhe', '/admin/students/u_sneha'),
    a(16, 11, U.pranay, 'Pranay Mhaske', 'exams', 'Edited exam pattern', 'NEET-UG · combined test duration 180 min', '/admin/exams'),
    a(17, 15, U.shivam, 'Shivam Bagal', 'questions', 'Retired question', 'Ohm’s law · easy MCQ', '/admin/questions'),
    a(18, 10, U.pranay, 'Pranay Mhaske', 'parents', 'Resent invite', 'Vijay Shinde (parent of Omkar Shinde)', '/admin/parents'),
    a(19, 14, U.kajal, 'Kajal Ubhe', 'plans', 'Approved plan', 'Riya Patil · Physics 30 → 40'),
  ]
}

registerSeed('flags', seedFlags, 20)
registerSeed('auditLog', seedAudit, 20)
