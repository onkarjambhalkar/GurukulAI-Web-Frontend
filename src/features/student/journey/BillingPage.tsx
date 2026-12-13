import { Link } from 'react-router'
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Clock, Download, Lock, Receipt, RotateCcw, ShieldCheck, Sparkles, Users, Wallet } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META, type Payment } from '@/data/types'
import { studentOf, subscriptionOf } from '@/data/services/students'
import { planFor, quote } from '@/data/services/billing'
import { Card, CardHeader } from '@/components/ui/card'
import { buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState, ProgressBar } from '@/components/ui/feedback'
import { DataTable, type Column } from '@/components/ui/data-table'
import { IconCircle, KeyValue } from '@/components/ui/misc'
import { SubscriptionBadge } from '@/components/common/status'
import { formatDate, formatINR, formatTime, formatWeekdayDate } from '@/lib/format'
import { cn, pluralize } from '@/lib/utils'
import { daysUntil, invoicePath, methodLabel, PaymentStatusBadge } from './shared'

const CHECKOUT = '/checkout'
const DAY_MS = 86400000

/* ------------------------------------------------------------------ data */

function billingData(d: DB, id: string) {
  const s = studentOf(d, id)
  const sub = subscriptionOf(d, id)
  const pricing = d.pricingPlans.find((p) => p.id === sub.planId) ?? planFor(d, id) ?? null
  const payments = d.payments.filter((p) => p.studentId === id).sort((a, b) => b.at.localeCompare(a.at))
  const start = sub.startedAt ? new Date(sub.startedAt).getTime() : Date.now()
  const end = sub.expiresAt ? new Date(sub.expiresAt).getTime() : Date.now()
  const totalDays = Math.max(1, Math.round((end - start) / DAY_MS))
  const usedDays = Math.min(totalDays, Math.max(0, Math.round((Date.now() - start) / DAY_MS)))
  const lastSuccess = payments.find((p) => p.status === 'success')
  return {
    s,
    exam: EXAM_META[s.exam],
    sub,
    pricing,
    payments,
    q: quote(d, id),
    parent: s.parentId ? d.users.find((u) => u.id === s.parentId) : undefined,
    totalDays,
    usedDays,
    endedDaysAgo: sub.expiresAt ? Math.max(0, -daysUntil(sub.expiresAt)) : 0,
    pending: payments.find((p) => p.status === 'pending'),
    lastFailed: payments[0]?.status === 'failed' ? payments[0] : undefined,
    lastSuccess,
  }
}

type B = ReturnType<typeof billingData>

function validityText(b: B) {
  return b.pricing?.validity === 'exam_date' ? `Until your ${b.exam.name} exam` : '1 year'
}

/* ------------------------------------------------------------------ page */

/** ST-22 Subscription: plan, dates, days left, inclusions, renew, payment history and invoices. */
export default function BillingPage() {
  const user = useUser()
  usePageMeta({ title: 'Subscription', hideDesktopTitle: true })
  const b = useDb((d) => billingData(d, user.id), [user.id])

  if (b.sub.status === 'none') {
    return (
      <div className="space-y-6">
        <h1 className="t-h1 text-ink">Subscription</h1>
        <Card>
          <EmptyState
            icon={<Wallet />}
            title="You do not have a plan yet"
            body={`One plan covers everything for ${b.exam.name}: textbook, notes, videos, practice, weekly tests and a mentor-checked study plan.`}
            action={
              <Link to="/onboarding/plan" className={buttonClasses('primary', 'md')}>
                Choose your plan
              </Link>
            }
          />
        </Card>
        <Payments b={b} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {b.sub.status === 'expired' ? <ExpiredHero b={b} /> : <PlanHero b={b} />}

      {b.pending && (
        <Banner tone="warning" icon={<Clock />} title="A payment is being confirmed">
          {formatINR(b.pending.amount)} by {b.pending.method} on {formatWeekdayDate(b.pending.at)}. Razorpay is waiting for your bank. This usually takes a few minutes, and your plan updates as soon as it is confirmed.
        </Banner>
      )}
      {b.lastFailed && !b.pending && (
        <Banner
          tone="danger"
          title="Your last payment did not go through"
          action={
            <Link to={CHECKOUT} className={buttonClasses('secondary', 'sm')}>
              Try again
            </Link>
          }
        >
          {formatINR(b.lastFailed.amount)} by {b.lastFailed.method} on {formatWeekdayDate(b.lastFailed.at)}. You were not charged. If money left your account, your bank returns it in 5 to 7 working days.
        </Banner>
      )}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <Included b={b} className="order-2 lg:order-none" />
          <Payments b={b} className="order-3 lg:order-none" />
        </div>
        <aside className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6" aria-label="Renewal and help">
          <RenewCard b={b} className="order-1 lg:order-none" />
          <AboutPayments b={b} className="order-4 lg:order-none" />
        </aside>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ hero: active and expiring */

function PlanHero({ b }: { b: B }) {
  const expiring = b.sub.status === 'expiring'
  const left = b.sub.daysLeft ?? 0
  return (
    <section aria-labelledby="sub-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-36 left-1/4 size-72 rounded-full bg-gold-500/25 blur-3xl" />

      <div className="relative flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-white/75">Your plan</span>
        <SubscriptionBadge status={b.sub.status} daysLeft={b.sub.daysLeft} />
      </div>
      <h1 id="sub-title" className="relative mt-2 font-display text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-[42px]">
        {b.sub.planName ?? b.pricing?.name ?? 'GurukulAI plan'}
      </h1>
      <p className="relative mt-1 text-white/80">
        {b.exam.long} · Class {b.s.classLevel} · Plan length: {validityText(b).toLowerCase()}
      </p>

      <div className="relative mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            <span className={cn('tabular font-display text-[44px] font-semibold leading-none', expiring && 'text-gold-500')}>{left}</span>
            <span className="text-lg font-semibold text-white/85">{left === 1 ? 'day left' : 'days left'}</span>
          </p>
          <ProgressBar
            value={b.usedDays}
            max={b.totalDays}
            tone={expiring ? 'accent' : 'white'}
            size="md"
            className="mt-4 bg-white/20"
            label={`${b.usedDays} of ${b.totalDays} days used`}
          />
          <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-white/75">
            <span>
              Started <span className="tabular font-semibold text-white">{formatDate(b.sub.startedAt!)}</span>
            </span>
            <span>
              {expiring ? 'Ends' : 'Valid until'} <span className="tabular font-semibold text-white">{formatDate(b.sub.expiresAt!)}</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          {expiring ? (
            <Link to={CHECKOUT} className={buttonClasses('primary', 'lg', 'bg-gold-500 text-navy-950 shadow-none hover:bg-gold-300')}>
              Renew now <ArrowRight aria-hidden />
            </Link>
          ) : (
            <Link to={CHECKOUT} className={buttonClasses('inverse', 'md')}>
              Renew early
            </Link>
          )}
        </div>
      </div>

      {expiring && (
        <div className="relative mt-5 flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15" role="status">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-gold-500" aria-hidden />
          <p className="text-sm text-white/90">
            <span className="font-semibold text-white">Your plan ends on {formatWeekdayDate(b.sub.expiresAt!)}.</span> Renew before then to keep your study plan, weekly tests and mentor reviews going. The new
            year starts when this one ends, so you lose no days.
          </p>
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ hero: expired */

const LOCKED_ITEMS = ['Textbook, notes and video lectures', 'Practice questions', 'Weekly and chapter tests', 'New study plans from your mentor']
const KEPT_ITEMS = ['Your scores and progress', 'Past test results', 'Your plan history', 'Payments and invoices']

function ExpiredHero({ b }: { b: B }) {
  return (
    <section aria-labelledby="sub-title" className="relative overflow-hidden rounded-3xl bg-navy-950 p-5 text-white shadow-raised sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-primary-600/30 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-white/70">Your plan</span>
        <SubscriptionBadge status="expired" />
      </div>
      <div className="relative mt-3 flex items-start gap-4">
        <span className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-gold-500 ring-1 ring-white/15 sm:flex" aria-hidden>
          <Lock className="size-6" />
        </span>
        <div className="min-w-0">
          <h1 id="sub-title" className="font-display text-[26px] font-semibold leading-9 sm:text-[32px] sm:leading-10">
            Your plan ended on {formatDate(b.sub.expiresAt!, { day: 'numeric', month: 'short' })}
          </h1>
          <p className="mt-1 text-white/75">
            {b.sub.planName ?? b.pricing?.name} · ended {b.endedDaysAgo === 0 ? 'today' : `${pluralize(b.endedDaysAgo, 'day')} ago`}. Renew to pick up exactly where you stopped.
          </p>
        </div>
      </div>

      <div className="relative mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
          <p className="flex items-center gap-2 font-semibold">
            <Lock className="size-4 text-gold-500" aria-hidden /> Locked until you renew
          </p>
          <ul className="mt-2.5 space-y-1.5 text-sm text-white/80">
            {LOCKED_ITEMS.map((t) => (
              <li key={t} className="flex items-start gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-white/40" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-4 text-success-subtle" aria-hidden /> Still yours, and saved
          </p>
          <ul className="mt-2.5 space-y-1.5 text-sm text-white/80">
            {KEPT_ITEMS.map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-subtle" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link to={CHECKOUT} className={buttonClasses('primary', 'lg', 'bg-gold-500 text-navy-950 shadow-none hover:bg-gold-300')}>
          Renew plan <ArrowRight aria-hidden />
        </Link>
        <p className="text-sm text-white/70">
          <span className="tabular font-semibold text-white">{formatINR(b.q.price)}</span> for {validityText(b).toLowerCase()}. Everything unlocks as soon as the payment goes through.
        </p>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ renew */

function RenewCard({ b, className }: { b: B; className?: string }) {
  const expired = b.sub.status === 'expired'
  const expiring = b.sub.status === 'expiring'
  return (
    <Card className={cn(expiring && 'border-warning/40 ring-1 ring-warning/20', className)}>
      <CardHeader
        title={expired ? 'Renew your plan' : expiring ? 'Renew before it ends' : 'Renew early'}
        subtitle={expired ? 'A fresh year starts today' : 'The new year is added to your end date'}
      />
      <p className="mt-4 flex items-baseline gap-2">
        <span className="tabular font-display text-[32px] font-semibold leading-none text-ink">{formatINR(b.q.price)}</span>
        <span className="text-sm text-ink-3">GST included</span>
      </p>
      <dl className="mt-3 divide-y divide-line border-y border-line">
        <KeyValue label="Plan" value={b.q.plan?.name ?? b.sub.planName} />
        {!expired && <KeyValue label="Current end date" value={formatDate(b.sub.expiresAt!)} />}
        <KeyValue label="New end date" value={formatDate(b.q.expiresAt)} strong />
      </dl>
      <p className="mt-3 text-caption text-ink-3">Have a coupon code? Add it at checkout.</p>
      <Link to={CHECKOUT} className={buttonClasses(expired || expiring ? 'primary' : 'secondary', 'md', 'mt-4 w-full')}>
        {expired ? 'Renew plan' : 'Renew now'}
      </Link>
      {b.parent && (
        <p className="mt-3 flex items-start gap-2 text-caption text-ink-3">
          <Users className="mt-px size-4 shrink-0" aria-hidden />
          {b.parent.name} can also pay from their parent account.
        </p>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ included */

function Included({ b, className }: { b: B; className?: string }) {
  const items = b.pricing?.includes ?? []
  if (!items.length) return null
  const locked = b.sub.status === 'expired'
  return (
    <Card className={className}>
      <CardHeader title="What your plan includes" subtitle={locked ? 'All of this comes back when you renew' : `Everything for ${b.exam.name}, for ${validityText(b).toLowerCase()}`} />
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-3 rounded-xl bg-gray-50 px-3.5 py-3 text-sm text-ink">
            {locked ? <Lock className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
            {t}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ------------------------------------------------------------------ payment history */

function InvoiceLink({ p, compact }: { p: Payment; compact?: boolean }) {
  if (p.status !== 'success' || !p.invoiceNo) return <span className="text-caption text-ink-3">{p.status === 'failed' ? 'Not charged' : '—'}</span>
  return (
    <Link to={invoicePath(p.id)} className={cn('inline-flex items-center gap-1.5 font-semibold text-primary-700 hover:underline', compact ? 'text-sm' : 'text-sm')}>
      <Download className="size-4" aria-hidden /> Invoice
      <span className="sr-only"> {p.invoiceNo}</span>
    </Link>
  )
}

function Payments({ b, className }: { b: B; className?: string }) {
  const columns: Column<Payment>[] = [
    {
      key: 'date',
      header: 'Date',
      sortValue: (p) => p.at,
      cell: (p) => (
        <span className="whitespace-nowrap">
          <span className="block font-medium text-ink">{formatDate(p.at)}</span>
          <span className="block text-caption text-ink-3">{formatTime(p.at)}</span>
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (p) => p.amount,
      cell: (p) => (
        <span className="whitespace-nowrap">
          <span className="tabular block font-semibold text-ink">{formatINR(p.amount)}</span>
          {p.coupon && <span className="block text-caption text-success-text">{p.coupon}</span>}
        </span>
      ),
    },
    { key: 'method', header: 'Method', cell: (p) => <span className="text-ink-2">{methodLabel(p)}</span> },
    { key: 'status', header: 'Status', cell: (p) => <PaymentStatusBadge status={p.status} /> },
    { key: 'invoice', header: 'Invoice no.', cell: (p) => <span className="tabular whitespace-nowrap text-ink-2">{p.invoiceNo ?? '—'}</span> },
    {
      key: 'payer',
      header: 'Paid by',
      cell: (p) => (
        <span className="whitespace-nowrap">
          <span className="block text-ink">{p.payerName}</span>
          <span className="block text-caption text-ink-3">{p.payer === 'parent' ? 'Parent' : 'Student'}</span>
        </span>
      ),
    },
    { key: 'action', header: <span className="sr-only">Invoice</span>, align: 'right', cell: (p) => <InvoiceLink p={p} /> },
  ]

  return (
    <section aria-labelledby="payments-title" className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="payments-title" className="t-h3 text-ink">
            Payments and invoices
          </h2>
          <p className="text-sm text-ink-3">{b.payments.length ? `${pluralize(b.payments.length, 'payment')} · download a GST invoice for any successful payment` : 'Your payments will show here'}</p>
        </div>
      </div>

      {b.payments.length === 0 ? (
        <Card>
          <EmptyState compact icon={<Receipt />} title="No payments yet" body="When you or your parent pay for a plan, the payment and its invoice show here." />
        </Card>
      ) : (
        <>
          {/* Phones: one card per payment */}
          <ul className="space-y-3 md:hidden">
            {b.payments.map((p) => (
              <li key={p.id} className="rounded-card border border-line bg-card p-4 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="tabular font-display text-xl font-semibold text-ink">{formatINR(p.amount)}</p>
                    <p className="text-caption text-ink-3">
                      {formatDate(p.at)} · {formatTime(p.at)}
                    </p>
                  </div>
                  <PaymentStatusBadge status={p.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-caption text-ink-3">Method</dt>
                    <dd className="truncate text-ink">{methodLabel(p)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-caption text-ink-3">Paid by</dt>
                    <dd className="truncate text-ink">
                      {p.payerName} <span className="text-ink-3">({p.payer === 'parent' ? 'parent' : 'student'})</span>
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-caption text-ink-3">Invoice no.</dt>
                    <dd className="tabular truncate text-ink">{p.invoiceNo ?? '—'}</dd>
                  </div>
                  {p.coupon && (
                    <div className="min-w-0">
                      <dt className="text-caption text-ink-3">Coupon</dt>
                      <dd className="truncate text-success-text">
                        {p.coupon} · saved {formatINR(p.discount ?? 0)}
                      </dd>
                    </div>
                  )}
                </dl>
                {p.status === 'success' && p.invoiceNo && (
                  <Link to={invoicePath(p.id)} className={buttonClasses('secondary', 'sm', 'mt-3 w-full')}>
                    <Download aria-hidden /> Download invoice
                  </Link>
                )}
              </li>
            ))}
          </ul>

          {/* Tablet and desktop: table */}
          <div className="hidden md:block">
            <DataTable columns={columns} rows={b.payments} rowKey={(p) => p.id} caption="Payments and invoices" pageSizes={[10, 25, 50]} initialPageSize={10} />
          </div>
        </>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ help */

function AboutPayments({ b, className }: { b: B; className?: string }) {
  const items = [
    { icon: ShieldCheck, text: 'Payments go through Razorpay by UPI, card or netbanking. We never see your card number or UPI PIN.' },
    { icon: Receipt, text: 'Prices include 18% GST. Every successful payment has a GST invoice you can download.' },
    { icon: RotateCcw, text: 'A failed payment is not charged. If money left your account, your bank returns it in 5 to 7 working days.' },
    { icon: b.parent ? Users : CalendarClock, text: b.parent ? 'Your parent can pay or renew from their own account. Their payments show here too.' : `Plan length is ${validityText(b).toLowerCase()} from the day you pay.` },
  ]
  return (
    <Card className={className}>
      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
        <Sparkles className="size-4 text-primary-600" aria-hidden /> About payments
      </h2>
      <ul className="mt-3 space-y-3">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-3 text-sm text-ink-2">
            <IconCircle size="sm" tone="neutral">
              <it.icon />
            </IconCircle>
            <span className="pt-1">{it.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
