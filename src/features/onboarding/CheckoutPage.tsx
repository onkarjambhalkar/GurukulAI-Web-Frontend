import { useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, CreditCard, Landmark, Lock, PackageOpen, Printer, ReceiptText, RefreshCw, ShieldCheck, Smartphone, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb } from '@/data/db'
import { EXAM_META, type Payment } from '@/data/types'
import { studentOf, subscriptionOf } from '@/data/services/students'
import { checkCoupon, pay, quote } from '@/data/services/billing'
import { Button, buttonClasses } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/feedback'
import { KeyValue } from '@/components/ui/misc'
import { PaymentWindow } from '@/components/common/payment'
import { formatDate, formatINR, formatTime } from '@/lib/format'
import { cn, sleep } from '@/lib/utils'
import { CouponField, PriceSummary } from './parts'
import { readCoupon, saveCoupon, STEP_PATH } from './lib'

/**
 * ST-03 Payment: order summary, Razorpay checkout and the result (success, failed, pending).
 * The same page renews a plan: when onboarding is done the student came from /billing.
 */
export default function CheckoutPage() {
  const user = useUser()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // A successful first payment moves onboarding to 'syllabus' before the URL gets ?payment=,
  // so keep its id here; otherwise the guard below would skip the receipt.
  const paidId = useRef<string | null>(null)
  const paymentId = params.get('payment') ?? paidId.current
  const [coupon, setCoupon] = useState<string | undefined>(() => {
    const c = readCoupon()
    return c && checkCoupon(c).ok ? c : undefined
  })
  const [open, setOpen] = useState(false)

  const data = useDb(
    (d) => {
      const s = studentOf(d, user.id)
      return {
        s,
        q: quote(d, user.id, coupon),
        sub: subscriptionOf(d, user.id),
        payment: paymentId ? (d.payments.find((p) => p.id === paymentId && p.studentId === user.id) ?? null) : null,
      }
    },
    [user.id, coupon, paymentId],
  )
  const renew = data.s.onboarding === 'done'
  usePageMeta({ title: renew ? 'Renew your plan' : 'Payment' })

  // First purchase: only open once the exam and plan are chosen, and not after paying.
  if (!renew && !data.payment) {
    const step = data.s.onboarding
    if (step === 'exam' || step === 'plan' || step === 'syllabus') return <Navigate to={STEP_PATH[step]} replace />
  }

  const { s, q, sub } = data
  const exam = EXAM_META[s.exam]
  const plan = q.plan
  const couponInfo = coupon ? checkCoupon(coupon) : null

  const startPay = () => {
    setParams({}, { replace: true })
    setOpen(true)
  }

  if (paymentId && data.payment) {
    return <Result payment={data.payment} renew={renew} planName={plan?.name ?? 'Plan'} validUntil={sub.expiresAt} onRetry={startPay} />
  }

  if (!plan) {
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={<PackageOpen />}
          title={`There is no plan for ${exam.name} right now`}
          body="We could not find an active plan for your exam. Please try again later."
          action={
            <Link to={renew ? '/billing' : '/onboarding/exam'} className={buttonClasses('primary', 'md')}>
              {renew ? 'Back to billing' : 'Change exam'}
            </Link>
          }
        />
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <header>
        {!renew && (
          <Link to="/onboarding/plan" className="-ml-1 inline-flex items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-ink-2 hover:text-primary-700">
            <ArrowLeft className="size-4" aria-hidden /> Back to plan
          </Link>
        )}
        <h1 className="t-h1 mt-2 text-ink">{renew ? 'Renew your plan' : 'Review and pay'}</h1>
        <p className="mt-2 max-w-2xl text-ink-2">
          {renew
            ? sub.status === 'expired'
              ? `Your plan ended on ${formatDate(sub.expiresAt!)}. Renew to unlock your study plan, practice and weekly tests again.`
              : `Your plan runs until ${sub.expiresAt ? formatDate(sub.expiresAt) : 'its end date'}. Renewing now adds a full year after that.`
            : 'Check your order, then pay securely with UPI, a card or netbanking.'}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-700" aria-hidden>
                <ReceiptText className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="t-h3 text-ink">{plan.name}</h2>
                <p className="mt-0.5 text-sm text-ink-3">
                  {user.name} · Class {s.classLevel} · {exam.name}
                  {s.exam === 'CET' ? ` (${s.group})` : ''}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge tone="primary">{renew ? 'Renewal' : 'New plan'}</Badge>
                  <Badge tone="neutral">{exam.board} syllabus</Badge>
                </div>
              </div>
            </div>
            <PriceSummary className="mt-6 border-t border-line pt-4" q={q} planName="Plan price" />
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="t-h3 text-ink">Ways to pay</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { icon: Smartphone, label: 'UPI', sub: 'Google Pay, PhonePe, Paytm' },
                { icon: CreditCard, label: 'Card', sub: 'Visa, Mastercard, RuPay' },
                { icon: Landmark, label: 'Netbanking', sub: 'All major banks' },
              ].map((m) => (
                <li key={m.label} className="flex items-center gap-3 rounded-2xl border border-line p-3.5">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-gray-50 text-ink-2" aria-hidden>
                    <m.icon className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{m.label}</span>
                    <span className="block truncate text-caption text-ink-3">{m.sub}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 text-sm text-ink-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> Payments are handled by Razorpay. GurukulAI never sees or stores your card or bank details.
            </p>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-24" aria-label="Pay">
          <Card className="p-5 sm:p-6">
            <p className="text-sm text-ink-3">Total to pay</p>
            <p className="tabular font-display text-[34px] font-semibold leading-10 text-ink">{formatINR(q.total)}</p>
            <p className="text-caption text-ink-3">Includes {formatINR(q.gst)} GST · valid until {formatDate(q.expiresAt)}</p>
            <CouponField
              className="mt-5"
              applied={coupon}
              label={couponInfo && couponInfo.ok ? couponInfo.label : undefined}
              onApply={(c) => {
                setCoupon(c)
                saveCoupon(c)
              }}
              onRemove={() => {
                setCoupon(undefined)
                saveCoupon(undefined)
              }}
            />
            <Button size="lg" block className="mt-5" leftIcon={<Lock />} onClick={startPay}>
              {renew ? `Renew for ${formatINR(q.total)}` : `Pay ${formatINR(q.total)}`}
            </Button>
            {renew && (
              <Button variant="ghost" size="lg" block className="mt-2" onClick={() => navigate('/billing')}>
                Not now
              </Button>
            )}
            <p className="mt-3 text-center text-caption text-ink-3">By paying you agree to the terms of use and refund policy.</p>
          </Card>
        </aside>
      </div>

      <PaymentWindow
        open={open}
        onOpenChange={setOpen}
        amount={q.total}
        description={renew ? `Renewal · ${plan.name}` : plan.name}
        contact={[user.name, user.mobile ? `+91 ${user.mobile.slice(0, 5)} ${user.mobile.slice(5)}` : user.email].filter(Boolean).join(' · ')}
        onResult={({ outcome, method, methodDetail }) => {
          const p = pay({ studentId: user.id, payer: 'student', payerName: user.name, method, methodDetail, coupon, outcome })
          if (outcome === 'success') {
            paidId.current = p.id
            saveCoupon(undefined)
          }
          setParams({ payment: p.id }, { replace: true })
          window.scrollTo({ top: 0 })
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ result */

function Result({ payment, renew, planName, validUntil, onRetry }: { payment: Payment; renew: boolean; planName: string; validUntil?: string; onRetry: () => void }) {
  const navigate = useNavigate()
  const [checking, setChecking] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)

  if (payment.status === 'success') {
    return (
      <div className="mx-auto max-w-xl">
        <Hero tone="success" icon={<CheckCircle2 />} title={renew ? 'Plan renewed' : 'Payment successful'} body={renew ? `Your plan now runs until ${validUntil ? formatDate(validUntil) : 'next year'}.` : 'Your plan is active. One last step: see your syllabus and pick your weekly test day.'} />
        <Card className="mt-6 p-5 sm:p-6" aria-labelledby="receipt-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="receipt-title" className="t-h3 text-ink">
              Receipt
            </h2>
            <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>
              Paid
            </Badge>
          </div>
          <div className="mt-4 divide-y divide-line">
            <KeyValue className="py-2.5" label="Invoice number" value={payment.invoiceNo ?? '—'} />
            <KeyValue className="py-2.5" label="Plan" value={planName} />
            <KeyValue className="py-2.5" label="Paid on" value={`${formatDate(payment.at)}, ${formatTime(payment.at)}`} />
            <KeyValue className="py-2.5" label="Method" value={[payment.method, payment.methodDetail].filter(Boolean).join(' · ')} />
            <KeyValue className="py-2.5" label="Payment ID" value={<span className="font-mono text-sm">{payment.razorpayId}</span>} />
            {payment.discount ? <KeyValue className="py-2.5" label={`Coupon ${payment.coupon ?? ''}`} value={<span className="text-success-text">−{formatINR(payment.discount)}</span>} /> : null}
            <KeyValue className="py-2.5" label="Amount paid" value={formatINR(payment.amount)} strong />
            {validUntil && <KeyValue className="py-2.5" label="Valid until" value={formatDate(validUntil)} />}
          </div>
          <p className="mt-3 text-caption text-ink-3">A copy of this receipt and your GST invoice has been sent to your email.</p>
        </Card>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Button variant="secondary" size="lg" leftIcon={<Printer />} onClick={() => window.print()} className="sm:flex-1">
            Print receipt
          </Button>
          <Button size="lg" rightIcon={<ArrowRight />} className="sm:flex-1" onClick={() => navigate(renew ? '/billing' : '/onboarding/syllabus', { replace: true })}>
            {renew ? 'Back to billing' : 'Continue'}
          </Button>
        </div>
      </div>
    )
  }

  if (payment.status === 'pending') {
    return (
      <div className="mx-auto max-w-xl">
        <Hero tone="warning" icon={<Clock3 />} title="Waiting for your bank" body="Your bank has not confirmed the payment yet. This usually takes a few minutes. Please do not pay again; we will tell you as soon as it is confirmed." />
        <Card className="mt-6 p-5 sm:p-6">
          <KeyValue label="Amount" value={formatINR(payment.amount)} />
          <KeyValue label="Method" value={[payment.method, payment.methodDetail].filter(Boolean).join(' · ')} />
          <KeyValue label="Payment ID" value={<span className="font-mono text-sm">{payment.razorpayId}</span>} />
          <KeyValue label="Started" value={`${formatDate(payment.at)}, ${formatTime(payment.at)}`} />
          {lastChecked && <p className="mt-2 text-caption text-ink-3">Last checked at {formatTime(lastChecked)}. Still waiting for the bank.</p>}
        </Card>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Button variant="secondary" size="lg" className="sm:flex-1" onClick={() => navigate(renew ? '/billing' : '/onboarding/plan')}>
            {renew ? 'Back to billing' : 'Back to plan'}
          </Button>
          <Button
            size="lg"
            className="sm:flex-1"
            loading={checking}
            leftIcon={<RefreshCw />}
            onClick={async () => {
              setChecking(true)
              await sleep(1200)
              setChecking(false)
              setLastChecked(new Date())
              toast('Still waiting for your bank', { description: 'We will send you a notification when it is confirmed.' })
            }}
          >
            Check status
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <Hero tone="danger" icon={<XCircle />} title="Payment failed" body="Your bank did not approve the payment, so no money was taken. If money was taken, it is returned to your account in 5–7 working days." />
      <Card className="mt-6 p-5 sm:p-6">
        <KeyValue label="Amount" value={formatINR(payment.amount)} />
        <KeyValue label="Method" value={[payment.method, payment.methodDetail].filter(Boolean).join(' · ')} />
        <KeyValue label="Reference" value={<span className="font-mono text-sm">{payment.razorpayId}</span>} />
        <p className="mt-3 border-t border-line pt-3 text-sm text-ink-3">Try again with another UPI app, card or bank. If it keeps failing, check your bank’s daily limit.</p>
      </Card>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
        <Button variant="secondary" size="lg" className="sm:flex-1" onClick={() => navigate(renew ? '/billing' : '/onboarding/plan')}>
          {renew ? 'Back to billing' : 'Change plan'}
        </Button>
        <Button size="lg" className="sm:flex-1" leftIcon={<RefreshCw />} onClick={onRetry}>
          Retry payment
        </Button>
      </div>
    </div>
  )
}

function Hero({ tone, icon, title, body }: { tone: 'success' | 'warning' | 'danger'; icon: ReactNode; title: string; body: string }) {
  const t = {
    success: 'bg-success-subtle text-success ring-success-subtle/50',
    warning: 'bg-warning-subtle text-warning-text ring-warning-subtle/50',
    danger: 'bg-danger-subtle text-danger ring-danger-subtle/50',
  }[tone]
  return (
    <div className="text-center" role={tone === 'danger' ? 'alert' : 'status'}>
      <span className={cn('mx-auto flex size-20 items-center justify-center rounded-full ring-[10px] [&_svg]:size-10', t)} aria-hidden>
        {icon}
      </span>
      <h1 className="t-h1 mt-6 text-ink">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-ink-2">{body}</p>
    </div>
  )
}
