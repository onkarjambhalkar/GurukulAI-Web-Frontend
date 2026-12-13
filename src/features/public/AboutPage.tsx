import { Link } from 'react-router'
import { BrainCircuit, Gauge, HeartHandshake, MapPin, ShieldCheck, Smartphone, Sparkles, UserCheck } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { buttonClasses } from '@/components/ui/button'
import { Container, CtaBand, Eyebrow, PageHero, Reveal, SectionHeading } from './parts'

const VALUES = [
  { icon: Gauge, title: 'Honest progress', body: 'No ranks and no percentiles. Each student is measured only against their own target, so every week can be a win.' },
  { icon: UserCheck, title: 'AI drafts, people decide', body: 'The planner is fast, but a mentor approves every plan before a student sees it.' },
  { icon: ShieldCheck, title: 'Checked content', body: 'Answers are checked by computer algebra or by two independent methods. Students can report anything that looks wrong.' },
  { icon: Smartphone, title: 'Works on any phone', body: 'Light pages, low-data video and SMS for the important things.' },
]

const PRINCIPLES = [
  {
    n: '01',
    title: 'Start where the marks are',
    body: 'Each topic gets a priority from two things: how much it is worth in the exam, and how far the student is from mastering it. High weightage plus low mastery comes first.',
  },
  {
    n: '02',
    title: 'Small, reachable steps',
    body: 'Targets move 10 marks at a time: 30 → 40 → 50. A plan holds two or three focus topics, enough for about an hour a day.',
  },
  {
    n: '03',
    title: 'Measure every week',
    body: 'A weekly test in the real exam pattern shows what worked. The next plan reinforces, holds, or moves the target up.',
  },
]

/** About GurukulAI. */
export default function AboutPage() {
  usePageMeta({ title: 'About us' })
  return (
    <>
      <PageHero
        eyebrow="About GurukulAI"
        title="Every student deserves a personal mentor"
        body="Good coaching gives each student a plan, feedback and someone who checks in. Most families in Maharashtra cannot get that one-to-one. GurukulAI brings it to any phone, for the price of a few books."
      />

      <section aria-labelledby="story-title" className="py-16 sm:py-24">
        <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <Eyebrow>Our story</Eyebrow>
            <h2 id="story-title" className="mt-4 font-display text-[30px] font-semibold leading-[38px] tracking-tight text-ink sm:text-[38px] sm:leading-[46px]">
              The name comes from the gurukul, where a teacher knew each student
            </h2>
            <div className="mt-6 space-y-4 text-body-l text-ink-2">
              <p>In a gurukul, the teacher watched each student closely and decided what they should learn next. That personal attention is what most students miss in a crowded class of a hundred.</p>
              <p>
                GurukulAI keeps the idea and adds what software is good at: remembering every answer, spotting the weak topics, and drafting a fresh plan each week. Mentors bring the judgement and the care.
              </p>
            </div>
          </div>
          <Reveal>
            <div className="relative overflow-hidden rounded-[28px] bg-brand-gradient p-8 text-white shadow-raised sm:p-10">
              <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-white/10 blur-2xl" />
              <Sparkles className="size-8 text-gold-300" aria-hidden />
              <p className="relative mt-5 font-display text-2xl font-semibold leading-snug sm:text-3xl">“Study the right thing this week, and the marks follow.”</p>
              <p className="relative mt-4 text-white/75">The idea behind every GurukulAI plan</p>
              <div className="relative mt-8 grid grid-cols-3 gap-3 border-t border-white/15 pt-6">
                {[
                  { v: '3', l: 'Exams' },
                  { v: '11–12', l: 'Classes' },
                  { v: '1', l: 'Plan per week' },
                ].map((s) => (
                  <div key={s.l}>
                    <p className="font-display text-2xl font-bold">{s.v}</p>
                    <p className="text-caption text-white/70">{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      <section aria-labelledby="values-title" className="bg-gray-50/70 py-16 sm:py-24">
        <Container>
          <SectionHeading id="values-title" eyebrow="What we believe" title="Four promises to students and parents" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} delay={i * 70} className="h-full">
                <div className="h-full rounded-card border border-line bg-card p-6 shadow-card">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-primary-600 text-white">
                    <v.icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-semibold text-ink">{v.title}</h3>
                  <p className="mt-2 text-sm text-ink-2">{v.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section aria-labelledby="how-plans-title" className="py-16 sm:py-24">
        <Container>
          <SectionHeading id="how-plans-title" eyebrow={<><BrainCircuit className="size-3.5" aria-hidden /> How plans are made</>} title="Three principles behind every plan" />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.n} delay={i * 80} className="h-full">
                <div className="h-full rounded-card border border-line bg-card p-7 shadow-card">
                  <span className="font-display text-4xl font-bold text-primary-200">{p.n}</span>
                  <h3 className="mt-3 font-display text-xl font-semibold text-ink">{p.title}</h3>
                  <p className="mt-2 text-ink-2">{p.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section aria-label="Where we are" className="pb-4">
        <Container>
          <div className="flex flex-col items-center justify-between gap-6 rounded-[28px] border border-line bg-brand-soft p-8 sm:flex-row sm:p-10">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-card text-primary-700 shadow-card">
                <MapPin className="size-6" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">Made in Pune, for Maharashtra and beyond</h2>
                <p className="mt-1 text-ink-2">Built by a small team of engineers, teachers and mentors.</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-3">
              <Link to="/contact" className={buttonClasses('secondary', 'md')}>
                <HeartHandshake className="size-4" aria-hidden /> Partner with us
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand title="See it for yourself" body="Create a student account in two minutes. Parents join with a link from their child." />
    </>
  )
}
