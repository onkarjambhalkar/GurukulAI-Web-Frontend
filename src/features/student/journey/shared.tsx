import { Link } from 'react-router'
import { ArrowRight, Check, CircleDot, Hourglass, RotateCcw } from 'lucide-react'
import type { DB } from '@/data/db'
import { SUBJECT_NAME, type Payment, type Plan, type SubjectId, type Weekday } from '@/data/types'
import { isSameDay, nextWeekday, weekdayOf } from '@/data/time'
import { userName } from '@/data/services/students'
import { Badge, type Tone } from '@/components/ui/badge'
import { PlanStatusBadge } from '@/components/common/status'
import { formatDayMonth, formatWeekdayDate } from '@/lib/format'
import { MILESTONES } from '@/lib/mastery'
import { cn } from '@/lib/utils'
import { paths } from '../paths'

/* ------------------------------------------------------------------ dates */

const DAY_MS = 86400000

function startOfDay(d: string | Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

/** Whole days from today to `iso` (0 = today, negative = past). */
export function daysUntil(iso: string | Date) {
  return Math.round((startOfDay(iso).getTime() - startOfDay(new Date()).getTime()) / DAY_MS)
}

export function relativeDay(iso: string | Date) {
  const n = daysUntil(iso)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  return n > 0 ? `In ${n} days` : `${-n} days ago`
}

export interface PlanDay {
  day: Weekday
  date: Date
  isToday: boolean
  isPast: boolean
}

/**
 * The study week of a plan: the six days before the next weekly test (today counts as a test day).
 * Returns them oldest first, plus the test day itself.
 */
export function planWeek(testDay: Weekday): { days: PlanDay[]; testDate: Date } {
  const testDate = startOfDay(nextWeekday(testDay))
  const today = startOfDay(new Date())
  const days: PlanDay[] = []
  for (let i = 6; i >= 1; i--) {
    const date = new Date(testDate)
    date.setDate(testDate.getDate() - i)
    days.push({ day: weekdayOf(date), date, isToday: isSameDay(date, today), isPast: date < today })
  }
  return { days, testDate }
}

/** The milestone step a plan is working towards on the 30 → 50 → 70 track. */
export function milestoneSteps(plan: Pick<Plan, 'from' | 'to'>) {
  const steps: number[] = [...MILESTONES]
  if (plan.to > steps[steps.length - 1]) steps.push(100)
  const current = steps.find((s) => s >= plan.to) ?? steps[steps.length - 1]
  return { steps, current }
}

/* ------------------------------------------------------------------ milestone history */

export interface MilestoneItem {
  plan: Plan
  start: string
  end?: string
  kind: 'review' | 'current' | 'met' | 'not_met' | 'replaced'
}

/** All milestones of a student (optionally one subject), newest first, with their date ranges. */
export function milestoneItems(d: DB, studentId: string, subject?: SubjectId): MilestoneItem[] {
  const plans = d.plans
    .filter((p) => p.studentId === studentId && p.status !== 'sent_back' && (!subject || p.subject === subject))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const items: MilestoneItem[] = plans.map((p) => {
    const start = p.approvedAt ?? p.createdAt
    const next = plans.find((x) => x.subject === p.subject && x.createdAt > p.createdAt && x.status !== 'under_review')
    let kind: MilestoneItem['kind']
    if (p.status === 'under_review') kind = 'review'
    else if (p.status === 'active' || p.status === 'reinforcing' || p.status === 'advanced') kind = 'current'
    else if (p.resultScore != null) kind = p.resultScore >= p.to ? 'met' : 'not_met'
    else kind = 'replaced'
    return { plan: p, start, end: kind === 'current' || kind === 'review' ? undefined : (next?.approvedAt ?? next?.createdAt), kind }
  })
  return items.reverse()
}

const KIND_META: Record<MilestoneItem['kind'], { icon: typeof Check; dot: string }> = {
  review: { icon: Hourglass, dot: 'bg-review-subtle text-review ring-review/25' },
  current: { icon: CircleDot, dot: 'bg-primary-600 text-white ring-primary-600/20' },
  met: { icon: Check, dot: 'bg-success text-white ring-success/20' },
  not_met: { icon: RotateCcw, dot: 'bg-warning-subtle text-warning-text ring-warning/25' },
  replaced: { icon: RotateCcw, dot: 'bg-gray-100 text-ink-3 ring-gray-300/50' },
}

function outcomeLine(it: MilestoneItem, lastScore?: number | null) {
  const p = it.plan
  switch (it.kind) {
    case 'review':
      return 'Waiting for your mentor to approve it'
    case 'current':
      return p.resultScore != null
        ? `Scored ${p.resultScore} this week · ${p.resultScore >= p.to ? 'target met' : `${p.to - p.resultScore} short of ${p.to}`}`
        : lastScore != null
          ? `In progress · last score ${lastScore}`
          : 'In progress'
    case 'met':
      return `Scored ${p.resultScore} · target met`
    case 'not_met':
      return `Scored ${p.resultScore} · ${p.to - (p.resultScore ?? 0)} short of ${p.to}`
    case 'replaced':
      return 'Replaced by a newer plan'
  }
}

/** Vertical timeline of past and current milestones (ST-19 plan history, ST-21 milestone history). */
export function MilestoneTimeline({
  d,
  items,
  lastScore,
  showSubject,
  limit,
  className,
}: {
  d: DB
  items: MilestoneItem[]
  lastScore?: number | null
  showSubject?: boolean
  limit?: number
  className?: string
}) {
  const list = limit ? items.slice(0, limit) : items
  return (
    <ol className={cn('relative', className)}>
      {list.map((it, i) => {
        const p = it.plan
        const meta = KIND_META[it.kind]
        const Icon = meta.icon
        const last = i === list.length - 1
        const approver = p.approvedByName ?? (p.approvedBy ? userName(d, p.approvedBy) : undefined)
        return (
          <li key={p.id} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!last && <span className="absolute bottom-0 left-[15px] top-9 w-0.5 rounded-full bg-line" aria-hidden />}
            <span className={cn('relative z-[1] mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ring-4', meta.dot)} aria-hidden>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="font-semibold text-ink">
                  {showSubject !== false && `${SUBJECT_NAME[p.subject]} `}
                  <span className="tabular">
                    {p.from} → {p.to}
                  </span>
                </p>
                {it.kind === 'current' && p.status === 'active' ? (
                  <Badge tone="primary">Now</Badge>
                ) : it.kind === 'not_met' ? (
                  <Badge tone="warning" icon={<RotateCcw aria-hidden />}>
                    Not reached
                  </Badge>
                ) : (
                  <PlanStatusBadge status={p.status} />
                )}
              </div>
              <p className={cn('mt-0.5 text-sm', it.kind === 'met' ? 'font-medium text-success-text' : it.kind === 'not_met' ? 'text-warning-text' : 'text-ink-2')}>{outcomeLine(it, lastScore)}</p>
              <p className="mt-0.5 text-caption text-ink-3">
                <span className="tabular">
                  {it.end ? `${formatDayMonth(it.start)} – ${formatDayMonth(it.end)}` : `Since ${formatWeekdayDate(it.start)}`}
                </span>
                {approver && it.kind !== 'review' && <> · Approved by {approver}</>}
                {p.source === 'starter' && <> · Starter plan</>}
              </p>
              {(it.kind === 'met' || it.kind === 'not_met') && (
                <Link to={paths.milestone(p.id)} className="mt-1.5 inline-flex items-center gap-1 text-caption font-semibold text-primary-700 hover:underline">
                  See outcome <ArrowRight className="size-3.5" aria-hidden />
                  <span className="sr-only">
                    {' '}
                    of {SUBJECT_NAME[p.subject]} {p.from} to {p.to}
                  </span>
                </Link>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------------------------------------------ payments */

export const PAYMENT_STATUS: Record<Payment['status'], { label: string; tone: Tone }> = {
  success: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  pending: { label: 'Pending', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'info' },
}

export function PaymentStatusBadge({ status }: { status: Payment['status'] }) {
  const s = PAYMENT_STATUS[status]
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  )
}

export function methodLabel(p: Pick<Payment, 'method' | 'methodDetail'>) {
  return p.methodDetail ? `${p.method} · ${p.methodDetail}` : p.method
}

export const invoicePath = (paymentId: string) => `/billing/invoice/${paymentId}`

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * GST split for an invoice. Prices include 18% GST; intra-state (Maharashtra), so CGST 9% + SGST 9%.
 * Works in paise so the lines always add up to the amount paid.
 */
export function gstBreakup(amount: number, discount = 0) {
  const listPrice = amount + discount
  const taxable = round2(amount / 1.18)
  const gst = round2(amount - taxable)
  const cgst = round2(gst / 2)
  const sgst = round2(gst - cgst)
  return { listPrice, discount, taxable, gst, cgst, sgst, total: amount }
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function below100(n: number) {
  if (n < 20) return ONES[n]
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
}
function below1000(n: number) {
  const h = Math.floor(n / 100)
  const r = n % 100
  return [h ? `${ONES[h]} hundred` : '', r ? below100(r) : ''].filter(Boolean).join(' ')
}

/** Indian-system amount in words: 4499 -> "Rupees four thousand four hundred ninety-nine only". */
export function rupeesInWords(amount: number) {
  let n = Math.floor(amount)
  if (n === 0) return 'Rupees zero only'
  const crore = Math.floor(n / 10000000)
  n %= 10000000
  const lakh = Math.floor(n / 100000)
  n %= 100000
  const thousand = Math.floor(n / 1000)
  n %= 1000
  const parts = [crore && `${below1000(crore)} crore`, lakh && `${below100(lakh)} lakh`, thousand && `${below100(thousand)} thousand`, n && below1000(n)].filter(Boolean)
  const text = parts.join(' ')
  return `Rupees ${text} only`
}
