import type { Weekday } from '@/data/types'

/** All sample data is relative to today, so the demo always looks current. */

const IDX: Record<Weekday, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const NAMES: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const nowISO = () => new Date().toISOString()

function at(d: Date, hour = 10, minute = 0) {
  const x = new Date(d)
  x.setHours(hour, minute, 0, 0)
  return x
}

export function daysAgo(n: number, hour = 10, minute = 0) {
  const now = new Date()
  const d = new Date()
  d.setDate(d.getDate() - n)
  const t = at(d, hour, minute)
  // "Today at 9 pm" is still in the future early in the day: move it to just before now,
  // keeping later hours more recent, so nothing reads "in 4 hours".
  if (n >= 0 && t > now) {
    const back = Math.max(2, Math.round((24 * 60 - (hour * 60 + minute)) / 6))
    const startOfToday = at(now, 0, 0).getTime()
    return new Date(Math.min(now.getTime() - 1000, Math.max(startOfToday, now.getTime() - back * 60000))).toISOString()
  }
  return t.toISOString()
}

export function daysFromNow(n: number, hour = 10, minute = 0) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return at(d, hour, minute).toISOString()
}

export function weekdayOf(iso: string | Date = new Date()): Weekday {
  return NAMES[new Date(iso).getDay()]
}

/** The most recent date (strictly before today unless includeToday) that falls on `day`. */
export function lastWeekday(day: Weekday, weeksBack = 0, includeToday = false, hour = 10) {
  const d = new Date()
  let diff = (d.getDay() - IDX[day] + 7) % 7
  if (diff === 0 && !includeToday) diff = 7
  d.setDate(d.getDate() - diff - weeksBack * 7)
  return at(d, hour).toISOString()
}

/** The next date on `day` (today counts). */
export function nextWeekday(day: Weekday, hour = 9) {
  const d = new Date()
  const diff = (IDX[day] - d.getDay() + 7) % 7
  d.setDate(d.getDate() + diff)
  return at(d, hour).toISOString()
}

/** Monday of the current week. */
export function startOfWeek(iso: string | Date = new Date()) {
  const d = new Date(iso)
  const diff = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - diff)
  return at(d, 0).toISOString()
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function isSameDay(a: string | Date, b: string | Date) {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}
