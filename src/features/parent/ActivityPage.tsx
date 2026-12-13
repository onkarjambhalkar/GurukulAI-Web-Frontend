import { useSearchParams } from 'react-router'
import { BookOpen, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Coffee, Flag, LogIn, PenLine, PlayCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ActivityEvent } from '@/data/types'
import { Card, CardHeader } from '@/components/ui/card'
import { IconButton } from '@/components/ui/button'
import { formatMinutes, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ACTIVITY_LABEL, activityValue, addDays, shortMinutes, isThisWeek, mondayOf, parseWeekKey, startOfDay, useChild, weekKey, weekLabel, weekSummary } from './data'
import { NoChild, ParentHeader } from './parts'

const TYPE_ICON: Record<ActivityEvent['type'], ReactNode> = {
  textbook: <BookOpen />,
  notes: <PenLine />,
  video: <PlayCircle />,
  practice: <Flag />,
  test: <ClipboardCheck />,
  login: <LogIn />,
}

const TYPE_TONE: Record<ActivityEvent['type'], string> = {
  textbook: 'bg-info-subtle text-info-text',
  notes: 'bg-info-subtle text-info-text',
  video: 'bg-primary-50 text-primary-700',
  practice: 'bg-gold-50 text-gold-700',
  test: 'bg-success-subtle text-success-text',
  login: 'bg-gray-100 text-ink-3',
}

const WEEKS_BACK = 8

function dayKey(d: Date) {
  return weekKey(d)
}

/** PA-02 Daily activity: week strip and, for the chosen day, a timeline of what the child did. View only. */
export default function ActivityPage() {
  usePageMeta({ title: 'Daily activity', hideDesktopTitle: true })
  const { children, child, setChild } = useChild()
  const [params, setParams] = useSearchParams()
  const thisMonday = mondayOf()
  const monday = parseWeekKey(params.get('week') ?? undefined) ?? thisMonday
  const safeMonday = monday > thisMonday ? thisMonday : monday
  const today = startOfDay(new Date())
  const dayFromUrl = (() => {
    const k = params.get('day')
    if (!k || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return null
    const [y, m, d] = k.split('-').map(Number)
    return new Date(y, m - 1, d)
  })()

  const w = useDb((d) => (child ? weekSummary(d, child.id, safeMonday) : null), [child?.id, safeMonday.getTime()])
  if (!child || !w) return <NoChild />

  const inWeek = (x: Date) => x >= safeMonday && x < addDays(safeMonday, 7)
  const defaultDay = isThisWeek(safeMonday) ? today : [...w.days].reverse().find((x) => x.minutes > 0)?.date ?? addDays(safeMonday, 6)
  const selected = dayFromUrl && inWeek(dayFromUrl) && dayFromUrl <= today ? dayFromUrl : defaultDay
  const selDay = w.days.find((x) => x.date.getTime() === startOfDay(selected).getTime())!
  const events = w.events.filter((e) => startOfDay(e.at).getTime() === selDay.date.getTime()).sort((a, b) => a.at.localeCompare(b.at))
  const oldest = addDays(thisMonday, -7 * WEEKS_BACK)
  const max = Math.max(60, ...w.days.map((x) => x.minutes))

  function go(weeks: number) {
    const m = addDays(safeMonday, weeks * 7)
    const next = new URLSearchParams(params)
    next.set('week', weekKey(m))
    next.delete('day')
    setParams(next, { replace: true })
  }
  function pick(date: Date) {
    const next = new URLSearchParams(params)
    next.set('week', weekKey(safeMonday))
    next.set('day', dayKey(date))
    setParams(next, { replace: true })
  }

  const byType = (['notes', 'video', 'practice', 'test'] as const).map((t) => ({
    type: t,
    minutes: w.events.filter((e) => e.type === t || (t === 'notes' && e.type === 'textbook')).reduce((s, e) => s + e.minutes, 0),
  }))

  return (
    <div className="space-y-6">
      <ParentHeader title="Daily activity" subtitle={`What ${child.first} studied, day by day.`} children={children} child={child} onChild={setChild} />

      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <IconButton label="Previous week" variant="secondary" onClick={() => go(-1)} disabled={safeMonday <= oldest}>
            <ChevronLeft />
          </IconButton>
          <div className="text-center">
            <p className="font-display text-lg font-semibold text-ink">{weekLabel(safeMonday)}</p>
            <p className="text-caption text-ink-3">
              {isThisWeek(safeMonday) ? 'This week' : 'Week'} · <span className="tabular">{formatMinutes(w.minutes)}</span> · {w.activeDays} {w.activeDays === 1 ? 'day' : 'days'} active
            </p>
          </div>
          <IconButton label="Next week" variant="secondary" onClick={() => go(1)} disabled={isThisWeek(safeMonday)}>
            <ChevronRight />
          </IconButton>
        </div>

        <div role="radiogroup" aria-label="Choose a day" className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-3">
          {w.days.map((x) => {
            const sel = x.date.getTime() === selDay.date.getTime()
            const isToday = x.date.getTime() === today.getTime()
            return (
              <button
                key={x.date.toISOString()}
                type="button"
                role="radio"
                aria-checked={sel}
                disabled={x.future}
                onClick={() => pick(x.date)}
                aria-label={`${x.date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}: ${x.future ? 'not yet' : formatMinutes(x.minutes)}`}
                className={cn(
                  'flex flex-col items-center rounded-2xl border-2 px-1 pb-2 pt-2.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                  sel ? 'border-primary-600 bg-primary-50' : 'border-transparent hover:bg-gray-50',
                )}
              >
                <span className={cn('text-caption font-semibold', sel ? 'text-primary-700' : 'text-ink-3')}>{x.date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                <span className={cn('tabular mt-0.5 font-display text-lg font-semibold', sel ? 'text-primary-700' : 'text-ink')}>{x.date.getDate()}</span>
                <span className="mt-2 flex h-12 w-full max-w-8 items-end overflow-hidden rounded-md bg-gray-100" aria-hidden>
                  <span className={cn('w-full rounded-md', sel ? 'bg-primary-600' : 'bg-primary-300')} style={{ height: `${x.minutes ? Math.max(8, (x.minutes / max) * 100) : 0}%` }} />
                </span>
                <span className="tabular mt-1 text-[11px] font-semibold text-ink-3">{x.future ? '' : x.minutes ? shortMinutes(x.minutes) : '—'}</span>
                {isToday && <span className="sr-only">(today)</span>}
              </button>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="t-h3 text-ink">{selDay.date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <p className="text-sm text-ink-3">{selDay.date.getTime() === today.getTime() ? 'Today so far' : events.length ? `${events.length} ${events.length === 1 ? 'activity' : 'activities'}` : 'No study'}</p>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-ink-2">
              <Clock className="size-4 text-ink-3" aria-hidden /> Total <span className="tabular font-display text-xl font-semibold text-ink">{formatMinutes(selDay.minutes)}</span>
            </p>
          </div>

          {events.length ? (
            <ol className="relative mt-5 space-y-1 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-line">
              {events.map((e) => {
                const v = activityValue(e)
                return (
                  <li key={e.id} className="relative flex gap-4 py-2.5">
                    <span className={cn('relative z-10 flex size-10 shrink-0 items-center justify-center rounded-xl ring-4 ring-card [&_svg]:size-[18px]', TYPE_TONE[e.type])} aria-hidden>
                      {TYPE_ICON[e.type]}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">
                        <span className="tabular">{formatTime(e.at)}</span> · {ACTIVITY_LABEL[e.type]}
                      </p>
                      <p className="mt-0.5 font-semibold text-ink">{e.title}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-ink-2">
                        {v && <span>{v}</span>}
                        <span className="tabular text-ink-3">{formatMinutes(e.minutes)}</span>
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="mt-5 flex flex-col items-center rounded-2xl bg-gray-50 px-6 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-card text-ink-3 shadow-card">
                <Coffee className="size-6" aria-hidden />
              </span>
              <p className="mt-3 font-semibold text-ink">No study on this day</p>
              <p className="mt-1 max-w-sm text-sm text-ink-3">
                {selDay.date.getTime() === today.getTime() ? `${child.first} has not opened GurukulAI yet today.` : 'Rest days happen. If there are several in a row, an alert shows on the Overview.'}
              </p>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="This week by activity" subtitle={weekLabel(safeMonday)} />
          <ul className="mt-4 space-y-3">
            {byType.map((t) => (
              <li key={t.type} className="flex items-center gap-3">
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-4', TYPE_TONE[t.type])} aria-hidden>
                  {TYPE_ICON[t.type]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-ink">{{ notes: 'Notes and textbook', video: 'Videos', practice: 'Practice', test: 'Tests' }[t.type]}</span>
                    <span className="tabular text-ink-2">{formatMinutes(t.minutes)}</span>
                  </div>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                    <span className="block h-full rounded-full bg-primary-500" style={{ width: `${w.minutes ? (t.minutes / w.minutes) * 100 : 0}%` }} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-line pt-3 text-caption text-ink-3">You see what {child.first} studied and for how long, not the answers given.</p>
        </Card>
      </div>
    </div>
  )
}
