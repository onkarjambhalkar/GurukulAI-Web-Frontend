import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight, ClipboardList, Sparkles, TrendingDown } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type SubjectId } from '@/data/types'
import { scoreSeries, strongTopics, subjectsOfStudent, weakTopics } from '@/data/services/students'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { LineTrend, SUBJECT_COLOR } from '@/components/common/charts'
import { MasteryBadge } from '@/components/common/mastery'
import { formatDate, formatDayMonth } from '@/lib/format'
import { cn } from '@/lib/utils'
import { planProgress, testRows, useChild, type ChildInfo, type WeekTest } from './data'
import { Change, NoChild, ParentHeader } from './parts'

function resultsData(d: DB, child: ChildInfo) {
  const rows = testRows(d, child.id)
  const subjects = subjectsOfStudent(d, child.id)
  const hasCombined = rows.some((r) => r.subject === 'combined')
  const series: (SubjectId | 'combined')[] = [...subjects, ...(hasCombined ? (['combined'] as const) : [])]
  const dates = [...new Set(rows.map((r) => r.date.slice(0, 10)))].sort()
  const chart = dates.map((date) => {
    const point: Record<string, string | number | null> = { date: formatDayMonth(date) }
    for (const s of series) {
      const x = scoreSeries(d, child.id, s).find((p) => p.date.slice(0, 10) === date)
      point[s] = x && !x.missed ? x.score : null
    }
    return point
  })
  const groups: { date: string; rows: WeekTest[] }[] = []
  for (const r of rows) {
    const key = r.date.slice(0, 10)
    const g = groups.find((x) => x.date === key)
    if (g) g.rows.push(r)
    else groups.push({ date: key, rows: [r] })
  }
  const plan = planProgress(d, child.id).plan
  return { rows, series, chart, groups, strong: strongTopics(d, child.id, 3), weak: weakTopics(d, child.id, { limit: 3 }), plan }
}

/** PA-03 Results and progress: weekly test list, score trend per subject, strongest and weakest topics. */
export default function ResultsPage() {
  usePageMeta({ title: 'Results', hideDesktopTitle: true })
  const [all, setAll] = useState(false)
  const { children, child, setChild } = useChild()
  const r = useDb((d) => (child ? resultsData(d, child) : null), [child?.id])
  if (!child || !r) return <NoChild />

  if (!r.rows.length) {
    return (
      <div className="space-y-6">
        <ParentHeader title="Results and progress" children={children} child={child} onChild={setChild} />
        <Card>
          <EmptyState icon={<ClipboardList />} title="No weekly tests yet" body={`${child.first}'s first weekly test results show here, with a trend for each subject as more tests come in.`} />
        </Card>
      </div>
    )
  }

  const first = r.chart[0]
  const last = r.chart[r.chart.length - 1]
  const summary = r.series
    .map((s) => `${s === 'combined' ? 'Combined' : SUBJECT_NAME[s]} from ${first[s] ?? 'no score'} to ${last[s] ?? 'no score'}`)
    .join('; ')

  return (
    <div className="space-y-6">
      <ParentHeader title="Results and progress" subtitle={`${child.first}'s weekly test scores, out of 100.`} children={children} child={child} onChild={setChild} />

      <Card>
        <CardHeader title="Score trend" subtitle={`Last ${r.chart.length} weekly tests`} />
        <LineTrend
          className="mt-4"
          data={r.chart}
          xKey="date"
          lines={r.series.map((s) => ({ key: s, label: s === 'combined' ? 'Combined' : SUBJECT_NAME[s], color: SUBJECT_COLOR[s] }))}
          target={r.plan ? { value: r.plan.to, label: `${SUBJECT_NAME[r.plan.subject]} target ${r.plan.to}` } : undefined}
          yDomain={[0, 100]}
          height={260}
          unit=" / 100"
          summary={`Weekly test scores: ${summary}.`}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section aria-labelledby="tests-title" className="min-w-0">
          <h2 id="tests-title" className="t-h3 text-ink">
            Weekly tests
          </h2>
          <div className="mt-3 space-y-4">
            {(all ? r.groups : r.groups.slice(0, 3)).map((g) => (
              <div key={g.date} className="overflow-hidden rounded-card border border-line bg-card shadow-card">
                <p className="border-b border-line bg-gray-50 px-5 py-2.5 text-sm font-semibold text-ink-2">{formatDate(g.date, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <ul className="divide-y divide-line">
                  {g.rows.map((t) => (
                    <li key={t.subject + t.date}>
                      <Row t={t} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {r.groups.length > 3 && (
              <Button variant="secondary" className="w-full" onClick={() => setAll(!all)} aria-expanded={all}>
                {all ? 'Show fewer weeks' : `Show ${r.groups.length - 3} older ${r.groups.length - 3 === 1 ? 'week' : 'weeks'}`}
              </Button>
            )}
          </div>
        </section>

        <aside className="min-w-0 space-y-6" aria-label="Topics">
          <TopicList
            title="Strongest topics"
            icon={<Sparkles className="size-5 text-success" aria-hidden />}
            empty={`No strong topics yet. They show once ${child.first} scores well in a topic a few times.`}
            items={r.strong.map((x) => ({ key: x.topic.id, name: x.topic.name, chapter: x.chapter.name, subject: x.chapter.subject, mastery: x.mastery }))}
          />
          <TopicList
            title="Topics to work on"
            icon={<TrendingDown className="size-5 text-warning-text" aria-hidden />}
            empty="No weak topics right now."
            items={r.weak.map((x) => ({ key: x.topic.id, name: x.topic.name, chapter: x.chapter.name, subject: x.chapter.subject, mastery: x.mastery, note: `Carries about ${x.chapter.weightage} ${x.chapter.weightage === 1 ? 'mark' : 'marks'} in the exam` }))}
            foot={`These are in ${child.first}'s study plan. Practice moves them up.`}
          />
        </aside>
      </div>
    </div>
  )
}

function Row({ t }: { t: WeekTest }) {
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: SUBJECT_COLOR[t.subject] }} aria-hidden />
        <span className="min-w-0">
          <span className="block font-semibold text-ink">{t.name}</span>
          <span className="block text-caption text-ink-3">{t.subject === 'combined' ? 'All subjects, 3 hours' : 'Weekly test'}</span>
        </span>
      </span>
      {t.missed ? (
        <Badge tone="danger" dot>
          Missed
        </Badge>
      ) : (
        <span className="flex items-center gap-4">
          <Change value={t.change} className="hidden sm:inline-flex" />
          <span className="tabular text-right">
            <span className="font-display text-xl font-semibold text-ink">{t.score}</span>
            <span className="text-sm text-ink-3"> / {t.max}</span>
            <Change value={t.change} className="flex justify-end sm:hidden" />
          </span>
        </span>
      )}
      {t.attemptId && !t.missed && <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />}
    </>
  )
  const cls = 'flex items-center gap-3 px-5 py-3.5'
  return t.attemptId && !t.missed ? (
    <Link to={`/parent/results/${t.attemptId}`} className={cn(cls, 'transition-colors hover:bg-gray-50')} aria-label={`${t.name}: ${t.score} out of ${t.max}. Open summary`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function TopicList({ title, icon, items, empty, foot }: { title: string; icon: ReactNode; items: { key: string; name: string; chapter: string; subject: SubjectId; mastery: number; note?: string }[]; empty: string; foot?: string }) {
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
        {icon} {title}
      </h2>
      {items.length ? (
        <ul className="mt-3 divide-y divide-line">
          {items.map((x) => (
            <li key={x.key} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug text-ink">{x.name}</p>
                  <p className="mt-0.5 text-caption text-ink-3">
                    {SUBJECT_NAME[x.subject]} · {x.chapter}
                  </p>
                  {x.note && <p className="mt-1 text-caption text-ink-2">{x.note}</p>}
                </div>
                <MasteryBadge value={x.mastery} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-3">{empty}</p>
      )}
      {foot && items.length > 0 && <p className="mt-2 border-t border-line pt-3 text-caption text-ink-3">{foot}</p>}
    </Card>
  )
}
