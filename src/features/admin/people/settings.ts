import { db } from '@/data/db'
import type { AppSettings, MessageTemplate, TemplateId } from '@/data/seed/admin-people'
import { seedTemplates } from '@/data/seed/admin-people'
import { audit } from '@/data/services/reports'

/** AD-21 Settings: message templates, maintenance mode and support details. */

/** Fields a template cannot go out without. */
export const REQUIRED_VARS: Partial<Record<TemplateId, string[]>> = {
  otp: ['code'],
  weekly_report: ['link'],
  expiry: ['link'],
  parent_invite: ['link'],
}

/** Example values for the preview, so the admin reads the message as it will arrive. */
const SAMPLE: Record<string, string> = {
  code: '482913',
  student: 'Riya',
  parent: 'Sunil',
  name: 'Riya',
  hours: '6.5',
  score: '64%',
  plan: 'Physics: Rotational motion, Chemistry: Chemical equilibrium',
  link: 'gurukulai.in/r/8KD2Q',
  date: '20 Dec',
  subject: 'Physics',
  target: '45',
  next: 'Sun, 21 Dec',
}
const SAMPLE_BY_TEMPLATE: Partial<Record<TemplateId, Record<string, string>>> = {
  expiry: { plan: 'JEE Main 1 year' },
}

export function sampleValue(id: TemplateId, v: string) {
  return SAMPLE_BY_TEMPLATE[id]?.[v] ?? SAMPLE[v] ?? v
}

export function fillTemplate(id: TemplateId, text: string) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, v: string) => sampleValue(id, v))
}

export function usedVars(text: string) {
  return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1])
}

/** Characters a normal (GSM-7) SMS can carry; anything else makes it a Unicode SMS with a shorter limit. */
const GSM = /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅå_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/

export function smsCount(text: string) {
  const unicode = !GSM.test(text)
  const single = unicode ? 70 : 160
  const multi = unicode ? 67 : 153
  const len = [...text].length
  const parts = len <= single ? 1 : Math.ceil(len / multi)
  return { len, parts, unicode, single }
}

export function templateErrors(t: Pick<MessageTemplate, 'id' | 'channel' | 'subject' | 'body' | 'variables'>) {
  const errors: { subject?: string; body?: string } = {}
  const known = new Set(t.variables)
  const unknown = [...new Set([...usedVars(t.body), ...usedVars(t.subject ?? '')])].filter((v) => !known.has(v))
  const missing = (REQUIRED_VARS[t.id] ?? []).filter((v) => !usedVars(t.body).includes(v))
  if (!t.body.trim()) errors.body = 'Write the message.'
  else if (unknown.length) errors.body = `${unknown.map((v) => `{{${v}}}`).join(', ')} is not a field we can fill in. Use one of the fields below.`
  else if (missing.length) errors.body = `The message must include ${missing.map((v) => `{{${v}}}`).join(' and ')}.`
  if (t.channel !== 'sms' && !(t.subject ?? '').trim()) errors.subject = 'Emails need a subject line.'
  return errors
}

export function originalTemplate(id: TemplateId) {
  return seedTemplates().find((t) => t.id === id)
}

export function saveTemplate(id: TemplateId, patch: Pick<MessageTemplate, 'channel' | 'subject' | 'body'>, adminId: string) {
  db.update((d) => {
    const t = d.messageTemplates.find((x) => x.id === id)
    if (!t) return
    const changed = [t.channel !== patch.channel && 'channel', (t.subject ?? '') !== (patch.subject ?? '') && 'subject', t.body !== patch.body && 'text'].filter(Boolean).join(', ')
    t.channel = patch.channel
    t.subject = patch.channel === 'sms' ? t.subject : patch.subject
    t.body = patch.body
    t.updatedAt = new Date().toISOString()
    t.updatedBy = d.users.find((u) => u.id === adminId)?.name ?? 'Admin'
    audit(d, adminId, 'settings', 'Edited message template', t.name, '/admin/settings', changed ? `Changed ${changed}` : undefined)
  })
}

export function setMaintenance(on: boolean, message: string, until: string | undefined, adminId: string) {
  db.update((d) => {
    d.settings.maintenance = { on, message, until }
    audit(d, adminId, 'settings', on ? 'Turned on maintenance mode' : 'Turned off maintenance mode', 'Student and parent app', '/admin/settings', on ? message : undefined)
  })
}

export function saveGeneral(next: AppSettings, adminId: string) {
  db.update((d) => {
    const prev = d.settings
    const changes = [
      prev.maintenance.message !== next.maintenance.message && 'maintenance message',
      (prev.maintenance.until ?? '') !== (next.maintenance.until ?? '') && 'maintenance end time',
      prev.supportEmail !== next.supportEmail && 'support email',
      prev.supportPhone !== next.supportPhone && 'support phone',
      prev.inactiveAfterDays !== next.inactiveAfterDays && `"needs attention" after ${next.inactiveAfterDays} days`,
    ].filter(Boolean) as string[]
    d.settings = { ...next, maintenance: { ...next.maintenance, on: prev.maintenance.on } }
    if (changes.length) audit(d, adminId, 'settings', 'Updated settings', changes.join(', '), '/admin/settings')
  })
}
