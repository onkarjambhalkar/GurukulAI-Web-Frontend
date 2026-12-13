import { db, type DB } from '../db'
import type { Payment, PricingPlan } from '../types'
import { studentOf, subscriptionOf } from './students'
import { notify } from './loop'
import { uid } from '../time'

export function planFor(d: DB, studentId: string): PricingPlan | undefined {
  const s = studentOf(d, studentId)
  return d.pricingPlans.find((p) => p.exam === s.exam && p.active && !p.archived)
}

/** Successful payments that used a coupon code. */
export function couponUses(d: DB, code: string) {
  return d.payments.filter((p) => p.coupon === code && p.status === 'success').length
}

/** Coupons are managed by admins in AD-16 (Subscription plans). */
export function checkCoupon(code: string, d: DB = db.get()): { ok: true; pct: number; label: string } | { ok: false; error: string } {
  const key = code.trim().toUpperCase()
  const c = (d.coupons ?? []).find((x) => x.code === key)
  if (!c) return { ok: false, error: 'This coupon code is not valid. Check the spelling or try another code.' }
  const ended = !c.active || (c.validUntil && new Date(c.validUntil) < new Date()) || (c.maxUses != null && couponUses(d, c.code) >= c.maxUses)
  if (ended) return { ok: false, error: 'This coupon has ended. Try another code or continue without one.' }
  return { ok: true, pct: c.pct, label: c.label }
}

/** Price, discount and the new expiry date for a purchase or renewal. */
export function quote(d: DB, studentId: string, coupon?: string) {
  const plan = planFor(d, studentId)
  const price = plan?.price ?? 0
  const c = coupon ? checkCoupon(coupon, d) : null
  const discount = c && c.ok ? Math.round((price * c.pct) / 100) : 0
  const sub = subscriptionOf(d, studentId)
  // A renewal adds a year to the current expiry if it has not passed yet.
  const from = sub.expiresAt && new Date(sub.expiresAt) > new Date() ? new Date(sub.expiresAt) : new Date()
  const expiresAt = new Date(from)
  if (plan?.validity === 'exam_date' && plan.examDate && new Date(plan.examDate) > from) expiresAt.setTime(new Date(plan.examDate).getTime())
  else expiresAt.setFullYear(expiresAt.getFullYear() + 1)
  expiresAt.setHours(23, 59, 0, 0)
  const gst = Math.round(((price - discount) * 18) / 118) // prices include 18% GST
  return { plan, price, discount, total: price - discount, gst, coupon: c && c.ok ? coupon!.trim().toUpperCase() : undefined, expiresAt: expiresAt.toISOString(), renewal: sub.status !== 'none' }
}

export type PayMethod = Payment['method']
export type PayOutcome = 'success' | 'failed' | 'pending'

/**
 * Record a mock Razorpay payment. On success the subscription is created or extended,
 * a first-time student moves on to the syllabus step, and student and parent are notified.
 */
export function pay(opts: { studentId: string; payer: 'student' | 'parent'; payerName: string; method: PayMethod; methodDetail?: string; coupon?: string; outcome: PayOutcome }): Payment {
  return db.update((d) => {
    const q = quote(d, opts.studentId, opts.coupon)
    const year = new Date().getFullYear()
    const payment: Payment = {
      id: uid('pay'),
      studentId: opts.studentId,
      payer: opts.payer,
      payerName: opts.payerName,
      planId: q.plan?.id ?? '',
      amount: q.total,
      coupon: q.coupon,
      discount: q.discount || undefined,
      status: opts.outcome,
      razorpayId: `pay_${Math.random().toString(36).slice(2, 16)}`,
      method: opts.method,
      methodDetail: opts.methodDetail,
      invoiceNo: opts.outcome === 'success' ? `INV-${year}-${String(4813 + d.payments.length).padStart(6, '0')}` : undefined,
      at: new Date().toISOString(),
    }
    d.payments.push(payment)
    if (opts.outcome !== 'success') return payment

    const sub = d.subscriptions.find((s) => s.studentId === opts.studentId)
    if (sub) {
      sub.planId = q.plan?.id ?? sub.planId
      sub.expiresAt = q.expiresAt
      if (!q.renewal) sub.startedAt = payment.at
    } else {
      d.subscriptions.push({ studentId: opts.studentId, planId: q.plan?.id ?? '', startedAt: payment.at, expiresAt: q.expiresAt })
    }
    const s = studentOf(d, opts.studentId)
    if (s.onboarding === 'checkout' || s.onboarding === 'plan' || s.onboarding === 'exam') s.onboarding = 'syllabus'
    const until = new Date(q.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    notify(d, opts.studentId, { type: 'payment', title: 'Payment received', body: `Your ${q.plan?.name ?? 'plan'} is active until ${until}.`, to: '/billing' })
    if (s.parentId) notify(d, s.parentId, { type: 'payment', title: 'Payment received', body: `${q.plan?.name ?? 'Plan'} is active until ${until}.`, to: '/parent/subscription' })
    return payment
  })
}
