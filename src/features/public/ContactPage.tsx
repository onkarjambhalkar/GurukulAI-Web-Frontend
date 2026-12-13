import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, Clock, HelpCircle, Mail, MapPin, Send, ShieldCheck } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useCurrentUser } from '@/data/session'
import { Button, buttonClasses } from '@/components/ui/button'
import { Field, Input, PhoneInput, Select, Textarea } from '@/components/ui/field'
import { sleep } from '@/lib/utils'
import { createTicket, EMAIL_RE, subjectFrom, TICKET_TOPIC, type Ticket, type TicketTopic } from '@/features/shared/tickets'
import { POSTAL_ADDRESS, SUPPORT_EMAIL } from './legal/types'
import { Container, PageHero } from './parts'

type Who = 'student' | 'parent' | 'school' | 'other'
const WHO: Record<Who, string> = { student: 'A student', parent: 'A parent', school: 'A school or coaching class', other: 'Someone else' }

interface Errors {
  name?: string
  email?: string
  mobile?: string
  message?: string
}

/** Public contact form. Messages become support tickets the team answers by email. */
export default function ContactPage() {
  usePageMeta({ title: 'Contact us' })
  const user = useCurrentUser()
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [mobile, setMobile] = useState(user?.mobile ?? '')
  const [who, setWho] = useState<Who>(user?.role === 'parent' ? 'parent' : 'student')
  const [topic, setTopic] = useState<TicketTopic>('other')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Ticket | null>(null)

  function validate(): Errors {
    const e: Errors = {}
    if (name.trim().length < 2) e.name = 'Enter your name.'
    if (!EMAIL_RE.test(email.trim())) e.email = 'Enter an email address like name@example.com, so we can reply.'
    if (mobile && mobile.replace(/\D/g, '').length !== 10) e.mobile = 'Enter a 10-digit mobile number, or leave it empty.'
    if (message.trim().length < 15) e.message = 'Tell us a little more, at least 15 characters.'
    return e
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    await sleep(700)
    const t = createTicket({
      kind: 'contact',
      userId: user?.id,
      name: name.trim(),
      email: email.trim(),
      mobile: mobile.replace(/\D/g, '') || undefined,
      topic,
      subject: subjectFrom(message),
      message: `${message.trim()}\n\n(From: ${WHO[who]})`,
    })
    setBusy(false)
    setSent(t)
  }

  return (
    <>
      <PageHero eyebrow="Contact" title="Talk to us" body="Questions about plans, payments, or bringing GurukulAI to your school? Send a message and we reply by email within one working day." />
      <section className="pb-20">
        <Container className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
          <div className="relative z-10 -mt-4 rounded-[28px] border border-line bg-card p-6 shadow-raised sm:p-8">
            {sent ? (
              <div className="py-8 text-center" role="status">
                <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-subtle text-success-text">
                  <CheckCircle2 className="size-8" aria-hidden />
                </span>
                <h2 className="mt-5 font-display text-2xl font-semibold text-ink">Message sent</h2>
                <p className="mt-2 text-ink-2">
                  Your request number is <strong className="tabular text-ink">{sent.number}</strong>. We will reply to <strong className="text-ink">{sent.email}</strong> within one working day.
                </p>
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <Link to="/" className={buttonClasses('primary', 'md')}>
                    Back to home
                  </Link>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSent(null)
                      setMessage('')
                    }}
                  >
                    Send another message
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="space-y-5">
                <h2 className="t-h2 text-ink">Send us a message</h2>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Your name" required error={errors.name}>
                    {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
                  </Field>
                  <Field label="You are" required>
                    {(id) => (
                      <Select id={id} value={who} onChange={(e) => setWho(e.target.value as Who)}>
                        {(Object.keys(WHO) as Who[]).map((w) => (
                          <option key={w} value={w}>
                            {WHO[w]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="Email" required error={errors.email}>
                    {(id, d, inv) => <Input id={id} type="email" inputMode="email" aria-describedby={d} invalid={inv} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}
                  </Field>
                  <Field label="Mobile" hint="Optional. For a call back." error={errors.mobile}>
                    {(id, d, inv) => <PhoneInput id={id} aria-describedby={d} invalid={inv} value={mobile} onChange={(e) => setMobile(e.target.value)} autoComplete="tel-national" />}
                  </Field>
                </div>
                <Field label="Topic" required>
                  {(id) => (
                    <Select id={id} value={topic} onChange={(e) => setTopic(e.target.value as TicketTopic)}>
                      {(Object.keys(TICKET_TOPIC) as TicketTopic[]).map((t) => (
                        <option key={t} value={t}>
                          {TICKET_TOPIC[t]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Message" required error={errors.message} hint={`${message.trim().length} / 1000`}>
                  {(id, d, inv) => (
                    <Textarea id={id} aria-describedby={d} invalid={inv} value={message} onChange={(e) => setMessage(e.target.value.slice(0, 1000))} className="min-h-36" placeholder="How can we help?" />
                  )}
                </Field>
                <div className="flex flex-col-reverse gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-start gap-2 text-caption text-ink-3">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      We use your details only to reply. See our{' '}
                      <Link to="/privacy" className="font-semibold text-primary-700 hover:underline">
                        privacy policy
                      </Link>
                      .
                    </span>
                  </p>
                  <Button type="submit" size="lg" loading={busy} rightIcon={<Send />}>
                    Send message
                  </Button>
                </div>
              </form>
            )}
          </div>

          <aside className="space-y-4 lg:pt-2">
            <InfoCard icon={<Mail />} title="Email">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-primary-700 hover:underline">
                {SUPPORT_EMAIL}
              </a>
            </InfoCard>
            <InfoCard icon={<Clock />} title="Hours">
              Monday to Saturday, 9 am to 7 pm. Replies within one working day.
            </InfoCard>
            <InfoCard icon={<MapPin />} title="Office">
              {POSTAL_ADDRESS}
            </InfoCard>
            <InfoCard icon={<HelpCircle />} title="Already a member?">
              Log in and open <strong className="text-ink">Help</strong> to see answers to common questions and track your requests.{' '}
              <Link to="/login" className="font-semibold text-primary-700 hover:underline">
                Log in
              </Link>
            </InfoCard>
          </aside>
        </Container>
      </section>
    </>
  )
}

function InfoCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 rounded-card border border-line bg-card p-5 shadow-card">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 text-sm text-ink-2">
        <h3 className="mb-1 font-semibold text-ink">{title}</h3>
        {children}
      </div>
    </div>
  )
}
