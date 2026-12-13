import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Download, Lightbulb, Share2 } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME } from '@/data/types'
import { weakTopics } from '@/data/services/students'
import { Button, IconButton } from '@/components/ui/button'
import { Logo } from '@/components/ui/misc'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatDate, formatMinutes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SUPPORT_EMAIL } from '@/features/public/legal/types'
import { addDays, adviceFor, shortMinutes, isThisWeek, mondayOf, parseWeekKey, planProgress, useChild, weekKey, weekLabel, weekSummary, type ChildInfo } from './data'
import { Change, NoChild, TimeChange } from './parts'

const WEEKS_BACK = 8

function reportData(d: DB, child: ChildInfo, monday: Date) {
  const w = weekSummary(d, child.id, monday)
  const end = addDays(monday, 7)
  const plans = d.plans
    .filter((p) => p.studentId === child.id && p.status !== 'under_review' && p.status !== 'sent_back' && new Date(p.weekStart) < end)
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
  const plan = plans[0] ?? null
  const current = isThisWeek(monday) ? planProgress(d, child.id) : null
  const weak = weakTopics(d, child.id, { limit: 1 })[0]
  return { w, plan, current, advice: adviceFor(child, w, weak?.topic.name) }
}

/** PA-07 Weekly report: one printable page with time studied, test scores, plan progress and one line of advice. */
export default function WeeklyReportPage() {
  const { week = 'latest' } = useParams()
  const navigate = useNavigate()
  const { child } = useChild()
  const thisMonday = mondayOf()
  const lastMonday = addDays(thisMonday, -7)
  const parsed = week === 'latest' ? lastMonday : parseWeekKey(week)
  const monday = !parsed || parsed > thisMonday ? lastMonday : parsed
  const r = useDb((d) => (child ? reportData(d, child, monday) : null), [child?.id, monday.getTime()])
  usePageMeta({ title: 'Weekly report', back: '/parent', hideDesktopTitle: true })
  if (!child || !r) return <NoChild />

  const oldest = addDays(thisMonday, -7 * WEEKS_BACK)
  const go = (n: number) => navigate(`/parent/reports/${weekKey(addDays(monday, n * 7))}`, { replace: true })
  const timeChange = r.w.prevMinutes ? r.w.minutes - r.w.prevMinutes : null
  const max = Math.max(60, ...r.w.days.map((x) => x.minutes))
  const sunday = addDays(monday, 6)
  const partial = isThisWeek(monday)

  async function share() {
    const url = `${window.location.origin}/parent/reports/${weekKey(monday)}`
    const title = `${child!.first}'s weekly report, ${weekLabel(monday)}`
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title} on GurukulAI`, url })
        return
      } catch {
        /* closed by the user */
        return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copied', { description: 'Paste it in WhatsApp or email. Opening it needs a GurukulAI parent login.' })
    } catch {
      toast.error('Could not copy the link. Copy it from the address bar instead.')
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconButton label="Previous week" variant="secondary" onClick={() => go(-1)} disabled={monday <= oldest}>
            <ChevronLeft />
          </IconButton>
          <div className="min-w-[132px] text-center">
            <p className="font-display font-semibold text-ink">{weekLabel(monday)}</p>
            <p className="text-caption text-ink-3">{partial ? 'This week so far' : monday.getTime() === lastMonday.getTime() ? 'Last week' : 'Weekly report'}</p>
          </div>
          <IconButton label="Next week" variant="secondary" onClick={() => go(1)} disabled={isThisWeek(monday)}>
            <ChevronRight />
          </IconButton>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" leftIcon={<Share2 />} onClick={share}>
            Share
          </Button>
          <Button leftIcon={<Download />} onClick={() => window.print()}>
            Download PDF
          </Button>
        </div>
      </div>

      <article className="print-area overflow-hidden rounded-3xl border border-line bg-card shadow-raised print:rounded-none print:border-0 print:shadow-none" aria-labelledby="report-title">
        <header className="bg-brand-gradient px-6 py-6 text-white sm:px-8 print:bg-none print:text-ink">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <Logo onDark className="h-9" />
            <p className="text-right text-sm text-white/80 print:text-ink-3">
              Weekly report
              <span className="block font-semibold text-white print:text-ink">
                {formatDate(monday, { day: 'numeric', month: 'short' })} – {formatDate(sunday, { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </p>
          </div>
          <h1 id="report-title" className="mt-5 font-display text-2xl font-semibold sm:text-[28px]">
            {child.name}
          </h1>
          <p className="text-sm text-white/80 print:text-ink-3">
            Class {child.classLevel} · {child.examName} · {child.group}
            {partial && ' · week in progress'}
          </p>
        </header>

        <div className="space-y-7 px-6 py-6 sm:px-8">
          <section aria-label="The week in numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Num label="Time studied" value={formatMinutes(r.w.minutes)} foot={timeChange == null ? undefined : <TimeChange minutes={timeChange} />} />
            <Num label="Days active" value={`${r.w.activeDays} / 7`} />
            <Num label="Tests taken" value={String(r.w.tests.filter((t) => !t.missed).length)} foot={r.w.tests.some((t) => t.missed) ? <span className="text-danger-text">{r.w.tests.filter((t) => t.missed).length} missed</span> : undefined} />
            <Num label="Practice sessions" value={String(r.w.counts.practice)} foot={`${r.w.counts.videos} videos · ${r.w.counts.notes} notes`} />
          </section>

          <section aria-labelledby="time-title">
            <h2 id="time-title" className="text-sm font-semibold uppercase tracking-wide text-ink-3">
              Study time by day
            </h2>
            <ol className="mt-3 grid h-28 grid-cols-7 items-end gap-2 sm:gap-4">
              {r.w.days.map((x) => (
                <li key={x.date.toISOString()} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="tabular text-[11px] font-semibold text-ink-3">{x.future ? '' : x.minutes ? shortMinutes(x.minutes) : '0'}</span>
                  <span className={cn('w-full max-w-9 rounded-t-md', x.minutes ? 'bg-primary-500 print:bg-gray-500' : 'h-1 bg-gray-200')} style={x.minutes ? { height: `${Math.max(6, (x.minutes / max) * 100)}%` } : undefined} aria-hidden />
                  <span className="text-caption font-semibold text-ink-3">
                    {x.date.toLocaleDateString('en-IN', { weekday: 'short' })}
                    <span className="sr-only">: {formatMinutes(x.minutes)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="tests-title">
            <h2 id="tests-title" className="text-sm font-semibold uppercase tracking-wide text-ink-3">
              Weekly test scores
            </h2>
            {r.w.tests.length ? (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-caption text-ink-3">
                    <th scope="col" className="py-2 font-semibold">Subject</th>
                    <th scope="col" className="py-2 text-right font-semibold">Score</th>
                    <th scope="col" className="py-2 text-right font-semibold">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.w.tests.map((t) => (
                    <tr key={t.subject + t.date}>
                      <td className="py-2.5">
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <span className="size-2.5 rounded-full" style={{ background: SUBJECT_COLOR[t.subject] }} aria-hidden />
                          {t.name}
                        </span>
                      </td>
                      <td className="tabular py-2.5 text-right">{t.missed ? <span className="font-semibold text-danger-text">Missed</span> : <><span className="font-semibold text-ink">{t.score}</span><span className="text-ink-3"> / {t.max}</span></>}</td>
                      <td className="py-2.5 text-right">{t.missed ? '—' : <Change value={t.change} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-3 rounded-2xl bg-gray-50 p-4 text-sm text-ink-2">{partial ? `This week's tests are on ${child.first}'s test day. Scores appear here once they are submitted.` : 'No weekly test this week.'}</p>
            )}
          </section>

          <section aria-labelledby="plan-title">
            <h2 id="plan-title" className="text-sm font-semibold uppercase tracking-wide text-ink-3">
              Study plan
            </h2>
            {r.plan ? (
              <div className="mt-3 rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">
                    {SUBJECT_NAME[r.plan.subject]}: {r.plan.from} → {r.plan.to} marks
                  </p>
                  <p className="text-sm text-ink-2">
                    {r.plan.resultScore != null
                      ? r.plan.resultScore >= r.plan.to
                        ? `Reached with ${r.plan.resultScore}`
                        : `Scored ${r.plan.resultScore}, ${r.plan.to - r.plan.resultScore} short`
                      : r.current
                        ? `${r.current.done} of ${r.current.total} tasks done`
                        : 'In progress'}
                  </p>
                </div>
                {r.current && r.current.total > 0 && (
                  <span className="mt-3 block h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                    <span className="block h-full rounded-full bg-success" style={{ width: `${r.current.pct}%` }} />
                  </span>
                )}
                {r.plan.approvedByName && <p className="mt-2 text-caption text-ink-3">Approved by mentor {r.plan.approvedByName}</p>}
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink-2">No study plan this week.</p>
            )}
          </section>

          <section aria-labelledby="advice-title" className="flex items-start gap-3 rounded-2xl bg-gold-50 p-4 print:border print:border-line">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-gold-700" aria-hidden />
            <div>
              <h2 id="advice-title" className="font-semibold text-ink">
                Tip for the week ahead
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">{r.advice}</p>
            </div>
          </section>
        </div>

        <footer className="border-t border-line px-6 py-4 text-caption text-ink-3 sm:px-8">
          Made by GurukulAI on {formatDate(new Date())}. Questions? Write to {SUPPORT_EMAIL}. Parents see scores and topics, never individual answers.
        </footer>
      </article>

      <p className="no-print text-center text-sm text-ink-3">
        Sent every Monday by SMS{' '}
        <Link to="/settings#notifications" className="font-semibold text-primary-700 hover:underline">
          and email
        </Link>
        .
      </p>
    </div>
  )
}

function Num({ label, value, foot }: { label: string; value: string; foot?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-gray-50 p-3.5 print:border print:border-line print:bg-white">
      <p className="text-caption text-ink-3">{label}</p>
      <p className="tabular mt-0.5 font-display text-2xl font-semibold text-ink">{value}</p>
      {foot && <div className="mt-0.5 text-caption text-ink-3">{foot}</div>}
    </div>
  )
}
