import { Link, useSearchParams } from 'react-router'
import { BadgeIndianRupee, BookOpen, Check, ClipboardCheck, CreditCard, FileText, Lock, PlayCircle, RotateCcw, ShieldCheck, Ticket, UserCheck, Users } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import { useCurrentUser } from '@/data/session'
import { EXAM_META, type ExamId } from '@/data/types'
import { buttonClasses } from '@/components/ui/button'
import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { choosePlanHref, choosePlanLabel, Container, CtaBand, EXAM_FOR, EXAM_ICON, EXAM_ORDER, EXAM_SLUG, FaqAccordion, PageHero, Reveal, SectionHeading, SubjectPill, examSubjects, validityText, type FaqItem } from './parts'

const INCLUDED = [
  { icon: BookOpen, title: 'Every chapter', body: 'Textbook, short notes and formulas for your board.' },
  { icon: PlayCircle, title: 'Video lectures', body: 'One per chapter, with a low-data mode.' },
  { icon: FileText, title: 'Unlimited practice', body: 'Instant, step-by-step solutions.' },
  { icon: ClipboardCheck, title: 'Weekly tests', body: 'Each subject plus a combined test.' },
  { icon: UserCheck, title: 'Mentor-checked plan', body: 'A new plan after every weekly test.' },
  { icon: Users, title: 'Parent view', body: 'Progress, results and a weekly report.' },
]

const FAQ: FaqItem[] = [
  { q: 'How do I pay?', a: 'Through Razorpay: UPI, debit or credit card, or netbanking. You get an invoice with GST details right after paying.' },
  { q: 'Can my parent pay instead?', a: 'Yes. Your parent can pay from their own GurukulAI login, under Subscription. The plan is added to your account straight away.' },
  { q: 'When does my plan end?', a: 'JEE and NEET plans run for one year from the day you pay. The MHT-CET plan runs until the MHT-CET exam date. We remind you 7 days before it ends.' },
  { q: 'What happens when it ends?', a: 'Your scores, progress and plans stay saved. Study pages and new tests lock until you renew, and you can renew any time from Subscription.' },
  { q: 'Do you have coupons?', a: 'Sometimes, for schools and coaching partners. Enter the code at checkout; the discount shows before you pay.' },
  {
    q: 'Can I get a refund?',
    a: (
      <p>
        Yes, within the period and conditions in our <Link to="/refunds">refund policy</Link>.
      </p>
    ),
  },
]

/** SH-02 Pricing: one plan card per exam. */
export default function PricingPage() {
  usePageMeta({ title: 'Pricing' })
  const user = useCurrentUser()
  const [params] = useSearchParams()
  const plans = useDb((d) => d.pricingPlans.filter((p) => p.active && !p.archived))
  const selected = (params.get('exam')?.toUpperCase() as ExamId | undefined) ?? null
  const ordered = EXAM_ORDER.map((e) => plans.find((p) => p.exam === e)).filter((p): p is (typeof plans)[number] => !!p)

  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title={
          <>
            One plan per exam.
            <br className="hidden sm:block" /> Everything included.
          </>
        }
        body="Pay once. No monthly fees and no paid extras. Prices include GST."
      />

      <section aria-label="Plans" className="relative -mt-6 pb-16 sm:pb-20">
        <Container>
          <div className="grid gap-5 lg:grid-cols-3">
            {ordered.map((p, i) => {
              const Icon = EXAM_ICON[p.exam]
              const isSel = selected === p.exam
              return (
                <Reveal key={p.id} delay={i * 80} className="h-full">
                  <article
                    aria-labelledby={`plan-${p.id}`}
                    className={cn(
                      'relative flex h-full flex-col rounded-[28px] border-2 bg-card p-6 shadow-card transition-[border-color,box-shadow] sm:p-7',
                      isSel ? 'border-primary-600 shadow-raised ring-4 ring-primary-600/10' : 'border-line hover:border-primary-200',
                    )}
                  >
                    {isSel && (
                      <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-primary-600 px-3 py-1 text-caption font-semibold text-white shadow-card">
                        <Check className="size-3.5" aria-hidden /> Your exam
                      </span>
                    )}
                    <div className="flex items-center gap-3">
                      <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700">
                        <Icon className="size-6" aria-hidden />
                      </span>
                      <div>
                        <h2 id={`plan-${p.id}`} className="font-display text-xl font-semibold text-ink">
                          {EXAM_META[p.exam].name}
                        </h2>
                        <p className="text-caption text-ink-3">{EXAM_FOR[p.exam]}</p>
                      </div>
                    </div>
                    <div className="mt-6 flex items-end gap-2">
                      <p className="tabular font-display text-5xl font-bold tracking-tight text-ink">{formatINR(p.price)}</p>
                      <p className="pb-1.5 text-sm text-ink-3">one time</p>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-primary-700">{validityText(p)}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {examSubjects(p.exam).map((s) => (
                        <SubjectPill key={s} subject={s} />
                      ))}
                    </div>
                    <ul className="mt-6 flex-1 space-y-3 border-t border-line pt-6">
                      {p.includes.map((inc) => (
                        <li key={inc} className="flex items-start gap-2.5 text-sm text-ink-2">
                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success-text">
                            <Check className="size-3.5" aria-hidden />
                          </span>
                          {inc}
                        </li>
                      ))}
                    </ul>
                    <Link
                      to={choosePlanHref(user, p.exam)}
                      className={buttonClasses(isSel || (!selected && i === 0) ? 'primary' : 'secondary', 'lg', 'mt-7 w-full')}
                    >
                      {choosePlanLabel(user)}
                    </Link>
                    <Link to={`/exams/${EXAM_SLUG[p.exam]}`} className="mt-3 text-center text-sm font-semibold text-primary-700 hover:underline">
                      What is covered for {EXAM_META[p.exam].name}
                    </Link>
                  </article>
                </Reveal>
              )
            })}
          </div>

          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-ink-2">
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-success" aria-hidden /> Secure payment by Razorpay
            </li>
            <li className="flex items-center gap-2">
              <CreditCard className="size-4 text-primary-600" aria-hidden /> UPI, cards and netbanking
            </li>
            <li className="flex items-center gap-2">
              <BadgeIndianRupee className="size-4 text-gold-700" aria-hidden /> GST invoice with every payment
            </li>
            <li className="flex items-center gap-2">
              <Ticket className="size-4 text-primary-600" aria-hidden /> Coupons applied at checkout
            </li>
          </ul>
        </Container>
      </section>

      <section aria-labelledby="included-title" className="bg-gray-50/70 py-16 sm:py-24">
        <Container>
          <SectionHeading id="included-title" eyebrow="In every plan" title="Nothing is locked behind another payment" />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {INCLUDED.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 70}>
                <div className="flex h-full items-start gap-4 rounded-card border border-line bg-card p-5 shadow-card">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white">
                    <f.icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold text-ink">{f.title}</h3>
                    <p className="mt-0.5 text-sm text-ink-2">{f.body}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
          <div className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-card bg-card p-5 ring-1 ring-line">
              <Lock className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden />
              <p className="text-sm text-ink-2">
                <strong className="text-ink">When a plan ends</strong>, your scores and progress stay saved. Renew to unlock study pages and tests again.
              </p>
            </div>
            <div className="flex items-start gap-3 rounded-card bg-card p-5 ring-1 ring-line">
              <RotateCcw className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden />
              <p className="text-sm text-ink-2">
                <strong className="text-ink">Renewing early</strong> adds the new period to the end of your current one, so you never lose days.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section aria-labelledby="pfaq-title" className="py-16 sm:py-24">
        <Container className="max-w-3xl">
          <SectionHeading id="pfaq-title" eyebrow="Payments" title="Questions about paying" />
          <FaqAccordion items={FAQ} className="mt-10" />
        </Container>
      </section>

      <CtaBand title="Ready when you are" body="Create your account first. You choose and pay for your plan in the next step." className="pt-0" />
    </>
  )
}
