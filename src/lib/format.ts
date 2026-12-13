/** Formatting helpers. Indian locale for numbers, money and dates. */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('en-IN')

export const formatINR = (rupees: number) => inr.format(rupees)
export const formatNumber = (n: number) => num.format(n)

export function formatDate(iso: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return d.toLocaleDateString('en-IN', opts)
}

/** "14 Dec" */
export const formatDayMonth = (iso: string | Date) => formatDate(iso, { day: 'numeric', month: 'short' })

/** "Sun, 14 Dec" */
export const formatWeekdayDate = (iso: string | Date) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })

export function formatTime(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

/** 75 -> "1 h 15 m", 40 -> "40 min" */
export function formatMinutes(min: number) {
  const m = Math.round(min)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} m` : `${h} h`
}

/** Seconds -> "mm:ss" or "h:mm:ss" */
export function formatClock(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`
}

/** "2 h ago", "3 days ago", "just now" */
export function formatRelative(iso: string | Date, now = new Date()) {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  const diff = (now.getTime() - d.getTime()) / 1000
  const future = diff < 0
  const a = Math.abs(diff)
  const unit = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`
  let s: string
  if (a < 60) return 'just now'
  else if (a < 3600) s = unit(Math.floor(a / 60), 'min')
  else if (a < 86400) s = unit(Math.floor(a / 3600), 'hour')
  else if (a < 86400 * 30) s = unit(Math.floor(a / 86400), 'day')
  else return formatDate(d)
  return future ? `in ${s}` : `${s} ago`
}

/** Signed number: +9, −3, 0 (uses a real minus sign) */
export function signed(n: number, digits = 0) {
  const v = Number(n.toFixed(digits))
  if (v > 0) return `+${v}`
  if (v < 0) return `−${Math.abs(v)}`
  return '0'
}

export function percent(n: number, digits = 0) {
  return `${(n * 100).toFixed(digits)}%`
}

export function maskMobile(mobile: string) {
  const d = mobile.replace(/\D/g, '').slice(-10)
  return `+91 ${d.slice(0, 2)}••• ••${d.slice(-3)}`
}

export function maskEmail(email: string) {
  const [u, dom] = email.split('@')
  if (!dom) return email
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${dom}`
}
