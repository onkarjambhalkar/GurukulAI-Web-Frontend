import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowRight, BookMarked, CalendarClock, CheckCircle2, Clock, ListChecks, MinusCircle, PlusCircle, Timer } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import { useCurrentUser, homePathFor } from '@/data/session'
import { EXAM_META, SUBJECT_NAME, type ExamId, type SubjectId } from '@/data/types'
import { buttonClasses } from '@/components/ui/button'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatINR, formatMinutes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Container, CtaBand, EXAM_BLURB, EXAM_FOR, EXAM_FROM_SLUG, EXAM_ICON, EXAM_ORDER, EXAM_SLUG, FaqAccordion, PageHero, Reveal, SectionHeading, SubjectPill, examSubjects, validityText, type FaqItem } from './parts'

const FAQ: Record<ExamId, FaqItem[]> = {
  JEE: [
    { q: 'Does it cover JEE Advanced?', a: 'Version 1 follows JEE Main: the NCERT syllabus and the JEE Main pattern. Strong JEE Main preparation is the base for Advanced too.' },
    { q: 'Are numerical-value questions included?', a: 'Yes. Every weekly Maths, Physics and Chemistry test has a numerical section answered with an on-screen keypad, like the real exam.' },
    { q: 'I am in Class 11. Can I start?', a: 'Yes. Your plan starts with Class 11 chapters and moves to Class 12 as you go.' },
  ],
  NEET: [
    { q: 'Is Biology split into Botany and Zoology?', a: 'Chapters are grouped the NCERT way. Weekly Biology tests mix both, like the NEET paper.' },
    { q: 'How is negative marking handled?', a: 'Each wrong answer costs one mark, exactly as in NEET-UG. Your result shows how many marks skipping would have saved.' },
    { q: 'I am in Class 11. Can I start?', a: 'Yes. Your plan starts with Class 11 chapters and moves to Class 12 as you go.' },
  ],
  CET: [
    { q: 'Which books does it follow?', a: 'The Maharashtra State Board (HSC) books for your group. Notes and questions follow the MHT-CET syllabus.' },
    { q: 'Can I take PCB and PCM?', a: 'Pick one group when you join. If you change your mind, write to support and we move your account.' },
    { q: 'Is there negative marking?', a: 'No. MHT-CET has no negative marking, so your weekly tests do not either. Every question is worth attempting.' },
  ],
}

/** Public exam page: /exams/jee, /exams/neet, /exams/cet. */
export default function ExamPage() {
  const { exam: slug = '' } = useParams()
  const exam = EXAM_FROM_SLUG[slug.toLowerCase()]
  usePageMeta({ title: exam ? `${EXAM_META[exam].name} preparation` : 'Exams' })
  const user = useCurrentUser()
  const data = useDb(
    (d) => {
      if (!exam) return null
      const pattern = d.examPatterns.find((p) => p.exam === exam)!
      const plan = d.pricingPlans.find((p) => p.exam === exam && p.active)
      const chapters = d.chapters.filter((c) => c.exams.includes(exam))
      const bySubject = examSubjects(exam).map((s) => {
        const list = chapters.filter((c) => c.subject === s)
        return {
          subject: s,
          c11: list.filter((c) => c.classLevel === 11).length,
          c12: list.filter((c) => c.classLevel === 12).length,
          topics: list.reduce((n, c) => n + c.topics.length, 0),
          top: [...list].sort((a, b) => b.weightage - a.weightage).slice(0, 4),
        }
      })
      return { pattern, plan, bySubject }
    },
    [exam],
  )

  if (!exam || !data) return <Navigate to="/#exams" replace />
  const meta = EXAM_META[exam]
  const Icon = EXAM_ICON[exam]
  const { pattern, plan } = data
  const perSubject = pattern.perSubject

  return (
    <>
      <PageHero
        eyebrow={
          <>
            <Icon className="size-3.5" aria-hidden /> {EXAM_FOR[exam]}
          </>
        }
        title={
          <>
            Prepare for {meta.name},<br className="hidden sm:block" /> one week at a time
          </>
        }
        body={`${EXAM_BLURB[exam]} A new plan every week, built from your own results.`}
        actions={
          user ? (
            <Link to={homePathFor(user.role)} className={buttonClasses('primary', 'lg')}>
              Go to dashboard <ArrowRight aria-hidden />
            </Link>
          ) : (
            <>
              <Link to={`/register?exam=${exam}`} className={buttonClasses('primary', 'lg')}>
                Start {meta.name} prep <ArrowRight aria-hidden />
              </Link>
              <Link to={`/pricing?exam=${EXAM_SLUG[exam]}`} className={buttonClasses('secondary', 'lg')}>
                {plan ? `${formatINR(plan.price)} · See plan` : 'See plans'}
              </Link>
            </>
          )
        }
        aside={
          <div className="rounded-[28px] border border-line bg-card/90 p-6 shadow-raised backdrop-blur sm:p-7">
            <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Your weekly test</p>
            <p className="mt-1 font-display text-xl font-semibold text-ink">{meta.long}</p>
            <dl className="mt-5 grid grid-cols-2 gap-3">
              <Fact icon={<ListChecks />} label="Per subject" value={`${perSubject.questions} questions`} note={perSubject.numerical ? `${perSubject.mcq} MCQ · ${perSubject.numerical} numerical` : 'All MCQ'} />
              <Fact icon={<Timer />} label="Time" value={`${perSubject.durationMin} min`} note={`Combined: ${formatMinutes(pattern.combined.durationMin)}`} />
              <Fact icon={<PlusCircle />} label="Correct" value={`+${pattern.marking.correct}`} note="marks" good />
              <Fact icon={<MinusCircle />} label="Wrong" value={pattern.marking.wrong ? `−${Math.abs(pattern.marking.wrong)}` : '0'} note={pattern.marking.wrong ? 'negative marking' : 'no negative marking'} bad={!!pattern.marking.wrong} />
            </dl>
            <p className="mt-5 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-sm text-ink-2">
              <BookMarked className="size-4 shrink-0 text-primary-600" aria-hidden /> Follows the {meta.board === 'NCERT' ? 'NCERT books' : 'Maharashtra State Board books'}
            </p>
          </div>
        }
      >
        <div className="mt-6 flex flex-wrap gap-1.5">
          {examSubjects(exam).map((s) => (
            <SubjectPill key={s} subject={s} />
          ))}
        </div>
      </PageHero>

      <section aria-labelledby="syl-title" className="py-16 sm:py-24">
        <Container>
          <SectionHeading id="syl-title" eyebrow="Syllabus" title={`What you study for ${meta.name}`} body="Chapters from Class 11 and Class 12. Your plan picks the chapters worth the most marks for you first." />
          <div className={cn('mt-12 grid gap-5', data.bySubject.length === 4 ? 'md:grid-cols-2' : 'md:grid-cols-3')}>
            {data.bySubject.map((s, i) => (
              <Reveal key={s.subject} delay={i * 80} className="h-full">
                <SubjectCard s={s} exam={exam} />
              </Reveal>
            ))}
          </div>
          {exam === 'CET' && <p className="mt-6 text-center text-sm text-ink-3">MHT-CET students choose PCM (with Maths) or PCB (with Biology) when they join.</p>}
        </Container>
      </section>

      <section aria-labelledby="loop-title" className="bg-gray-50/70 py-16 sm:py-24">
        <Container className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
          <SectionHeading className="lg:sticky lg:top-28" align="left" id="loop-title" eyebrow="Every week" title="How your week works" body="Choose a test day when you join. Everything else is arranged around it." />
          <ol className="space-y-4">
            {[
              { icon: CalendarClock, t: 'Monday: a new plan', b: 'Two or three focus topics, picked from your last test and their exam weightage. A mentor checks it first.' },
              { icon: Clock, t: 'Through the week: learn and practise', b: 'About an hour a day: read, watch, then practise until the topic turns from Weak to Good.' },
              { icon: ListChecks, t: 'Test day: one test per subject', b: `${perSubject.questions} questions in ${perSubject.durationMin} minutes each, plus a combined test in the full ${meta.name} pattern.` },
              { icon: CheckCircle2, t: 'Right after: your result', b: 'Score, time, and how each topic moved. Then the next plan is drafted.' },
            ].map((x, i) => (
              <li key={x.t}>
                <Reveal delay={i * 70}>
                  <div className="flex gap-4 rounded-card border border-line bg-card p-5 shadow-card">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                      <x.icon className="size-5" aria-hidden />
                    </span>
                    <div>
                      <h3 className="font-semibold text-ink">{x.t}</h3>
                      <p className="mt-0.5 text-sm text-ink-2">{x.b}</p>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="efaq-title" className="py-16 sm:py-24">
        <Container className="max-w-3xl">
          <SectionHeading id="efaq-title" eyebrow="FAQ" title={`${meta.name} questions`} />
          <FaqAccordion items={FAQ[exam]} className="mt-10" />
          {plan && (
            <p className="mt-6 text-center text-sm text-ink-3">
              {meta.name} plan: {formatINR(plan.price)}, {validityText(plan).toLowerCase()}.{' '}
              <Link to={`/pricing?exam=${EXAM_SLUG[exam]}`} className="font-semibold text-primary-700 hover:underline">
                See what is included
              </Link>
            </p>
          )}
        </Container>
      </section>

      <section aria-label="Other exams" className="pb-4">
        <Container>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-ink-3">Other exams:</span>
            {EXAM_ORDER.filter((e) => e !== exam).map((e) => (
              <Link key={e} to={`/exams/${EXAM_SLUG[e]}`} className={buttonClasses('secondary', 'sm')}>
                {EXAM_META[e].name}
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand title={`Your ${meta.name} plan starts this week`} body="Create your account, choose your test day, and get a starter plan for your first chapter." />
    </>
  )
}

function Fact({ icon, label, value, note, good, bad }: { icon: ReactNode; label: string; value: string; note: string; good?: boolean; bad?: boolean }) {
  return (
    <div className="rounded-2xl border border-line p-3.5">
      <dt className="flex items-center gap-1.5 text-caption font-semibold text-ink-3 [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className={cn('tabular mt-1 font-display text-xl font-semibold', good ? 'text-success-text' : bad ? 'text-danger-text' : 'text-ink')}>{value}</dd>
      <dd className="text-caption text-ink-3">{note}</dd>
    </div>
  )
}

function SubjectCard({ s, exam }: { s: { subject: SubjectId; c11: number; c12: number; topics: number; top: { id: string; name: string; weightage: number; classLevel: number }[] }; exam: ExamId }) {
  const color = SUBJECT_COLOR[s.subject]
  return (
    <div className="h-full overflow-hidden rounded-card border border-line bg-card shadow-card">
      <div className="h-1.5" style={{ background: color }} aria-hidden />
      <div className="p-6">
        <h3 className="font-display text-xl font-semibold text-ink">{SUBJECT_NAME[s.subject]}</h3>
        <p className="tabular mt-1 text-sm text-ink-3">
          {s.c11} chapters in Class 11 · {s.c12} in Class 12 · {s.topics} topics
        </p>
        <p className="mt-5 text-caption font-semibold uppercase tracking-wide text-ink-3">Worth the most marks</p>
        <ul className="mt-2 space-y-2">
          {s.top.map((c) => (
            <li key={c.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{c.name}</span>
              <span className="text-caption text-ink-3">Class {c.classLevel}</span>
              <span className="tabular w-14 shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-center text-caption font-semibold text-ink-2" title={`About ${c.weightage} marks out of 100 in ${EXAM_META[exam].name}`}>
                ~{c.weightage}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
