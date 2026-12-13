import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { toast } from 'sonner'
import { Bug, CheckCircle2, ChevronDown, Clock, Inbox, Mail, MessageCircleQuestion, Paperclip, Search, Send, ShieldCheck, UserRound, X } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import { useUser } from '@/data/session'
import type { Role } from '@/data/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { ChipGroup } from '@/components/ui/misc'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, sleep } from '@/lib/utils'
import { createTicket, subjectFrom, TICKET_KIND, TICKET_STATUS, TICKET_TOPIC, type Ticket, type TicketKind, type TicketTopic } from './tickets'
import { SUPPORT_EMAIL } from '@/features/public/legal/types'

/* ------------------------------------------------------------------ FAQ content */

interface Faq {
  q: string
  a: string
  topic: TicketTopic
  roles: Role[]
  link?: { to: string; label: string }
}

const S: Role[] = ['student']
const P: Role[] = ['parent']
const SP: Role[] = ['student', 'parent']
const A: Role[] = ['admin']

const FAQS: Faq[] = [
  { topic: 'plans_tests', roles: S, q: 'How is my study plan made?', a: 'Your plan covers the next 10 marks you are aiming for. It is built from your weekly test results: topics where you lose the most marks come first. A mentor checks every plan before it reaches you.', link: { to: '/plan', label: 'Open my plan' } },
  { topic: 'plans_tests', roles: S, q: 'What happens if I miss my weekly test?', a: 'Each weekly test is open all day on your test day. If you do not take it, your plan stays the same that week and the test shows as Missed in Tests. Your next test comes the following week as normal.', link: { to: '/tests', label: 'Go to Tests' } },
  { topic: 'plans_tests', roles: S, q: 'Can I change my weekly test day?', a: 'Yes. Go to Settings, choose a new day under Weekly test day and confirm. The change starts from next week.', link: { to: '/settings#study', label: 'Change test day' } },
  { topic: 'plans_tests', roles: S, q: 'Why did my mastery drop after practice?', a: 'Mastery follows your recent answers, so a few wrong answers in a row can bring it down. Keep practising the same topic: it goes back up as soon as you get questions right again.' },
  { topic: 'plans_tests', roles: SP, q: 'What is a milestone?', a: 'A milestone is a 10-mark step, for example from 30 to 40. When a weekly test score reaches the target, the milestone is achieved and the next plan starts.' },
  { topic: 'content', roles: S, q: 'I found a mistake in a question or solution.', a: 'Use Report on that question, in practice or in the test review. A subject expert checks it, and you get a notification when it is fixed.' },
  { topic: 'content', roles: S, q: 'Can I watch videos without internet?', a: 'Not yet. Videos stream at a lower quality on slow connections, and notes and textbook chapters load quickly even on 3G.' },
  { topic: 'account', roles: SP, q: 'I forgot my password.', a: 'On the login page choose Forgot password. We send an OTP to your mobile number, and you can set a new password. Parents log in with an OTP and have no password.', link: { to: '/forgot-password', label: 'Reset password' } },
  { topic: 'account', roles: S, q: 'How do I change my class, exam or group?', a: 'Send us a request below with the new class, exam or group. We move your progress over, and your next plan and tests follow the new syllabus.' },
  { topic: 'payments', roles: S, q: 'Where do I download an invoice?', a: 'Every successful payment has a GST invoice. Open Subscription, choose Invoice next to the payment, then Download PDF.', link: { to: '/billing', label: 'Open Subscription' } },
  { topic: 'payments', roles: P, q: 'Where do I download an invoice?', a: 'Every successful payment has a GST invoice, including payments your child made. Open Subscription, choose Invoice next to the payment, then Download PDF.', link: { to: '/parent/subscription', label: 'Open Subscription' } },
  { topic: 'payments', roles: SP, q: 'My payment failed but money was taken.', a: 'Banks usually return a failed payment within 5 to 7 working days. If it was taken twice or does not come back, send us a request with the payment time and we sort it out.' },
  { topic: 'payments', roles: SP, q: 'If I renew early, do I lose days?', a: 'No. The new period starts the day after your current plan ends.' },
  { topic: 'payments', roles: SP, q: 'Can I get a refund?', a: 'You can ask for a full refund within 7 days of your first payment. Read the refund policy for the details.', link: { to: '/refunds', label: 'Refund policy' } },
  { topic: 'parents', roles: S, q: 'How do I add my parent?', a: 'Open Settings and choose Add parent. They get an SMS with a link and confirm with an OTP.', link: { to: '/settings#linked', label: 'Add parent' } },
  { topic: 'parents', roles: SP, q: 'What can a parent see?', a: 'Scores, topics that improved or dropped, the study plan, time spent and the weekly report. Parents do not see individual answers, so practice stays private and stress-free.' },
  { topic: 'parents', roles: P, q: 'When does the weekly report arrive?', a: 'Every Monday morning, covering the week before. It shows on your Overview and arrives by SMS or email if you turned those on in Settings.', link: { to: '/parent', label: 'Go to Overview' } },
  { topic: 'parents', roles: P, q: 'Can I pay for my child?', a: 'Yes. Open Subscription and choose Pay or Renew. The invoice is made in your name.', link: { to: '/parent/subscription', label: 'Open Subscription' } },
  { topic: 'parents', roles: P, q: 'I have two children. Can I see both?', a: 'Yes. When both children add your mobile number, you can switch between them from the top of every parent page.' },
  { topic: 'plans_tests', roles: A, q: 'Who reviews a plan when its mentor is away?', a: 'Any super admin can reassign plans from Review. Reassigned plans move to the other mentor’s queue with their notes.', link: { to: '/admin/review', label: 'Open Review' } },
  { topic: 'content', roles: A, q: 'How long does a video take to process?', a: 'Usually a few minutes. If a video stays on Processing for over an hour, upload it again or report it below.' },
  { topic: 'account', roles: A, q: 'How do I add another admin?', a: 'Super admins add team members from People, Team. New members get an email to set their password.' },
  { topic: 'payments', roles: A, q: 'How do I refund a payment?', a: 'Open the payment in Payments and choose Refund. The amount goes back through Razorpay in 5 to 7 working days.' },
]

const AREAS: Record<Role, string[]> = {
  student: ['Home', 'Study plan', 'Learn (notes, videos)', 'Practice', 'Weekly tests', 'Progress', 'Subscription', 'Settings', 'Something else'],
  parent: ['Overview', 'Activity', 'Results', 'Weekly report', 'Subscription', 'Settings', 'Something else'],
  admin: ['Review', 'Content library', 'Question bank', 'People', 'Payments', 'Admin console', 'Something else'],
}

/* ------------------------------------------------------------------ page */

/** SH-11 Help and support: FAQ by topic, a request form (question or problem report), and the person's requests. */
export default function HelpPage() {
  usePageMeta({ title: 'Help' })
  const user = useUser()
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState<'all' | TicketTopic>('all')
  const [kind, setKind] = useState<TicketKind>(params.get('kind') === 'problem' ? 'problem' : 'question')
  const formRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = location.hash.slice(1)
    if (!id) return
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [location.hash])

  const faqs = useMemo(() => FAQS.filter((f) => f.roles.includes(user.role)), [user.role])
  const topics = useMemo(() => {
    const seen = new Set(faqs.map((f) => f.topic))
    return (Object.keys(TICKET_TOPIC) as TicketTopic[]).filter((t) => seen.has(t))
  }, [faqs])
  const q = query.trim().toLowerCase()
  const shown = faqs.filter((f) => (topic === 'all' || f.topic === topic) && (!q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)))

  function ask(k: TicketKind) {
    setKind(k)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true }))
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[28px] bg-brand-gradient px-6 py-8 text-white sm:px-10 sm:py-10">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/10 blur-2xl" />
        <ul className="absolute right-10 top-1/2 hidden w-64 -translate-y-1/2 space-y-2.5 xl:block">
          {[
            { icon: Clock, title: 'Replies in 1 working day', body: 'Mon to Sat, 9 am to 7 pm' },
            { icon: UserRound, title: 'Real people, not bots', body: 'Our team reads every request' },
            { icon: ShieldCheck, title: 'Your data stays private', body: 'We never ask for your password' },
          ].map((x) => (
            <li key={x.title} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15 backdrop-blur-sm">
              <x.icon className="size-5 shrink-0 text-gold-300" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{x.title}</span>
                <span className="block text-caption text-white/70">{x.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm font-semibold text-white/75">Help and support</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">How can we help, {user.name.split(' ')[0]}?</h1>
        <div className="mt-5 max-w-xl">
          <label htmlFor="help-search" className="sr-only">
            Search help
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
            <input
              id="help-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search, for example “invoice” or “test day”"
              className="h-13 w-full rounded-2xl border-0 bg-white pl-12 pr-4 text-base text-ink shadow-raised outline-none placeholder:text-ink-3 focus-visible:ring-4 focus-visible:ring-white/40"
            />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <button type="button" onClick={() => ask('question')} className="inline-flex h-10 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25">
            <MessageCircleQuestion className="size-4" aria-hidden /> Ask a question
          </button>
          <button type="button" onClick={() => ask('problem')} className="inline-flex h-10 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25">
            <Bug className="size-4" aria-hidden /> Report a problem
          </button>
          <a href="#requests" className="inline-flex h-10 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25">
            <Inbox className="size-4" aria-hidden /> Your requests
          </a>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="faq-title" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="faq-title" className="t-h2 text-ink">
              Common questions
            </h2>
            {q && (
              <p className="text-sm text-ink-3" role="status">
                {shown.length} {shown.length === 1 ? 'answer' : 'answers'} for “{query.trim()}”
              </p>
            )}
          </div>
          <ChipGroup
            className="mt-4 sm:flex-wrap"
            label="Filter by topic"
            value={topic}
            onChange={setTopic}
            options={[{ value: 'all' as const, label: 'All topics' }, ...topics.map((t) => ({ value: t, label: TICKET_TOPIC[t] }))]}
          />
          {shown.length ? (
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-card">
              {shown.map((f) => (
                <FaqItem key={f.q} faq={f} open={!!q && shown.length <= 2} />
              ))}
            </ul>
          ) : (
            <Card className="mt-4">
              <EmptyState
                compact
                icon={<Search />}
                title="No answer matches that"
                body="Try other words, or send us your question. We reply within one working day."
                action={
                  <Button variant="secondary" onClick={() => ask('question')}>
                    Ask us instead
                  </Button>
                }
              />
            </Card>
          )}
        </section>

        <div ref={formRef} id="contact" className="scroll-mt-24 lg:sticky lg:top-24">
          <RequestForm kind={kind} onKind={setKind} role={user.role} />
          <p className="mt-4 flex items-center gap-2 px-1 text-sm text-ink-3">
            <Mail className="size-4 shrink-0" aria-hidden /> Or email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-primary-700 hover:underline">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </div>

      <Requests userId={user.id} />
    </div>
  )
}

function FaqItem({ faq, open }: { faq: Faq; open: boolean }) {
  return (
    <li>
      <details className="group" open={open || undefined}>
        <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-4 text-left font-semibold text-ink transition-colors hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
          <span className="flex-1">{faq.q}</span>
          <ChevronDown className="mt-0.5 size-5 shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-5 pb-5 text-sm leading-relaxed text-ink-2">
          <p>{faq.a}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Badge tone="neutral">{TICKET_TOPIC[faq.topic]}</Badge>
            {faq.link && (
              <Link to={faq.link.to} className="font-semibold text-primary-700 hover:underline">
                {faq.link.label} →
              </Link>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

/* ------------------------------------------------------------------ request form */

interface Errors {
  subject?: string
  message?: string
  area?: string
}

function RequestForm({ kind, onKind, role }: { kind: TicketKind; onKind: (k: TicketKind) => void; role: Role }) {
  const user = useUser()
  const [topic, setTopic] = useState<TicketTopic>(role === 'parent' ? 'parents' : 'plans_tests')
  const [area, setArea] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [file, setFile] = useState<string>('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Ticket | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const problem = kind === 'problem'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const err: Errors = {}
    if (problem && !area) err.area = 'Choose where it happened.'
    if (subject.trim() && subject.trim().length < 4) err.subject = 'Make the subject a little longer, or leave it empty.'
    if (message.trim().length < 15) err.message = problem ? 'Tell us what happened and what you expected, at least 15 characters.' : 'Tell us a little more, at least 15 characters.'
    else if (message.length > 1000) err.message = 'Keep it under 1000 characters.'
    setErrors(err)
    if (Object.keys(err).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#help-form [aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    await sleep(700)
    const t = createTicket({
      kind,
      userId: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      topic,
      area: problem ? area : undefined,
      subject: subject.trim() || subjectFrom(message),
      message: message.trim(),
      attachment: file || undefined,
    })
    setBusy(false)
    setSent(t)
    setSubject('')
    setMessage('')
    setFile('')
    setArea('')
    toast.success(`Request ${t.number} sent`)
  }

  if (sent) {
    return (
      <Card className="text-center" role="status">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-subtle text-success-text">
          <CheckCircle2 className="size-8" aria-hidden />
        </span>
        <h2 className="t-h3 mt-4 text-ink">{sent.kind === 'problem' ? 'Thanks for reporting it' : 'We got your question'}</h2>
        <p className="mt-2 text-sm text-ink-2">
          Your request number is <strong className="tabular text-ink">{sent.number}</strong>. We reply within one working day, here and by notification.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => setSent(null)}>
            Send another
          </Button>
          <a href="#requests" className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold text-primary-700 hover:bg-primary-50">
            See your requests
          </a>
        </div>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader title={problem ? 'Report a problem' : 'Ask a question'} subtitle="A real person from our team replies, usually within one working day." />
      <div role="radiogroup" aria-label="Request type" className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
        {(['question', 'problem'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => onKind(k)}
            className={cn('flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors', kind === k ? 'bg-card text-ink shadow-card' : 'text-ink-3 hover:text-ink')}
          >
            {k === 'question' ? <MessageCircleQuestion className="size-4" aria-hidden /> : <Bug className="size-4" aria-hidden />}
            {k === 'question' ? 'Question' : 'Problem'}
          </button>
        ))}
      </div>
      <form id="help-form" onSubmit={submit} noValidate className="mt-5 space-y-4">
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
        {problem && (
          <Field label="Where did it happen?" required error={errors.area}>
            {(id, d, inv) => (
              <Select id={id} aria-describedby={d} invalid={inv} value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="">Choose a part of the app</option>
                {AREAS[role].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Subject" hint="Optional. We use the first line of your message if you leave it empty." error={errors.subject}>
          {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} />}
        </Field>
        <Field label={problem ? 'What happened?' : 'Your question'} required error={errors.message} labelAside={<span className="tabular text-caption text-ink-3">{message.length}/1000</span>}>
          {(id, d, inv) => (
            <Textarea
              id={id}
              aria-describedby={d}
              invalid={inv}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={problem ? 'What were you doing, what did you expect, and what happened instead?' : 'Ask anything about your plan, tests, payments or account.'}
            />
          )}
        </Field>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f && f.size > 5 * 1024 * 1024) toast.error('That file is over 5 MB. Choose a smaller screenshot.')
              else setFile(f?.name ?? '')
              e.target.value = ''
            }}
          />
          {file ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-gray-50 px-3 py-2 text-sm">
              <Paperclip className="size-4 shrink-0 text-ink-3" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-ink">{file}</span>
              <button type="button" onClick={() => setFile('')} aria-label={`Remove ${file}`} className="rounded-lg p-1 text-ink-3 hover:bg-gray-200 hover:text-ink">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline">
              <Paperclip className="size-4" aria-hidden /> Attach a screenshot (optional, up to 5 MB)
            </button>
          )}
        </div>
        <Button type="submit" loading={busy} leftIcon={<Send />} className="w-full">
          {problem ? 'Send report' : 'Send question'}
        </Button>
      </form>
    </Card>
  )
}

/* ------------------------------------------------------------------ requests */

function Requests({ userId }: { userId: string }) {
  const tickets = useDb((d) => d.tickets.filter((t) => t.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [userId])
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <section id="requests" aria-labelledby="requests-title" className="scroll-mt-24">
      <h2 id="requests-title" className="t-h2 text-ink">
        Your requests
      </h2>
      {tickets.length ? (
        <ul className="mt-4 space-y-3">
          {tickets.map((t) => {
            const open = openId === t.id
            const st = TICKET_STATUS[t.status]
            return (
              <li key={t.id} className="overflow-hidden rounded-card border border-line bg-card shadow-card">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`req-${t.id}`}
                  onClick={() => setOpenId(open ? null : t.id)}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-gray-50"
                >
                  <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl', t.kind === 'problem' ? 'bg-danger-subtle text-danger-text' : 'bg-primary-50 text-primary-700')}>
                    {t.kind === 'problem' ? <Bug className="size-4" aria-hidden /> : <MessageCircleQuestion className="size-4" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{t.subject}</span>
                    <span className="mt-0.5 block text-caption text-ink-3">
                      <span className="tabular">{t.number}</span> · {TICKET_KIND[t.kind]} · {TICKET_TOPIC[t.topic]} · {formatRelative(t.createdAt)}
                    </span>
                  </span>
                  <Badge tone={st.tone} dot className="shrink-0">
                    {st.label}
                  </Badge>
                  <ChevronDown className={cn('mt-1 size-5 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
                </button>
                {open && (
                  <div id={`req-${t.id}`} className="border-t border-line px-5 py-4 animate-fade-in">
                    <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">You wrote · {formatDate(t.createdAt)}</p>
                    {t.area && <p className="mt-1 text-sm text-ink-3">In {t.area}</p>}
                    <p className="mt-2 whitespace-pre-line text-sm text-ink-2">{t.message}</p>
                    {t.attachment && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1 text-caption text-ink-2">
                        <Paperclip className="size-3.5" aria-hidden /> {t.attachment}
                      </p>
                    )}
                    {t.reply ? (
                      <div className="mt-4 rounded-2xl bg-primary-50 p-4">
                        <p className="text-caption font-semibold text-primary-700">
                          {t.reply.by} · {formatDate(t.reply.at)}
                        </p>
                        <p className="mt-1.5 text-sm text-ink">{t.reply.text}</p>
                      </div>
                    ) : (
                      <p className="mt-4 flex items-center gap-2 rounded-2xl bg-gray-50 p-4 text-sm text-ink-2">
                        <Clock className="size-4 shrink-0 text-ink-3" aria-hidden /> Waiting for a reply. We usually answer within one working day.
                      </p>
                    )}
                    {t.status !== 'closed' && (
                      <div className="mt-4 flex justify-end">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            db.update((d) => {
                              const x = d.tickets.find((y) => y.id === t.id)
                              if (x) {
                                x.status = 'closed'
                                x.updatedAt = new Date().toISOString()
                              }
                            })
                            toast.success(`${t.number} closed`)
                          }}
                        >
                          {t.reply ? 'Mark as solved' : 'Close request'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <Card className="mt-4">
          <EmptyState compact icon={<Inbox />} title="No requests yet" body="Questions and problem reports you send appear here with our replies." />
        </Card>
      )}
    </section>
  )
}
