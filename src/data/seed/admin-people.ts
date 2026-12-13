import type { AdminRole, ExamId } from '@/data/types'
import { registerSeed } from '../db'
import { daysAgo, daysFromNow, startOfWeek } from '../time'

/**
 * Demo collections for the people, business and system screens:
 * weekly test rules (AD-12), team invites (AD-20), message templates and app settings (AD-21).
 */

export interface TestRule {
  exam: ExamId
  /** Hour of the test day the weekly tests open and close (24 h). */
  openHour: number
  closeHour: number
  /** A combined test (all subjects, real exam pattern) every N weeks. */
  combinedEveryWeeks: number
  /** Hours before opening that the student and parent get a reminder. */
  reminderHours: number
  /** Monday of a week that had a combined test; combined weeks repeat every `combinedEveryWeeks` from here. */
  combinedFrom: string
  /** Fewest topics a paper covers. If the week covered fewer, earlier covered topics fill the paper. */
  minTopics: number
  /** Parent gets a message when a test is missed. */
  tellParentOnMiss: boolean
}

export interface TeamInvite {
  id: string
  name: string
  email: string
  role: AdminRole
  sentAt: string
  sentBy: string
  status: 'pending' | 'expired'
}

export type TemplateId = 'otp' | 'weekly_report' | 'expiry' | 'plan_approved' | 'parent_invite' | 'test_missed'

export interface MessageTemplate {
  id: TemplateId
  name: string
  /** When the message goes out. */
  when: string
  channel: 'sms' | 'email' | 'both'
  subject?: string
  body: string
  variables: string[]
  updatedAt: string
  updatedBy: string
}

export interface AppSettings {
  maintenance: { on: boolean; message: string; until?: string }
  supportEmail: string
  supportPhone: string
  /** Students with no study for this many days show under "Needs attention". */
  inactiveAfterDays: number
}

export interface Coupon {
  code: string
  pct: number
  /** Shown to the buyer at checkout. */
  label: string
  active: boolean
  validUntil?: string
  maxUses?: number
  createdAt: string
  createdBy: string
}

declare module '../db' {
  interface DB {
    coupons: Coupon[]
    testRules: TestRule[]
    teamInvites: TeamInvite[]
    messageTemplates: MessageTemplate[]
    settings: AppSettings
  }
}

function seedRules(): TestRule[] {
  const thisWeek = startOfWeek()
  return [
    { exam: 'JEE', openHour: 7, closeHour: 23, combinedEveryWeeks: 4, combinedFrom: thisWeek, reminderHours: 12, minTopics: 4, tellParentOnMiss: true },
    { exam: 'NEET', openHour: 7, closeHour: 23, combinedEveryWeeks: 4, combinedFrom: thisWeek, reminderHours: 12, minTopics: 4, tellParentOnMiss: true },
    { exam: 'CET', openHour: 8, closeHour: 22, combinedEveryWeeks: 3, combinedFrom: thisWeek, reminderHours: 24, minTopics: 3, tellParentOnMiss: true },
  ]
}

function seedInvites(): TeamInvite[] {
  return [
    { id: 'inv_1', name: 'Neha Kulkarni', email: 'neha.kulkarni@gurukulai.in', role: 'mentor', sentAt: daysAgo(2, 11), sentBy: 'u_pranay', status: 'pending' },
    { id: 'inv_2', name: 'Aditya Joshi', email: 'aditya.joshi@gurukulai.in', role: 'content_manager', sentAt: daysAgo(9, 15), sentBy: 'u_onkar', status: 'expired' },
  ]
}

export function seedTemplates(): MessageTemplate[] {
  const at = daysAgo(21, 12)
  return [
    {
      id: 'otp',
      name: 'Login code',
      when: 'When someone signs in or signs up with their mobile number',
      channel: 'sms',
      body: '{{code}} is your GurukulAI login code. It works for 10 minutes. Do not share it with anyone.',
      variables: ['code'],
      updatedAt: at,
      updatedBy: 'Pranay Mhaske',
    },
    {
      id: 'weekly_report',
      name: 'Weekly report to parents',
      when: 'Every Sunday at 7 pm, to each linked parent',
      channel: 'both',
      subject: "{{student}}'s week on GurukulAI",
      body: "Hello {{parent}},\n\nThis week {{student}} studied for {{hours}} hours and scored {{score}} in the weekly test.\n\nNext week's plan: {{plan}}.\n\nSee the full report: {{link}}",
      variables: ['parent', 'student', 'hours', 'score', 'plan', 'link'],
      updatedAt: daysAgo(6, 10),
      updatedBy: 'Onkar Jambhalkar',
    },
    {
      id: 'expiry',
      name: 'Subscription ending',
      when: '7 days and 1 day before the subscription ends',
      channel: 'both',
      subject: 'Your GurukulAI subscription ends on {{date}}',
      body: "Hello {{name}},\n\nYour {{plan}} subscription ends on {{date}}. Renew now so the study plan and weekly tests don't stop.\n\nRenew: {{link}}",
      variables: ['name', 'plan', 'date', 'link'],
      updatedAt: at,
      updatedBy: 'Pranay Mhaske',
    },
    {
      id: 'plan_approved',
      name: 'New plan ready',
      when: 'When a mentor approves a new study plan',
      channel: 'sms',
      body: '{{student}}, your new {{subject}} plan is ready. Target for next week: {{target}} marks. Open the app to start.',
      variables: ['student', 'subject', 'target'],
      updatedAt: at,
      updatedBy: 'Pranay Mhaske',
    },
    {
      id: 'parent_invite',
      name: 'Parent invite',
      when: 'When a student adds a parent',
      channel: 'both',
      subject: '{{student}} invited you to GurukulAI',
      body: 'Hello {{parent}}, {{student}} added you as their parent on GurukulAI. Follow their study and test results here: {{link}}',
      variables: ['parent', 'student', 'link'],
      updatedAt: at,
      updatedBy: 'Pranay Mhaske',
    },
    {
      id: 'test_missed',
      name: 'Weekly test missed',
      when: 'The morning after a missed weekly test, to the student and parent',
      channel: 'sms',
      body: '{{student}} missed the {{subject}} weekly test on {{date}}. The study plan stays the same this week. The next test is on {{next}}.',
      variables: ['student', 'subject', 'date', 'next'],
      updatedAt: at,
      updatedBy: 'Pranay Mhaske',
    },
  ]
}

function seedCoupons(): Coupon[] {
  return [
    { code: 'GURUKUL10', pct: 10, label: '10% off', active: true, createdAt: daysAgo(200, 11), createdBy: 'Pranay Mhaske' },
    { code: 'PARENT15', pct: 15, label: '15% off for parents', active: true, validUntil: daysFromNow(18, 23, 59), createdAt: daysAgo(60, 15), createdBy: 'Onkar Jambhalkar' },
    { code: 'DIWALI20', pct: 20, label: 'Diwali offer · 20% off', active: true, validUntil: daysAgo(38, 23, 59), maxUses: 200, createdAt: daysAgo(70, 10), createdBy: 'Pranay Mhaske' },
    { code: 'TOPPER25', pct: 25, label: '25% off for school toppers', active: false, maxUses: 50, createdAt: daysAgo(12, 17), createdBy: 'Onkar Jambhalkar' },
  ]
}

function seedSettings(): AppSettings {
  return {
    maintenance: { on: false, message: 'GurukulAI is being updated. We will be back in about 30 minutes. Your progress is saved.' },
    supportEmail: 'support@gurukulai.in',
    supportPhone: '+91 20 4855 2210',
    inactiveAfterDays: 3,
  }
}

registerSeed('coupons', seedCoupons, 24)
registerSeed('testRules', seedRules, 24)
registerSeed('teamInvites', seedInvites, 24)
registerSeed('messageTemplates', seedTemplates, 24)
registerSeed('settings', seedSettings, 24)
