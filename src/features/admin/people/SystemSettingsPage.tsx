import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, LifeBuoy, Mail, MessageSquare, MessagesSquare, Pencil, Power, RotateCcw, Save, Send, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { AppSettings, MessageTemplate } from '@/data/seed/admin-people'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Banner } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { Drawer, Switch } from '@/components/ui/overlay'
import { formatRelative, maskEmail, maskMobile } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminHeader, ConfirmDialog, useAdmin, useUnsavedChanges } from '../parts'
import { REQUIRED_VARS, fillTemplate, originalTemplate, saveGeneral, saveTemplate, setMaintenance, smsCount, templateErrors } from './settings'

type Channel = MessageTemplate['channel']
const CHANNEL: Record<Channel, { label: string; icon: typeof Mail }> = {
  sms: { label: 'SMS', icon: MessageSquare },
  email: { label: 'Email', icon: Mail },
  both: { label: 'SMS and email', icon: MessagesSquare },
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MSG_MAX = 220

/** Datetime-local value ("2026-12-14T06:00") from an ISO string, in local time. */
const toLocalInput = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function ChannelBadge({ channel }: { channel: Channel }) {
  return (
    <span className="flex flex-wrap gap-1">
      {channel !== 'email' && (
        <Badge tone="info" icon={<MessageSquare />}>
          SMS
        </Badge>
      )}
      {channel !== 'sms' && (
        <Badge tone="accent" icon={<Mail />}>
          Email
        </Badge>
      )}
    </span>
  )
}

/** AD-21 Settings: message templates, maintenance mode, support details. Super admins only. */
export default function SystemSettingsPage() {
  usePageMeta({ title: 'Settings', hideDesktopTitle: true })
  const { user } = useAdmin()
  const templates = useDb((d) => d.messageTemplates)
  const saved = useDb((d) => d.settings)
  const lastToggle = useDb((d) => d.auditLog.find((a) => a.area === 'settings' && a.action.includes('maintenance mode')))

  const [draft, setDraft] = useState<AppSettings>(saved)
  const [tried, setTried] = useState(false)
  const [editing, setEditing] = useState<MessageTemplate | null>(null)
  const [confirmOn, setConfirmOn] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)

  // Keep the form in step when the store changes under it (another tab, a toggle).
  useEffect(() => {
    setDraft((cur) => ({ ...cur, maintenance: { ...cur.maintenance, on: saved.maintenance.on } }))
  }, [saved.maintenance.on])

  const strip = (s: AppSettings) => JSON.stringify({ ...s, maintenance: { message: s.maintenance.message, until: s.maintenance.until ?? '' } })
  const dirty = strip(draft) !== strip(saved)
  const { prompt } = useUnsavedChanges(dirty)

  const errors = {
    message: !draft.maintenance.message.trim() ? 'Write what students and parents will see.' : undefined,
    until: draft.maintenance.until && new Date(draft.maintenance.until) <= new Date() ? 'Pick a time later than now, or leave it empty.' : undefined,
    supportEmail: !EMAIL_RE.test(draft.supportEmail.trim()) ? 'Enter a valid email, like support@gurukulai.in.' : undefined,
    supportPhone: draft.supportPhone.replace(/\D/g, '').length < 10 ? 'Enter a phone number with at least 10 digits.' : undefined,
  }
  const invalid = Object.values(errors).some(Boolean)

  const save = () => {
    setTried(true)
    if (invalid) return toast.error('Check the highlighted fields', { description: 'Some settings are not valid yet.' })
    saveGeneral({ ...draft, supportEmail: draft.supportEmail.trim(), supportPhone: draft.supportPhone.trim(), maintenance: { ...draft.maintenance, message: draft.maintenance.message.trim() } }, user.id)
    setTried(false)
    toast.success('Settings saved', { description: 'They apply to everyone right away.' })
  }

  const setM = (patch: Partial<AppSettings['maintenance']>) => setDraft({ ...draft, maintenance: { ...draft.maintenance, ...patch } })
  const on = saved.maintenance.on

  return (
    <div className="space-y-8">
      <AdminHeader
        title="Settings"
        subtitle="The messages GurukulAI sends, maintenance mode and the help contact students and parents see."
        actions={
          <Button leftIcon={<Save />} onClick={save} disabled={!dirty}>
            Save changes
          </Button>
        }
      />

      {on && (
        <Banner
          tone="warning"
          icon={<Wrench />}
          title="Maintenance mode is on"
          action={
            <Button size="sm" variant="secondary" leftIcon={<Power />} onClick={() => setConfirmOff(true)}>
              Turn off
            </Button>
          }
        >
          Students and parents see the maintenance screen instead of the app{lastToggle ? ` since ${formatRelative(lastToggle.at)}` : ''}. The admin console works as normal.
        </Banner>
      )}

      {/* ---------------------------------------------------------- templates */}
      <section aria-labelledby="tpl-title">
        <Card padded={false}>
          <div className="p-5 pb-3">
            <CardHeader as="h2" title={<span id="tpl-title">Message templates</span>} subtitle="Words in double braces, like {{student}}, are filled in for each person when the message goes out." />
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {templates.map((t) => {
              const Icon = CHANNEL[t.channel].icon
              return (
                <li key={t.id} className="flex flex-wrap items-start gap-4 px-5 py-4 sm:flex-nowrap">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{t.name}</p>
                      <ChannelBadge channel={t.channel} />
                    </div>
                    <p className="mt-0.5 text-sm text-ink-3">{t.when}</p>
                    <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-ink-2">{fillTemplate(t.id, t.channel === 'sms' ? t.body : (t.subject ?? t.body))}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>
                      Edit
                    </Button>
                    <p className="whitespace-nowrap text-caption text-ink-3">
                      Edited {formatRelative(t.updatedAt)} · {t.updatedBy.split(' ')[0]}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* ---------------------------------------------------------- maintenance */}
        <section aria-labelledby="mm-title">
          <Card className="h-full">
            <CardHeader
              as="h2"
              title={<span id="mm-title">Maintenance mode</span>}
              subtitle="Pause the student and parent app while you update it. Progress is never lost."
              action={on ? <Badge tone="warning" dot>On</Badge> : <Badge tone="neutral" dot>Off</Badge>}
            />
            <div className="mt-5 space-y-4">
              <Switch
                checked={on}
                onCheckedChange={(v) => {
                  if (v) {
                    setTried(true)
                    if (errors.message || errors.until) return
                    setConfirmOn(true)
                  } else setConfirmOff(true)
                }}
                label="Show the maintenance screen"
                description="Students and parents cannot open the app until you turn this off. Admins can still sign in."
              />
              <Field label="Message they see" required error={tried ? errors.message : undefined} hint={`${draft.maintenance.message.length} of ${MSG_MAX} characters`}>
                {(id, desc, inv) => <Textarea id={id} aria-describedby={desc} invalid={inv} rows={3} maxLength={MSG_MAX} value={draft.maintenance.message} onChange={(e) => setM({ message: e.target.value })} />}
              </Field>
              <Field label="Back by" error={tried ? errors.until : undefined} hint="Optional. Shown on the screen so people know when to try again.">
                {(id, desc, inv) => (
                  <Input
                    id={id}
                    type="datetime-local"
                    aria-describedby={desc}
                    invalid={inv}
                    className="max-w-xs"
                    value={toLocalInput(draft.maintenance.until)}
                    onChange={(e) => setM({ until: e.target.value ? new Date(e.target.value).toISOString() : undefined })}
                  />
                )}
              </Field>
              <div>
                <p className="mb-2 text-sm font-semibold text-ink">What they see</p>
                <div className="flex flex-col items-center rounded-card border border-line bg-page px-6 py-6 text-center">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600" aria-hidden>
                    <Wrench className="size-6" />
                  </span>
                  <p className="mt-3 font-display text-lg font-semibold text-ink">We are making GurukulAI better</p>
                  <p className="mt-1 max-w-sm text-sm text-ink-2">{draft.maintenance.message || 'Your message appears here.'}</p>
                  {draft.maintenance.until && !errors.until && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Clock className="size-4" aria-hidden />
                      Back by {new Date(draft.maintenance.until).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* ---------------------------------------------------------- support and students */}
        <section aria-labelledby="sup-title">
          <Card className="h-full">
            <CardHeader as="h2" title={<span id="sup-title">Help contact and students</span>} subtitle="Shown on the Help page, in emails and on the maintenance screen." />
            <div className="mt-5 space-y-4">
              <Field label="Support email" required error={tried ? errors.supportEmail : undefined}>
                {(id, desc, inv) => <Input id={id} type="email" aria-describedby={desc} invalid={inv} leading={<Mail />} value={draft.supportEmail} onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })} />}
              </Field>
              <Field label="Support phone" required error={tried ? errors.supportPhone : undefined} hint="Answered Monday to Saturday, 9 am to 7 pm.">
                {(id, desc, inv) => <Input id={id} type="tel" aria-describedby={desc} invalid={inv} leading={<LifeBuoy />} value={draft.supportPhone} onChange={(e) => setDraft({ ...draft, supportPhone: e.target.value })} />}
              </Field>
              <Field label="Needs attention after" hint="Students with no study for this many days show under Needs attention for their mentor and on the dashboard.">
                {(id, desc) => (
                  <Select id={id} aria-describedby={desc} className="max-w-xs" value={draft.inactiveAfterDays} onChange={(e) => setDraft({ ...draft, inactiveAfterDays: Number(e.target.value) })}>
                    {[2, 3, 4, 5, 7, 10, 14].map((n) => (
                      <option key={n} value={n}>
                        {n} days without study
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          </Card>
        </section>
      </div>

      {dirty && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-card px-5 py-3 shadow-dropdown">
          <p className="text-sm font-medium text-ink">You have changes that are not saved.</p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(saved)
                setTried(false)
              }}
            >
              Discard
            </Button>
            <Button leftIcon={<Save />} onClick={save}>
              Save changes
            </Button>
          </div>
        </div>
      )}

      <TemplateDrawer template={editing} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={confirmOn}
        onOpenChange={setConfirmOn}
        title="Turn on maintenance mode?"
        body="Every student and parent sees the maintenance screen instead of the app, right away. Anyone in the middle of a weekly test keeps their saved answers."
        confirmLabel="Turn on"
        danger
        onConfirm={() => {
          const message = draft.maintenance.message.trim()
          setMaintenance(true, message, draft.maintenance.until, user.id)
          setDraft({ ...draft, maintenance: { on: true, message, until: draft.maintenance.until } })
          toast.success('Maintenance mode is on', { description: 'Students and parents now see the maintenance screen.' })
        }}
      />
      <ConfirmDialog
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title="Turn off maintenance mode?"
        body="Students and parents can use the app again straight away."
        confirmLabel="Turn off"
        onConfirm={() => {
          setMaintenance(false, saved.maintenance.message, undefined, user.id)
          setDraft({ ...draft, maintenance: { ...draft.maintenance, on: false, until: undefined } })
          toast.success('Maintenance mode is off', { description: 'The app is open again.' })
        }}
      />
      {prompt}
    </div>
  )
}

/* ------------------------------------------------------------------ template editor */

function TemplateDrawer({ template, onClose }: { template: MessageTemplate | null; onClose: () => void }) {
  const { user } = useAdmin()
  const [channel, setChannel] = useState<Channel>('sms')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<'subject' | 'body'>('body')
  const [discard, setDiscard] = useState(false)
  const [restore, setRestore] = useState(false)
  const [sending, setSending] = useState(false)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const subjectRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!template) return
    setChannel(template.channel)
    setSubject(template.subject ?? '')
    setBody(template.body)
    setTried(false)
    setFocus('body')
  }, [template])

  const id = template?.id ?? 'otp'
  const draft = { id, channel, subject, body, variables: template?.variables ?? [] }
  const errors = templateErrors(draft)
  const invalid = Object.values(errors).some(Boolean)
  const dirty = !!template && (channel !== template.channel || body !== template.body || (channel !== 'sms' && subject !== (template.subject ?? '')))
  const original = useMemo(() => (template ? originalTemplate(template.id) : undefined), [template])
  const isOriginal = !!original && original.body === body && original.channel === channel && (original.subject ?? '') === subject
  const sms = smsCount(fillTemplate(id, body))
  const required = REQUIRED_VARS[id] ?? []

  const close = () => (dirty ? setDiscard(true) : onClose())

  const insert = (v: string) => {
    const token = `{{${v}}}`
    const into = focus === 'subject' && channel !== 'sms' ? 'subject' : 'body'
    const el = into === 'subject' ? subjectRef.current : bodyRef.current
    const value = into === 'subject' ? subject : body
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + token + value.slice(end)
    if (into === 'subject') setSubject(next)
    else setBody(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const save = () => {
    setTried(true)
    if (!template || invalid) return
    saveTemplate(template.id, { channel, subject: subject.trim(), body: body.trim() }, user.id)
    toast.success(`${template.name} saved`, { description: 'The next message uses the new text.' })
    onClose()
  }

  const sendTest = async () => {
    setTried(true)
    if (invalid) return
    setSending(true)
    await new Promise((r) => setTimeout(r, 900))
    setSending(false)
    const to = [channel !== 'email' && user.mobile && `SMS to ${maskMobile(user.mobile)}`, channel !== 'sms' && user.email && `email to ${maskEmail(user.email)}`].filter(Boolean).join(' and ')
    toast.success('Test message sent', { description: to ? `Sent as ${to}, with the example values.` : 'Sent with the example values.' })
  }

  return (
    <Drawer
      open={!!template}
      onOpenChange={(o) => !o && close()}
      title={template ? `Edit: ${template.name}` : ''}
      description={template?.when}
      width="xl"
      footer={
        template && (
          <>
            <Button variant="ghost" leftIcon={<RotateCcw />} className="mr-auto" disabled={isOriginal} onClick={() => setRestore(true)}>
              Restore original
            </Button>
            <Button variant="secondary" leftIcon={<Send />} loading={sending} onClick={sendTest}>
              Send me a test
            </Button>
            <Button leftIcon={<Save />} onClick={save} disabled={!dirty}>
              Save template
            </Button>
          </>
        )
      }
    >
      {template && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-ink">Send by</legend>
              {template.id === 'otp' ? (
                <p className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm text-ink-2">Login codes always go by SMS, so they reach the phone being used to sign in.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(['sms', 'email', 'both'] as Channel[]).map((c) => {
                    const Icon = CHANNEL[c].icon
                    return (
                      <label
                        key={c}
                        className={cn(
                          'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/15',
                          channel === c ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-line bg-card text-ink-2 hover:border-primary-200',
                        )}
                      >
                        <input type="radio" name="tpl-channel" className="sr-only" checked={channel === c} onChange={() => setChannel(c)} />
                        <Icon className="size-4" aria-hidden />
                        {CHANNEL[c].label}
                      </label>
                    )
                  })}
                </div>
              )}
            </fieldset>

            {channel !== 'sms' && (
              <Field label="Email subject" required error={tried ? errors.subject : undefined}>
                {(fid, desc, inv) => <Input ref={subjectRef} id={fid} aria-describedby={desc} invalid={inv} value={subject} maxLength={120} onFocus={() => setFocus('subject')} onChange={(e) => setSubject(e.target.value)} />}
              </Field>
            )}

            <Field label="Message" required error={tried || errors.body?.includes('not a field') ? errors.body : undefined}>
              {(fid, desc, inv) => <Textarea ref={bodyRef} id={fid} aria-describedby={desc} invalid={inv} rows={channel === 'sms' ? 5 : 8} value={body} onFocus={() => setFocus('body')} onChange={(e) => setBody(e.target.value)} className="font-mono text-[13px] leading-relaxed" />}
            </Field>

            <div>
              <p className="text-sm font-semibold text-ink">Fields you can use</p>
              <p className="mb-2 text-caption text-ink-3">Click one to add it where your cursor is.</p>
              <ul className="flex flex-wrap gap-1.5">
                {template.variables.map((v) => (
                  <li key={v}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insert(v)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-line bg-card px-3 font-mono text-[12px] text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-600/15"
                    >
                      {`{{${v}}}`}
                      {required.includes(v) && <span className="font-sans text-[11px] text-ink-3">· needed</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-sm font-semibold text-ink">Preview with example values</p>
            {channel !== 'email' && (
              <div className="rounded-3xl border border-line bg-surface-2 p-4">
                <p className="mb-2 text-center text-caption font-semibold text-ink-3">VM-GRKLAI · SMS</p>
                <p className="max-w-[92%] whitespace-pre-line rounded-2xl rounded-tl-md bg-card px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-card">{fillTemplate(id, body) || 'Your message appears here.'}</p>
                <p className={cn('mt-3 text-caption', sms.parts > 1 ? 'font-medium text-warning-text' : 'text-ink-3')}>
                  About {sms.len} characters · {sms.parts} SMS{sms.unicode ? ' (special characters use a shorter limit)' : ''}
                  {sms.parts > 1 && `. Over ${sms.single} characters goes as ${sms.parts} messages, which costs more.`}
                </p>
              </div>
            )}
            {channel !== 'sms' && (
              <div className="overflow-hidden rounded-card border border-line bg-card">
                <div className="space-y-1 border-b border-line bg-surface-2 px-4 py-3 text-caption text-ink-3">
                  <p>
                    <span className="font-semibold text-ink-2">From</span> GurukulAI &lt;hello@gurukulai.in&gt;
                  </p>
                  <p>
                    <span className="font-semibold text-ink-2">Subject</span> <span className="font-semibold text-ink">{fillTemplate(id, subject) || '—'}</span>
                  </p>
                </div>
                <p className="whitespace-pre-line px-4 py-4 text-sm leading-relaxed text-ink">{fillTemplate(id, body) || 'Your message appears here.'}</p>
              </div>
            )}
            <p className="text-caption text-ink-3">
              Last edited {formatRelative(template.updatedAt)} by {template.updatedBy}.
            </p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard your changes?"
        body="The template keeps its saved text."
        confirmLabel="Discard"
        danger
        onConfirm={onClose}
      />
      <ConfirmDialog
        open={restore}
        onOpenChange={setRestore}
        title="Restore the original text?"
        body="This puts back the text GurukulAI started with. Nothing is saved until you press Save template."
        confirmLabel="Restore"
        onConfirm={() => {
          if (!original) return
          setChannel(original.channel)
          setSubject(original.subject ?? '')
          setBody(original.body)
        }}
      />
    </Drawer>
  )
}
