import { Link } from 'react-router'
import { Activity, ArrowRight, BarChart3, CreditCard, EyeOff, FileText, KeyRound, MessageSquareText, Smartphone, Target, UserPlus } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useCurrentUser, homePathFor } from '@/data/session'
import { buttonClasses } from '@/components/ui/button'
import { Container, CtaBand, FaqAccordion, PageHero, Reveal, SectionHeading, type FaqItem } from './parts'
import { ParentPreview } from './preview'

const SEE = [
  { icon: Activity, title: 'Daily activity', body: 'Minutes studied each day, notes read, videos watched and questions practised, on a simple week strip.' },
  { icon: BarChart3, title: 'Test results', body: 'Every weekly test score with the change from last week, and the strongest and weakest topics in plain words.' },
  { icon: Target, title: 'Plan and target', body: 'The current milestone, like Physics 40 → 50, the focus topics, and which tasks are done this week.' },
  { icon: CreditCard, title: 'Subscription', body: 'Plan dates and status. You can pay or renew from your own login with UPI, card or netbanking.' },
]

const JOIN = [
  { icon: UserPlus, title: 'Your child adds you', body: 'While registering, your child enters your name and mobile number.' },
  { icon: MessageSquareText, title: 'You get an SMS', body: 'The SMS has a link. Open it and confirm with a one-time password.' },
  { icon: KeyRound, title: 'Log in with OTP', body: 'No password to remember. Your mobile number and an OTP is all it takes.' },
]

const FAQ: FaqItem[] = [
  { q: 'Do I need to install anything?', a: 'No. Open the website on any phone or computer and log in with your mobile number. The Android app works the same way.' },
  { q: 'Can I see my child’s answers?', a: 'No. You see scores, time and progress, not individual answers. This keeps tests honest and gives your child room to make mistakes while learning.' },
  { q: 'I have two children on GurukulAI. Do I need two logins?', a: 'No. Both children can add the same mobile number. A switcher at the top lets you move between them.' },
  { q: 'My invite SMS expired. What now?', a: 'Ask your child to send it again from Settings, or write to us from the Contact page with your child’s registered mobile number.' },
  { q: 'Can I stop the weekly report?', a: 'Yes. In Settings you can turn off SMS or email for the weekly report. The report stays available in your login.' },
]

/** Public page for parents (linked from the landing "For parents" band). */
export default function ParentsPage() {
  usePageMeta({ title: 'For parents' })
  const user = useCurrentUser()
  return (
    <>
      <PageHero
        eyebrow="For parents"
        title="See how your child is doing, every week"
        body="GurukulAI gives you a clear, honest view of study time, test scores and the plan, without having to ask every evening."
        actions={
          user ? (
            <Link to={homePathFor(user.role)} className={buttonClasses('primary', 'lg')}>
              Go to dashboard <ArrowRight aria-hidden />
            </Link>
          ) : (
            <>
              <Link to="/login?tab=parent" className={buttonClasses('primary', 'lg')}>
                Parent login <ArrowRight aria-hidden />
              </Link>
              <a href="#join" className={buttonClasses('secondary', 'lg')}>
                How to join
              </a>
            </>
          )
        }
        aside={<ParentPreview />}
      />

      <section aria-labelledby="see-title" className="py-16 sm:py-24">
        <Container>
          <SectionHeading id="see-title" eyebrow="What you see" title="Four things, always up to date" body="Everything updates as your child studies. No calls to the coaching class needed." />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SEE.map((s, i) => (
              <Reveal key={s.title} delay={i * 70} className="h-full">
                <div className="h-full rounded-card border border-line bg-card p-6 shadow-card">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700">
                    <s.icon className="size-6" aria-hidden />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-semibold text-ink">{s.title}</h3>
                  <p className="mt-2 text-sm text-ink-2">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section aria-labelledby="report-title" className="relative overflow-hidden bg-navy-950 py-16 text-white sm:py-24">
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-primary-600/30 blur-3xl" />
        <Container className="relative grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionHeading align="left" onDark id="report-title" eyebrow="Every week" title="A one-page report, by SMS or email" body="Sent the morning after the weekly tests: time studied, scores, plan progress and one line of advice you can act on." />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                { icon: FileText, t: 'Download as PDF' },
                { icon: Smartphone, t: 'Readable on any phone' },
                { icon: EyeOff, t: 'No answers, only progress' },
                { icon: Target, t: 'Clear next step' },
              ].map((x) => (
                <li key={x.t} className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3 ring-1 ring-white/10">
                  <x.icon className="size-5 shrink-0 text-gold-300" aria-hidden />
                  <span className="text-sm font-semibold">{x.t}</span>
                </li>
              ))}
            </ul>
          </div>
          <Reveal>
            <ParentPreview />
          </Reveal>
        </Container>
      </section>

      <section id="join" aria-labelledby="join-title" className="scroll-mt-24 py-16 sm:py-24">
        <Container>
          <SectionHeading id="join-title" eyebrow="Joining" title="Three steps, two minutes" />
          <ol className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3">
            {JOIN.map((j, i) => (
              <li key={j.title}>
                <Reveal delay={i * 80} className="h-full">
                  <div className="relative h-full rounded-card border border-line bg-card p-6 text-center shadow-card">
                    <span className="tabular absolute left-5 top-5 font-display text-sm font-bold text-ink-3">0{i + 1}</span>
                    <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-raised">
                      <j.icon className="size-6" aria-hidden />
                    </span>
                    <h3 className="mt-5 font-display text-lg font-semibold text-ink">{j.title}</h3>
                    <p className="mt-2 text-sm text-ink-2">{j.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-center text-sm text-ink-3">
            Your number is used only for GurukulAI messages about your child. Read our{' '}
            <Link to="/privacy" className="font-semibold text-primary-700 hover:underline">
              privacy policy
            </Link>
            .
          </p>
        </Container>
      </section>

      <section aria-labelledby="parfaq-title" className="bg-gray-50/70 py-16 sm:py-24">
        <Container className="max-w-3xl">
          <SectionHeading id="parfaq-title" eyebrow="FAQ" title="Questions parents ask" />
          <FaqAccordion items={FAQ} className="mt-10" defaultOpen={1} />
        </Container>
      </section>

      <CtaBand title="Help your child study with a plan" body="Your child creates the account and adds your mobile number. You will get an SMS to join." />
    </>
  )
}
