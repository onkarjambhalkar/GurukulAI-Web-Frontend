import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Accordion as AC } from 'radix-ui'
import { ArrowRight, Atom, ChevronDown, Landmark, Stethoscope, type LucideIcon } from 'lucide-react'
import { buttonClasses } from '@/components/ui/button'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { useCurrentUser, homePathFor } from '@/data/session'
import type { DBUser } from '@/data/seed/core'
import { EXAM_META, SUBJECT_NAME, type ExamId, type PricingPlan, type SubjectId } from '@/data/types'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ layout */

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8', className)}>{children}</div>
}

/**
 * Fades and lifts content in when it scrolls into view. Shows at once when the person
 * prefers reduced motion or the browser has no IntersectionObserver.
 */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true)
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div
      ref={ref}
      style={shown && delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn('transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]', shown ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0', className)}
    >
      {children}
    </div>
  )
}

export function Eyebrow({ children, className, onDark }: { children: ReactNode; className?: string; onDark?: boolean }) {
  return (
    <p
      className={cn(
        'inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption font-semibold uppercase tracking-[0.12em]',
        onDark ? 'bg-white/10 text-gold-300 ring-1 ring-white/15' : 'bg-primary-50 text-primary-700 ring-1 ring-primary-100',
        className,
      )}
    >
      {children}
    </p>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = 'center',
  onDark,
  className,
  id,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  body?: ReactNode
  align?: 'center' | 'left'
  onDark?: boolean
  className?: string
  id?: string
}) {
  return (
    <div className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl', className)}>
      {eyebrow && <Eyebrow onDark={onDark}>{eyebrow}</Eyebrow>}
      <h2 id={id} className={cn('mt-4 font-display text-[30px] font-semibold leading-[38px] tracking-tight sm:text-[38px] sm:leading-[46px]', onDark ? 'text-white' : 'text-ink')}>
        {title}
      </h2>
      {body && <p className={cn('mt-4 text-body-l', onDark ? 'text-white/75' : 'text-ink-2')}>{body}</p>}
    </div>
  )
}

/** Soft violet-to-gold wash with a faint dot grid; sits behind heroes. */
export function HeroDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(var(--color-primary-200)_1px,transparent_1px)] [background-size:22px_22px] opacity-70 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black_20%,transparent_75%)]" />
      <div className="absolute -top-40 right-[-12%] size-[560px] rounded-full bg-primary-200/45 blur-3xl" />
      <div className="absolute -bottom-40 left-[-12%] size-[460px] rounded-full bg-gold-100/80 blur-3xl" />
    </div>
  )
}

/** Hero for inner public pages. Slides under the transparent sticky header so the wash reaches the top. */
export function PageHero({
  eyebrow,
  title,
  body,
  actions,
  aside,
  children,
  className,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  body?: ReactNode
  actions?: ReactNode
  aside?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <section className={cn('relative -mt-16 bg-brand-soft pt-16 lg:-mt-[72px] lg:pt-[72px]', className)}>
      <HeroDecor />
      <Container className={cn('relative py-12 sm:py-16 lg:py-20', aside && 'grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14')}>
        <div className="animate-slide-up">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className="mt-5 font-display text-[36px] font-semibold leading-[44px] tracking-tight text-ink sm:text-[46px] sm:leading-[54px] lg:text-[52px] lg:leading-[60px]">{title}</h1>
          {body && <p className="mt-5 max-w-2xl text-body-l text-ink-2">{body}</p>}
          {actions && <div className="mt-8 flex flex-wrap gap-3">{actions}</div>}
          {children}
        </div>
        {aside && <div className="min-w-0 animate-slide-up [animation-delay:120ms] [animation-fill-mode:both]">{aside}</div>}
      </Container>
    </section>
  )
}

/** Gradient call-to-action band at the bottom of public pages. */
export function CtaBand({ title, body, className }: { title: ReactNode; body?: ReactNode; className?: string }) {
  const user = useCurrentUser()
  return (
    <section className={cn('py-16 sm:py-20', className)}>
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] bg-brand-gradient px-6 py-12 text-center text-white shadow-raised sm:px-12 sm:py-16">
            <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-white/10 blur-2xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-32 left-10 size-80 rounded-full bg-gold-500/25 blur-3xl" />
            <h2 className="relative mx-auto max-w-2xl font-display text-[30px] font-semibold leading-[38px] tracking-tight sm:text-[40px] sm:leading-[48px]">{title}</h2>
            {body && <p className="relative mx-auto mt-4 max-w-xl text-body-l text-white/80">{body}</p>}
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              {user ? (
                <Link to={homePathFor(user.role)} className={cn(buttonClasses('primary', 'lg'), 'bg-gold-500 text-navy-950 shadow-none hover:bg-gold-300')}>
                  Go to dashboard <ArrowRight aria-hidden />
                </Link>
              ) : (
                <>
                  <Link to="/register" className={cn(buttonClasses('primary', 'lg'), 'bg-gold-500 text-navy-950 shadow-none hover:bg-gold-300')}>
                    Create your account <ArrowRight aria-hidden />
                  </Link>
                  <Link to="/pricing" className={cn(buttonClasses('ghost', 'lg'), 'text-white ring-1 ring-white/30 hover:bg-white/10')}>
                    See plans
                  </Link>
                </>
              )}
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ FAQ */

export interface FaqItem {
  q: string
  a: ReactNode
}

/** Accessible accordion (Radix): one open at a time, arrow keys move between questions. */
export function FaqAccordion({ items, className, defaultOpen }: { items: FaqItem[]; className?: string; defaultOpen?: number }) {
  return (
    <AC.Root
      type="single"
      collapsible
      defaultValue={defaultOpen != null && items[defaultOpen] ? items[defaultOpen].q : undefined}
      className={cn('divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-card', className)}
    >
      {items.map((it) => (
        <AC.Item key={it.q} value={it.q} className="group">
          <AC.Header className="font-sans">
            <AC.Trigger className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-semibold text-ink transition-colors hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-offset-[-2px] data-[state=open]:text-primary-700 sm:px-6">
              {it.q}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-ink-2 transition-[transform,background-color] duration-200 group-data-[state=open]:rotate-180 group-data-[state=open]:bg-primary-50 group-data-[state=open]:text-primary-700">
                <ChevronDown className="size-4" aria-hidden />
              </span>
            </AC.Trigger>
          </AC.Header>
          <AC.Content className="px-5 pb-5 text-ink-2 data-[state=open]:animate-fade-in sm:px-6 [&_a]:font-semibold [&_a]:text-primary-700 [&_a:hover]:underline [&_p+p]:mt-2">
            {typeof it.a === 'string' ? <p>{it.a}</p> : it.a}
          </AC.Content>
        </AC.Item>
      ))}
    </AC.Root>
  )
}

/* ------------------------------------------------------------------ exams */

export const EXAM_SLUG: Record<ExamId, string> = { JEE: 'jee', NEET: 'neet', CET: 'cet' }
export const EXAM_FROM_SLUG: Record<string, ExamId> = { jee: 'JEE', neet: 'NEET', cet: 'CET' }
export const EXAM_ORDER: ExamId[] = ['JEE', 'NEET', 'CET']
export const EXAM_ICON: Record<ExamId, LucideIcon> = { JEE: Atom, NEET: Stethoscope, CET: Landmark }

export const EXAM_FOR: Record<ExamId, string> = {
  JEE: 'Engineering entrance',
  NEET: 'Medical entrance',
  CET: 'Maharashtra state entrance',
}

export const EXAM_BLURB: Record<ExamId, string> = {
  JEE: 'Physics, Chemistry and Maths from the NCERT books, tested every week in the JEE Main pattern.',
  NEET: 'Physics, Chemistry and Biology from the NCERT books, tested every week in the NEET-UG pattern.',
  CET: 'Maharashtra Board books for PCM or PCB, tested every week in the MHT-CET pattern.',
}

/** Every subject a learner of this exam can take (CET lists both groups). */
export function examSubjects(exam: ExamId): SubjectId[] {
  if (exam === 'JEE') return ['physics', 'chemistry', 'maths']
  if (exam === 'NEET') return ['physics', 'chemistry', 'biology']
  return ['physics', 'chemistry', 'maths', 'biology']
}

export function SubjectPill({ subject, onDark, className }: { subject: SubjectId; onDark?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold',
        onDark ? 'bg-white/10 text-white ring-1 ring-white/15' : 'border border-line bg-card text-ink-2',
        className,
      )}
    >
      <span className="size-2 rounded-full" style={{ background: SUBJECT_COLOR[subject] }} aria-hidden />
      {SUBJECT_NAME[subject]}
    </span>
  )
}

export function validityText(p: PricingPlan) {
  return p.validity === 'one_year' ? '1 year from the day you pay' : `Until your ${EXAM_META[p.exam].name} exam date`
}

/** Where "Choose plan" leads: register (logged out), the student's subscription page, or the role's home. */
export function choosePlanHref(user: DBUser | null, exam: ExamId) {
  if (!user) return `/register?exam=${exam}`
  if (user.role === 'student') return '/billing'
  return homePathFor(user.role)
}

export function choosePlanLabel(user: DBUser | null) {
  if (!user) return 'Choose plan'
  if (user.role === 'student') return 'Go to my subscription'
  return 'Go to dashboard'
}

/** Logged-in visitors get one button home instead of register and login. */
export function PrimaryActions({ secondary }: { secondary?: { to: string; label: string } }) {
  const user = useCurrentUser()
  return (
    <>
      {user ? (
        <Link to={homePathFor(user.role)} className={buttonClasses('primary', 'lg')}>
          Go to dashboard <ArrowRight aria-hidden />
        </Link>
      ) : (
        <Link to="/register" className={buttonClasses('primary', 'lg')}>
          Start learning <ArrowRight aria-hidden />
        </Link>
      )}
      {secondary && (
        <Link to={secondary.to} className={buttonClasses('secondary', 'lg')}>
          {secondary.label}
        </Link>
      )}
    </>
  )
}
