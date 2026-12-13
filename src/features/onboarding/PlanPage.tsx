import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, CalendarCheck, CheckCircle2, ClipboardCheck, Lock, PackageOpen, RefreshCcw, Sparkles } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { db, useDb } from '@/data/db'
import { EXAM_META } from '@/data/types'
import { studentOf } from '@/data/services/students'
import { checkCoupon, quote } from '@/data/services/billing'
import { Button, buttonClasses } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { formatDate, formatINR } from '@/lib/format'
import { sleep } from '@/lib/utils'
import { CouponField, PriceSummary } from './parts'
import { readCoupon, redirectFor, saveCoupon } from './lib'

const LOOP = [
  { icon: Sparkles, title: 'Learn and practise', body: 'Textbook, notes, video and unlimited questions for every chapter.' },
  { icon: CalendarCheck, title: 'One test a week', body: 'Subject tests and a combined test in the real exam pattern, on your day.' },
  { icon: RefreshCcw, title: 'A new plan each week', body: 'Your results build next week’s plan, checked by a mentor.' },
]

/** ST-02 Choose plan: the one plan for the chosen exam, with a coupon field. */
export default function PlanPage() {
  usePageMeta({ title: 'Your plan' })
  const user = useUser()
  const navigate = useNavigate()
  const [coupon, setCoupon] = useState<string | undefined>(() => {
    const c = readCoupon()
    return c && checkCoupon(c).ok ? c : undefined
  })
  const [saving, setSaving] = useState(false)
  const data = useDb(
    (d) => {
      const s = studentOf(d, user.id)
      return { s, q: quote(d, user.id, coupon) }
    },
    [user.id, coupon],
  )

  const redirect = redirectFor('plan', data.s.onboarding)
  if (redirect) return <Navigate to={redirect} replace />

  const { s, q } = data
  const exam = EXAM_META[s.exam]
  const plan = q.plan
  const couponInfo = coupon ? checkCoupon(coupon) : null

  if (!plan) {
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={<PackageOpen />}
          title={`Plans for ${exam.name} open soon`}
          body="We are setting up the plan for this exam. Choose another exam, or check back in a day or two."
          action={
            <Link to="/onboarding/exam" className={buttonClasses('primary', 'md')}>
              Change exam
            </Link>
          }
        />
      </Card>
    )
  }

  const go = async () => {
    setSaving(true)
    saveCoupon(coupon)
    await sleep(400)
    db.update((d) => {
      studentOf(d, user.id).onboarding = 'checkout'
    })
    navigate('/checkout')
  }

  return (
    <div className="space-y-6">
      <header>
        <Link to="/onboarding/exam" className="-ml-1 inline-flex items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-ink-2 hover:text-primary-700">
          <ArrowLeft className="size-4" aria-hidden /> Change exam
        </Link>
        <h1 className="t-h1 mt-2 text-ink">Your plan for {exam.name}</h1>
        <p className="mt-2 max-w-2xl text-ink-2">One plan with everything included. No add-ons, no hidden charges.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="plan-name" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-raised sm:p-8">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/10 blur-2xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 right-20 size-56 rounded-full bg-gold-500/25 blur-3xl" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white/75">
                  Class {s.classLevel} · {exam.board} syllabus{s.exam === 'CET' ? ` · ${s.group}` : ''}
                </p>
                <h2 id="plan-name" className="mt-1 font-display text-[26px] font-semibold leading-8 sm:text-[30px] sm:leading-9">
                  {plan.name}
                </h2>
              </div>
              <span className="rounded-full bg-white/12 px-3 py-1 text-caption font-semibold ring-1 ring-white/20">The only plan for {exam.name}</span>
            </div>
            <p className="relative mt-6 flex items-baseline gap-2">
              <span className="tabular font-display text-[40px] font-semibold leading-none">{formatINR(plan.price)}</span>
              <span className="text-white/75">including GST</span>
            </p>
            <p className="relative mt-2 text-white/85">Valid for 1 year or until your exam date · runs until {formatDate(q.expiresAt)}</p>
          </section>

          <Card>
            <h2 className="t-h3 text-ink">What is included</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {plan.includes.map((x) => (
                <li key={x} className="flex items-start gap-3 rounded-2xl bg-gray-50 p-3.5 text-sm text-ink">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </Card>

          <section aria-labelledby="loop-title">
            <h2 id="loop-title" className="t-h3 text-ink">How your week works</h2>
            <ol className="mt-3 grid gap-3 sm:grid-cols-3">
              {LOOP.map((l, i) => (
                <li key={l.title} className="rounded-card border border-line bg-card p-4 shadow-card">
                  <span className="flex items-center gap-2">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden>
                      <l.icon className="size-[18px]" />
                    </span>
                    <span className="tabular text-caption font-semibold text-ink-3">Step {i + 1}</span>
                  </span>
                  <p className="mt-3 font-semibold text-ink">{l.title}</p>
                  <p className="mt-1 text-sm text-ink-3">{l.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24" aria-label="Order summary">
          <Card className="p-5 sm:p-6">
            <h2 className="t-h3 text-ink">Summary</h2>
            <CouponField
              className="mt-4"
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
            <PriceSummary className="mt-5" q={q} planName="Plan price" />
            <Button size="lg" block className="mt-6" onClick={go} loading={saving} rightIcon={<ArrowRight />}>
              Continue to pay {formatINR(q.total)}
            </Button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-caption text-ink-3">
              <Lock className="size-3.5" aria-hidden /> Secure payment by Razorpay · UPI, cards, netbanking
            </p>
          </Card>
          <p className="mt-3 flex items-start gap-2 px-1 text-caption text-ink-3">
            <ClipboardCheck className="mt-px size-4 shrink-0" aria-hidden /> You get a GST invoice by email after paying.
          </p>
        </aside>
      </div>
    </div>
  )
}
