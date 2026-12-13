import { Link } from 'react-router'
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpenCheck,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  Layers,
  Lightbulb,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  WifiLow,
} from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useCurrentUser, homePathFor } from '@/data/session'
import { EXAM_META } from '@/data/types'
import { buttonClasses } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Container, CtaBand, EXAM_BLURB, EXAM_FOR, EXAM_ICON, EXAM_ORDER, EXAM_SLUG, Eyebrow, FaqAccordion, HeroDecor, Reveal, SectionHeading, SubjectPill, examSubjects, type FaqItem } from './parts'
import { ParentPreview, StudentPreview } from './preview'

/* ------------------------------------------------------------------ content */

const STEPS = [
  { icon: BookOpenCheck, title: 'Learn', body: 'Each chapter in one place: your board textbook, short notes with formulas, and a video lecture.' },
  { icon: Lightbulb, title: 'Practise', body: 'Questions at your level with instant, step-by-step solutions and why a wrong option looks right.' },
  { icon: ClipboardCheck, title: 'Weekly test', body: 'One test per subject on your chosen day, in the real exam pattern, with negative marking.' },
  { icon: RefreshCw, title: 'New plan', body: 'Your result shapes next week’s plan. A mentor checks it before it reaches you.' },
]

const FEATURES = [
  { icon: Target, title: 'Milestones you can reach', body: 'No vague goals. Move from 30 to 40 to 50 marks, one week at a time, with a clear target for every subject.', wide: true },
  { icon: BrainCircuit, title: 'Knows your weak topics', body: 'Every answer updates your mastery of that topic, so practice goes where it earns the most marks.' },
  { icon: UserCheck, title: 'Checked by a mentor', body: 'The AI drafts your weekly plan; a real mentor approves or adjusts it.' },
  { icon: Layers, title: 'Real exam pattern', body: 'Question palette, mark for review, timer and negative marking, just like exam day.' },
  { icon: Lightbulb, title: 'Solutions that teach', body: 'Every answer comes with checked steps, and a note on why the wrong option looked right.' },
  { icon: Gauge, title: 'Only your own target', body: 'No ranks, no percentiles. You are compared with where you were last week.' },
  { icon: WifiLow, title: 'Light on data', body: 'Low-data video mode and notes that load fast on any phone.', wide: true },
]

const WEEK = [
  { d: 'Mon', t: 'New plan arrives', s: 'Approved by your mentor' },
  { d: 'Tue', t: 'Learn and practise', s: 'Focus topic 1' },
  { d: 'Wed', t: 'Learn and practise', s: 'Focus topic 2' },
  { d: 'Thu', t: 'Practise and revise', s: 'Mixed questions' },
  { d: 'Fri', t: 'Chapter test', s: 'Check before the big one' },
  { d: 'Sat', t: 'Light revision', s: 'Notes and formulas' },
  { d: 'Sun', t: 'Weekly tests', s: 'Your result builds next week', test: true },
]

const FAQ: FaqItem[] = [
  { q: 'Who is GurukulAI for?', a: 'Students of Class 11 and 12 preparing for JEE Main, NEET-UG or MHT-CET. Parents get their own view of progress.' },
  {
    q: 'How is the study plan made?',
    a: 'After each weekly test, our planner looks at the topics you lost marks on and how much each is worth in the exam. It drafts a plan for the next week, and a mentor checks it before you see it.',
  },
  { q: 'Which books does it follow?', a: 'NCERT for JEE and NEET. For MHT-CET, the Maharashtra State Board books for your group (PCM or PCB).' },
  { q: 'Can I choose my test day?', a: 'Yes. Pick any day of the week when you join. Weekly tests open on that day and your plan is built around it. You can change it later in Settings.' },
  {
    q: 'What does my parent see?',
    a: (
      <>
        <p>Daily study time, test scores and changes, the current target and plan, and the subscription. They cannot see individual answers.</p>
        <p>
          More on the <Link to="/parents">For parents</Link> page.
        </p>
      </>
    ),
  },
  {
    q: 'How much does it cost?',
    a: (
      <p>
        One plan per exam, paid once. See <Link to="/pricing">Pricing</Link>. If you are not happy, the <Link to="/refunds">refund policy</Link> explains your options.
      </p>
    ),
  },
]

/* ------------------------------------------------------------------ page */

/** SH-01 Landing. */
export default function LandingPage() {
  usePageMeta({ title: 'A personal mentor for JEE, NEET and CET' })
  return (
    <>
      <Hero />
      <ProofStrip />
      <HowItWorks />
      <Exams />
      <Features />
      <Week />
      <Parents />
      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24 py-16 sm:py-24">
        <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <SectionHeading align="left" eyebrow="FAQ" id="faq-title" title="Questions families ask" body="Still unsure? Write to us from the Contact page and we reply within a working day." />
            <Link to="/contact" className={buttonClasses('secondary', 'md', 'mt-6')}>
              Contact us
            </Link>
          </div>
          <Reveal>
            <FaqAccordion items={FAQ} defaultOpen={0} />
          </Reveal>
        </Container>
      </section>
      <CtaBand title="Start this week. See the difference by Sunday." body="Create your account, pick your exam and test day, and get a starter plan in minutes." />
    </>
  )
}

/* ------------------------------------------------------------------ hero */

function Hero() {
  const user = useCurrentUser()
  return (
    <section className="relative -mt-16 overflow-hidden bg-brand-soft pt-16 lg:-mt-[72px] lg:pt-[72px]">
      <HeroDecor />
      <Container className="relative grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-10 lg:py-24">
        <div className="motion-safe:animate-slide-up">
          <Eyebrow>Class 11 and 12 · JEE · NEET · MHT-CET</Eyebrow>
          <h1 className="mt-5 font-display text-[40px] font-bold leading-[46px] tracking-tight text-ink sm:text-[54px] sm:leading-[60px] lg:text-[60px] lg:leading-[66px]">
            A personal mentor for{' '}
            <span className="bg-gradient-to-r from-primary-700 via-primary-600 to-[#b14dff] bg-clip-text text-transparent">JEE, NEET and CET</span>
          </h1>
          <p className="mt-6 max-w-xl text-body-l text-ink-2 sm:text-lg">
            Learn each chapter, practise where you are weak, take a weekly test in the real exam pattern, and get a new plan every week, checked by a mentor.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link to={homePathFor(user.role)} className={buttonClasses('primary', 'lg')}>
                Go to dashboard <ArrowRight aria-hidden />
              </Link>
            ) : (
              <>
                <Link to="/register" className={buttonClasses('primary', 'lg')}>
                  Create free account <ArrowRight aria-hidden />
                </Link>
                <Link to="/pricing" className={buttonClasses('secondary', 'lg')}>
                  See plans
                </Link>
              </>
            )}
          </div>
          {!user && (
            <p className="mt-4 text-sm text-ink-3">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-primary-700 hover:underline">
                Log in
              </Link>
            </p>
          )}
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-ink-2">
            {['Real exam pattern', 'Mentor-checked plans', 'Progress for parents'].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-success" aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="motion-safe:animate-slide-up [animation-delay:120ms] [animation-fill-mode:both]">
          <StudentPreview />
        </div>
      </Container>
    </section>
  )
}

function ProofStrip() {
  const items = [
    { v: '3', l: 'Entrance exams', s: 'JEE Main, NEET-UG, MHT-CET' },
    { v: '4', l: 'Subjects', s: 'Physics, Chemistry, Maths, Biology' },
    { v: '1', l: 'Test day a week', s: 'Chosen by you' },
    { v: '0', l: 'Ranks or percentiles', s: 'Only your own target' },
  ]
  return (
    <section aria-label="GurukulAI at a glance" className="border-y border-line bg-card">
      <Container>
        <dl className="grid grid-cols-2 divide-line py-6 sm:py-8 lg:grid-cols-4 lg:divide-x">
          {items.map((i) => (
            <div key={i.l} className="px-2 py-3 text-center lg:px-6">
              <dt className="sr-only">{i.l}</dt>
              <dd>
                <span className="block font-display text-4xl font-bold text-primary-700">{i.v}</span>
                <span className="mt-1 block font-semibold text-ink">{i.l}</span>
                <span className="block text-caption text-ink-3">{i.s}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ how it works */

function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-24 py-16 sm:py-24">
      <Container>
        <SectionHeading id="how-title" eyebrow="How it works" title="One simple loop, every week" body="Four steps that repeat until exam day. Each week builds on what the last test showed." />
        <ol className="relative mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          <div aria-hidden className="absolute left-[12%] right-[12%] top-9 hidden h-0.5 bg-gradient-to-r from-primary-200 via-primary-400 to-gold-300 lg:block" />
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Reveal delay={i * 90} className="relative h-full">
                <div className="relative h-full rounded-card border border-line bg-card p-6 shadow-card transition-shadow hover:shadow-raised">
                  <div className="flex items-center gap-3">
                    <span className="relative z-10 flex size-12 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-raised">
                      <s.icon className="size-6" aria-hidden />
                    </span>
                    <span className="font-display text-sm font-semibold text-ink-3">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-ink">{s.title}</h3>
                  <p className="mt-2 text-ink-2">{s.body}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ exams */

function Exams() {
  return (
    <section id="exams" aria-labelledby="exams-title" className="scroll-mt-24 bg-gray-50/70 py-16 sm:py-24">
      <Container>
        <SectionHeading id="exams-title" eyebrow="Exams" title="Built for the exam you are taking" body="The syllabus, books and test pattern change with your exam. So does your plan." />
        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {EXAM_ORDER.map((e, i) => {
            const Icon = EXAM_ICON[e]
            return (
              <Reveal key={e} delay={i * 90} className="h-full">
                <Link
                  to={`/exams/${EXAM_SLUG[e]}`}
                  className="group flex h-full flex-col rounded-card border border-line bg-card p-6 shadow-card transition-[box-shadow,transform,border-color] hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-raised"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 transition-colors group-hover:bg-primary-600 group-hover:text-white">
                      <Icon className="size-6" aria-hidden />
                    </span>
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-caption font-semibold text-ink-2">{EXAM_FOR[e]}</span>
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold text-ink">{EXAM_META[e].name}</h3>
                  <p className="text-sm text-ink-3">{EXAM_META[e].long}</p>
                  <p className="mt-3 flex-1 text-ink-2">{EXAM_BLURB[e]}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {examSubjects(e).map((s) => (
                      <SubjectPill key={s} subject={s} />
                    ))}
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1 font-semibold text-primary-700">
                    Explore {EXAM_META[e].name} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </span>
                </Link>
              </Reveal>
            )
          })}
        </div>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ features */

function Features() {
  return (
    <section aria-labelledby="features-title" className="py-16 sm:py-24">
      <Container>
        <SectionHeading id="features-title" eyebrow="Why it works" title="Every minute goes where the marks are" body="Most students study harder. GurukulAI helps you study the right things." />
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 80} className={cn('h-full', f.wide && 'lg:col-span-2')}>
              <div className={cn('relative h-full overflow-hidden rounded-card border border-line p-6 shadow-card sm:p-7', f.wide ? 'bg-brand-soft' : 'bg-card')}>
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-600 text-white">
                  <f.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 font-display text-xl font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 max-w-md text-ink-2">{f.body}</p>
                {f.wide && i === 0 && (
                  <div aria-hidden className="mt-6 flex items-center gap-2 sm:absolute sm:bottom-7 sm:right-7 sm:mt-0">
                    {[30, 40, 50, 60].map((n, k) => (
                      <span key={n} className={cn('tabular flex size-11 items-center justify-center rounded-full border-2 text-sm font-bold', k < 2 ? 'border-success bg-success text-white' : k === 2 ? 'border-primary-600 bg-primary-600 text-white ring-4 ring-primary-600/15' : 'border-line-strong bg-card text-ink-3')}>
                        {n}
                      </span>
                    ))}
                  </div>
                )}
                {f.wide && i !== 0 && (
                  <div aria-hidden className="mt-6 flex items-center gap-3 sm:absolute sm:bottom-7 sm:right-7 sm:mt-0">
                    <MonitorSmartphone className="size-10 text-primary-300" />
                    <BarChart3 className="size-10 text-gold-500" />
                    <BellRing className="size-10 text-primary-400" />
                  </div>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ a week */

function Week() {
  return (
    <section aria-labelledby="week-title" className="relative overflow-hidden bg-navy-950 py-16 text-white sm:py-24">
      <div aria-hidden className="pointer-events-none absolute -left-40 top-0 size-[520px] rounded-full bg-primary-600/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-40 bottom-0 size-[420px] rounded-full bg-gold-500/15 blur-3xl" />
      <Container className="relative">
        <SectionHeading onDark id="week-title" eyebrow="A week with GurukulAI" title="Small daily steps. One clear test." body="An example week for a student whose test day is Sunday. About an hour a day is enough to start." />
        <ol className="mt-12 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {WEEK.map((w, i) => (
            <li key={w.d}>
              <Reveal delay={i * 60} className="h-full">
                <div className={cn('flex h-full flex-col rounded-2xl p-4 ring-1', w.test ? 'bg-gold-500 text-navy-950 ring-gold-300' : 'bg-white/[0.06] ring-white/10')}>
                  <span className={cn('font-display text-sm font-bold uppercase tracking-wider', w.test ? 'text-navy-950/70' : 'text-gold-300')}>{w.d}</span>
                  <span className="mt-3 font-semibold leading-snug">{w.t}</span>
                  <span className={cn('mt-1 text-caption', w.test ? 'text-navy-950/75' : 'text-white/60')}>{w.s}</span>
                  {w.test && <CalendarDays className="mt-auto size-5 pt-0" aria-hidden />}
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ parents */

function Parents() {
  return (
    <section aria-labelledby="parents-title" className="py-16 sm:py-24">
      <Container>
        <div className="grid items-center gap-12 overflow-hidden rounded-[32px] bg-brand-soft p-6 ring-1 ring-line sm:p-10 lg:grid-cols-2 lg:p-14">
          <div>
            <Eyebrow>
              <Users className="size-3.5" aria-hidden /> For parents
            </Eyebrow>
            <h2 id="parents-title" className="mt-4 font-display text-[30px] font-semibold leading-[38px] tracking-tight text-ink sm:text-[38px] sm:leading-[46px]">
              Know how your child is doing, without asking every day
            </h2>
            <ul className="mt-6 space-y-3">
              {[
                'Daily study time and the days they were active',
                'Every weekly test score, and whether it went up',
                'The current target and this week’s plan',
                'A one-page report every week by SMS or email',
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 text-ink-2">
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden /> {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/parents" className={buttonClasses('primary', 'lg')}>
                How it works for parents
              </Link>
              <Link to="/login?tab=parent" className={buttonClasses('secondary', 'lg')}>
                Parent login
              </Link>
            </div>
          </div>
          <Reveal>
            <ParentPreview />
          </Reveal>
        </div>
      </Container>
    </section>
  )
}
