import type { DB } from '@/data/db'
import { db } from '@/data/db'
import type { ExamId, PricingPlan } from '@/data/types'
import type { Coupon } from '@/data/seed/admin-people'
import { audit } from '@/data/services/reports'
import { notify } from '@/data/services/loop'
import { couponUses } from '@/data/services/billing'
import { formatINR } from '@/lib/format'
import { uid } from '@/lib/utils'

/** AD-16 and AD-17 reads and writes: plans, coupons and money. */

export interface PlanStats {
  subscribers: number
  endingSoon: number
  revenue: number
  sales: number
}

export function planStats(d: DB, planId: string): PlanStats {
  const now = Date.now()
  const subs = d.subscriptions.filter((s) => s.planId === planId && new Date(s.expiresAt).getTime() > now)
  const paid = d.payments.filter((p) => p.planId === planId && p.status === 'success')
  return {
    subscribers: subs.length,
    endingSoon: subs.filter((s) => new Date(s.expiresAt).getTime() - now < 30 * 86400000).length,
    revenue: paid.reduce((t, p) => t + p.amount, 0),
    sales: paid.length,
  }
}

export type CouponState = 'active' | 'scheduled_off' | 'ended' | 'used_up'

export function couponState(d: DB, c: Coupon): { state: CouponState; uses: number } {
  const uses = couponUses(d, c.code)
  if (c.validUntil && new Date(c.validUntil) < new Date()) return { state: 'ended', uses }
  if (c.maxUses != null && uses >= c.maxUses) return { state: 'used_up', uses }
  return { state: c.active ? 'active' : 'scheduled_off', uses }
}

export const validityText = (p: Pick<PricingPlan, 'validity' | 'examDate'>) =>
  p.validity === 'one_year' ? '1 year from payment' : p.examDate ? `Until the exam · ${new Date(p.examDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Until the exam date'

/** Create a plan. Turning it on turns off the other active plan for the same exam (one plan per exam). */
export function createPlan(plan: PricingPlan, adminId: string) {
  return db.update((d) => {
    const next = { ...plan, id: uid('plan'), updatedAt: new Date().toISOString() }
    if (next.active) for (const p of d.pricingPlans) if (p.exam === next.exam && p.active) p.active = false
    d.pricingPlans.push(next)
    audit(d, adminId, 'pricing', 'Created plan', next.name, '/admin/pricing', `${formatINR(next.price)}, ${validityText(next)}${next.active ? ', shown at checkout' : ''}`)
    return next.id
  })
}

/** Edit with a readable change list for the audit log. */
export function editPlan(prev: PricingPlan, next: PricingPlan, adminId: string) {
  db.update((d) => {
    const p = d.pricingPlans.find((x) => x.id === prev.id)
    if (!p) return
    if (next.active) for (const o of d.pricingPlans) if (o.exam === next.exam && o.id !== next.id && o.active) o.active = false
    Object.assign(p, next, { updatedAt: new Date().toISOString() })
    const ch: string[] = []
    if (prev.name !== next.name) ch.push(`Name "${prev.name}" → "${next.name}"`)
    if (prev.price !== next.price) ch.push(`Price ${formatINR(prev.price)} → ${formatINR(next.price)}`)
    if (prev.validity !== next.validity || prev.examDate !== next.examDate) ch.push(`Validity: ${validityText(next)}`)
    if (JSON.stringify(prev.includes) !== JSON.stringify(next.includes)) ch.push('What is included')
    if (prev.active !== next.active) ch.push(next.active ? 'Turned on' : 'Turned off')
    audit(d, adminId, 'pricing', 'Edited plan', next.name, '/admin/pricing', ch.join('; ') || undefined)
  })
}

export function setPlanActive(planId: string, active: boolean, adminId: string) {
  db.update((d) => {
    const p = d.pricingPlans.find((x) => x.id === planId)
    if (!p) return
    let replaced = ''
    if (active)
      for (const o of d.pricingPlans)
        if (o.exam === p.exam && o.id !== p.id && o.active) {
          o.active = false
          replaced = o.name
        }
    p.active = active
    p.updatedAt = new Date().toISOString()
    audit(d, adminId, 'pricing', active ? 'Turned plan on' : 'Turned plan off', p.name, '/admin/pricing', replaced ? `Replaces ${replaced} at checkout` : undefined)
  })
}

export function archivePlan(planId: string, archived: boolean, adminId: string) {
  db.update((d) => {
    const p = d.pricingPlans.find((x) => x.id === planId)
    if (!p) return
    p.archived = archived
    if (archived) p.active = false
    p.updatedAt = new Date().toISOString()
    audit(d, adminId, 'pricing', archived ? 'Archived plan' : 'Restored plan', p.name, '/admin/pricing')
  })
}

export function activePlanFor(d: DB, exam: ExamId) {
  return d.pricingPlans.find((p) => p.exam === exam && p.active && !p.archived)
}

export function saveCoupon(c: Coupon, adminId: string, isNew: boolean) {
  db.update((d) => {
    const i = d.coupons.findIndex((x) => x.code === c.code)
    if (i >= 0) d.coupons[i] = c
    else d.coupons.unshift(c)
    audit(d, adminId, 'pricing', isNew ? 'Created coupon' : 'Edited coupon', c.code, '/admin/pricing', `${c.pct}% off${c.validUntil ? `, until ${new Date(c.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}${c.maxUses ? `, ${c.maxUses} uses` : ''}`)
  })
}

export function setCouponActive(code: string, active: boolean, adminId: string) {
  db.update((d) => {
    const c = d.coupons.find((x) => x.code === code)
    if (!c) return
    c.active = active
    audit(d, adminId, 'pricing', active ? 'Turned coupon on' : 'Turned coupon off', code, '/admin/pricing')
  })
}

export function deleteCoupon(code: string, adminId: string) {
  db.update((d) => {
    d.coupons = d.coupons.filter((x) => x.code !== code)
    audit(d, adminId, 'pricing', 'Deleted coupon', code, '/admin/pricing')
  })
}

/**
 * "Check with Razorpay" for a pending payment. In the demo the bank always confirms:
 * the payment succeeds, gets an invoice, and the subscription is extended like a normal purchase.
 */
export function confirmPending(paymentId: string, adminId: string) {
  return db.update((d) => {
    const p = d.payments.find((x) => x.id === paymentId)
    if (!p || p.status !== 'pending') return null
    const plan = d.pricingPlans.find((x) => x.id === p.planId)
    p.status = 'success'
    p.invoiceNo = `INV-${new Date().getFullYear()}-00${4800 + d.payments.filter((x) => x.invoiceNo).length * 12}`
    let sub = d.subscriptions.find((s) => s.studentId === p.studentId)
    const from = sub && new Date(sub.expiresAt) > new Date() ? new Date(sub.expiresAt) : new Date()
    const until = new Date(from)
    if (plan?.validity === 'exam_date' && plan.examDate && new Date(plan.examDate) > from) until.setTime(new Date(plan.examDate).getTime())
    else until.setFullYear(until.getFullYear() + 1)
    until.setHours(23, 59, 0, 0)
    if (sub) {
      if (new Date(sub.expiresAt) < new Date()) sub.startedAt = new Date().toISOString()
      sub.expiresAt = until.toISOString()
      sub.planId = p.planId
    } else {
      sub = { studentId: p.studentId, planId: p.planId, startedAt: new Date().toISOString(), expiresAt: until.toISOString() }
      d.subscriptions.push(sub)
    }
    const name = d.users.find((u) => u.id === p.studentId)?.name ?? ''
    audit(d, adminId, 'payments', 'Confirmed pending payment', `${name} · ${formatINR(p.amount)}`, `/admin/payments?id=${p.id}`, `Razorpay ${p.razorpayId}`)
    const body = `${formatINR(p.amount)} received. Access runs until ${until.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.`
    notify(d, p.studentId, { type: 'payment', title: 'Payment confirmed', body, to: '/billing' })
    const parent = d.students.find((s) => s.userId === p.studentId)?.parentId
    if (p.payer === 'parent' && parent) notify(d, parent, { type: 'payment', title: 'Payment confirmed', body: `${body.replace('Access', `${name.split(' ')[0]}'s access`)}`, to: '/parent/subscription' })
    return until.toISOString()
  })
}
