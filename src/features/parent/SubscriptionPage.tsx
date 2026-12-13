import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { AlertTriangle, CheckCircle2, Clock, Download, Lock, Receipt, ShieldCheck, XCircle } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { useUser } from '@/data/session'
import { checkCoupon, pay, quote } from '@/data/services/billing'
import { subscriptionOf } from '@/data/services/students'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Banner, EmptyState, ProgressBar } from '@/components/ui/feedback'
import { PaymentWindow } from '@/components/common/payment'
import { SubscriptionBadge } from '@/components/common/status'
import { formatDate, formatINR, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CouponField, PriceSummary } from '@/features/onboarding/parts'
import { methodLabel, PaymentStatusBadge } from '@/features/student/journey/shared'
import { InvoiceScreen, invoiceData } from '@/features/student/journey/InvoicePage'
import { childrenOf, useChild, type ChildInfo } from './data'
import { NoChild, ParentHeader } from './parts'

const DAY = 86400000

function subData(d: DB, child: ChildInfo, coupon?: string) {
  const sub = subscriptionOf(d, child.id)
  const payments = d.payments.filter((p) => p.studentId === child.id).sort((a, b) => b.at.localeCompare(a.at))
  const start = sub.startedAt ? new Date(sub.startedAt).getTime() : Date.now()
  const end = sub.expiresAt ? new Date(sub.expiresAt).getTime() : Date.now()
  const total = Math.max(1, Math.round((end - start) / DAY))
  const used = Math.min(total, Math.max(0, Math.round((Date.now() - start) / DAY)))
  return { sub, payments, q: quote(d, child.id, coupon), total, used, pending: payments.find((p) => p.status === 'pending') }
}

/** PA-06 Subscription: plan, dates and status, with the parent's only action: pay or renew. */
export default function SubscriptionPage() {
  usePageMeta({ title: 'Subscription', hideDesktopTitle: true })
  const parent = useUser()
  const { children, child, setChild } = useChild()
  const [coupon, setCoupon] = useState<string>()
  const [open, setOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const resultId = params.get('payment')
  const s = useDb((d) => (child ? subData(d, child, coupon) : null), [child?.id, coupon])
  const result = s?.payments.find((p) => p.id === resultId)
  if (!child || !s) return <NoChild />

  const { sub, q } = s
  const renew = sub.status !== 'none'
  const couponInfo = coupon ? checkCoupon(coupon) : null
  const urgent = sub.status === 'expired' || sub.status === 'expiring' || sub.status === 'none'

  return (
    <div className="space-y-6">
      <ParentHeader title="Subscription" subtitle={`${child.first}'s GurukulAI plan. You can pay or renew it from here.`} children={children} child={child} onChild={setChild} />

      {result?.status === 'success' && (
        <Banner tone="success" icon={<CheckCircle2 />} title="Payment successful" action={<Link to={`/parent/subscription/invoice/${result.id}`} className="text-sm font-semibold text-success-text underline">View invoice</Link>}>
          {formatINR(result.amount)} paid. {child.first}'s plan is active until {sub.expiresAt ? formatDate(sub.expiresAt) : 'next year'}. A receipt is on its way by SMS.
        </Banner>
      )}
      {result?.status === 'failed' && (
        <Banner tone="danger" icon={<XCircle />} title="Payment did not go through" action={<Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Try again</Button>}>
          You were not charged. If money left your account, your bank returns it in 5 to 7 working days.
        </Banner>
      )}
      {(result?.status === 'pending' || (!result && s.pending)) && (
        <Banner tone="warning" icon={<Clock />} title="Payment is being confirmed">
          Razorpay is waiting for your bank. This usually takes a few minutes; the plan updates as soon as it is confirmed.
        </Banner>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Card className={cn(sub.status === 'expired' && 'border-danger/30', sub.status === 'expiring' && 'border-warning/40')}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink-3">Plan for {child.name}</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">{sub.planName ?? q.plan?.name ?? 'No plan yet'}</p>
              </div>
              <SubscriptionBadge status={sub.status} daysLeft={sub.daysLeft} />
            </div>
            {sub.status !== 'none' ? (
              <>
                <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-caption text-ink-3">Started</dt>
                    <dd className="tabular font-semibold text-ink">{formatDate(sub.startedAt!)}</dd>
                  </div>
                  <div>
                    <dt className="text-caption text-ink-3">{sub.status === 'expired' ? 'Ended' : 'Valid until'}</dt>
                    <dd className="tabular font-semibold text-ink">{formatDate(sub.expiresAt!)}</dd>
                  </div>
                  <div>
                    <dt className="text-caption text-ink-3">Days left</dt>
                    <dd className={cn('tabular font-display text-xl font-semibold', sub.status === 'expiring' ? 'text-warning-text' : sub.status === 'expired' ? 'text-danger-text' : 'text-ink')}>{sub.daysLeft ?? 0}</dd>
                  </div>
                </dl>
                <ProgressBar value={s.used} max={s.total} tone={sub.status === 'expiring' ? 'accent' : sub.status === 'expired' ? 'danger' : 'primary'} size="md" className="mt-4" label={`${s.used} of ${s.total} days used`} />
                {sub.status === 'expiring' && (
                  <p className="mt-4 flex items-start gap-2 rounded-2xl bg-warning-subtle/60 p-3 text-sm text-ink-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
                    The plan ends on {formatDate(sub.expiresAt!, { weekday: 'long', day: 'numeric', month: 'short' })}. Renew now: the new year starts when this one ends, so no days are lost.
                  </p>
                )}
                {sub.status === 'expired' && (
                  <p className="mt-4 flex items-start gap-2 rounded-2xl bg-danger-subtle/60 p-3 text-sm text-ink-2">
                    <Lock className="mt-0.5 size-4 shrink-0 text-danger-text" aria-hidden />
                    Lessons, practice and weekly tests are locked for {child.first}. Scores and progress are saved and come back as soon as you renew.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-ink-2">{child.first} has not started a plan yet. You can pay for it here.</p>
            )}
            {(q.plan?.includes?.length ?? 0) > 0 && (
              <ul className="mt-5 grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
                {q.plan!.includes.map((t) => (
                  <li key={t} className="flex items-start gap-2 text-sm text-ink-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <section aria-labelledby="pay-hist">
            <h2 id="pay-hist" className="t-h3 text-ink">
              Payments and invoices
            </h2>
            <p className="text-sm text-ink-3">Payments made by you or by {child.first}.</p>
            {s.payments.length ? (
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-card">
                {s.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="tabular font-semibold text-ink">{formatINR(p.amount)}</p>
                      <p className="text-caption text-ink-3">
                        {formatDate(p.at)} · {formatTime(p.at)} · {methodLabel(p)} · paid by {p.payerName}
                      </p>
                    </div>
                    <PaymentStatusBadge status={p.status} />
                    {p.status === 'success' && p.invoiceNo ? (
                      <Link to={`/parent/subscription/invoice/${p.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline">
                        <Download className="size-4" aria-hidden /> Invoice <span className="sr-only">{p.invoiceNo}</span>
                      </Link>
                    ) : (
                      <span className="w-[72px] text-caption text-ink-3">{p.status === 'failed' ? 'Not charged' : ''}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Card className="mt-3">
                <EmptyState compact icon={<Receipt />} title="No payments yet" body="Payments and their GST invoices show here." />
              </Card>
            )}
          </section>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24" aria-label="Pay or renew">
          <Card className={cn(urgent && 'ring-2 ring-primary-600/20')}>
            <CardHeader title={renew ? 'Renew the plan' : 'Pay for the plan'} subtitle={renew ? 'One year is added to the end date' : `Everything ${child.first} needs for ${child.examName}`} />
            <PriceSummary q={q} planName={q.plan?.name} className="mt-4" />
            <CouponField
              className="mt-4"
              applied={coupon}
              label={couponInfo && couponInfo.ok ? couponInfo.label : undefined}
              onApply={(c) => setCoupon(c)}
              onRemove={() => setCoupon(undefined)}
            />
            <Button size="lg" variant={sub.status === 'active' ? 'secondary' : 'primary'} className="mt-4 w-full" onClick={() => setOpen(true)} disabled={!q.plan}>
              {renew ? 'Renew' : 'Pay'} {formatINR(q.total)}
            </Button>
            <p className="mt-3 flex items-start gap-2 text-caption text-ink-3">
              <ShieldCheck className="mt-px size-4 shrink-0" aria-hidden /> Secure payment by Razorpay: UPI, card or netbanking. The invoice is made in your name.
            </p>
          </Card>
          {sub.status === 'active' && (
            <p className="mt-3 flex items-start gap-2 px-1 text-caption text-ink-3">
              <CheckCircle2 className="mt-px size-4 shrink-0 text-success" aria-hidden />
              No action needed: the plan is active until {formatDate(sub.expiresAt!)}. Renewing early is optional.
            </p>
          )}
        </aside>
      </div>

      <PaymentWindow
        open={open}
        onOpenChange={setOpen}
        amount={q.total}
        description={`${renew ? 'Renewal · ' : ''}${q.plan?.name ?? 'GurukulAI plan'} for ${child.first}`}
        contact={[parent.name, parent.mobile ? `+91 ${parent.mobile.slice(0, 5)} ${parent.mobile.slice(5)}` : parent.email].filter(Boolean).join(' · ')}
        onResult={({ outcome, method, methodDetail }) => {
          const p = pay({ studentId: child.id, payer: 'parent', payerName: parent.name, method, methodDetail, coupon, outcome })
          if (outcome === 'success') setCoupon(undefined)
          setParams({ payment: p.id }, { replace: true })
          window.scrollTo({ top: 0 })
        }}
      />
    </div>
  )
}

/** Invoice for a payment of one of the parent's children (reuses the student invoice). */
export function ParentInvoicePage() {
  const { paymentId = '' } = useParams()
  const parent = useUser()
  const inv = useDb(
    (d) => {
      const x = invoiceData(d, paymentId)
      return x && childrenOf(d, parent.id).some((c) => c.id === x.p.studentId) ? x : null
    },
    [paymentId, parent.id],
  )
  usePageMeta({ title: inv?.p.invoiceNo ? `Invoice ${inv.p.invoiceNo}` : 'Invoice', back: '/parent/subscription' })
  return <InvoiceScreen inv={inv} back="/parent/subscription" />
}
