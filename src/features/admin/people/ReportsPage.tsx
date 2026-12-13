import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BarChart3, BookOpenCheck, CalendarRange, Clock3, GraduationCap, IndianRupee, Target, TrendingDown, Users } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ActivityType, ExamId, SubjectId } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { Bars, LineTrend, SERIES, SUBJECT_COLOR } from '@/components/common/charts'
import { MasteryBar } from '@/components/common/mastery'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/field'
import { StatTile } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { formatDate, formatINR, formatMinutes } from '@/lib/format'
import { addDays, mondayOf, startOfDay, weekLabel } from '../data'
import { AdminHeader, ExportButton, FilterSelect, exportCsv } from '../parts'

type Range = '4' | '8' | '12' | 'custom'
const EXAMS: ExamId[] = ['JEE', 'NEET', 'CET']
const TYPE_LABEL: Partial<Record<ActivityType, string>> = { textbook: 'Textbook', notes: 'Notes', video: 'Videos', practice: 'Practice', test: 'Tests' }
const TYPE_COLOR: Partial<Record<ActivityType, string>> = { textbook: '#0B1437', notes: SERIES[0], video: SERIES[1], practice: SERIES[2], test: SERIES[3] }
const EXAM_COLOR: Record<ExamId, string> = { JEE: SERIES[0], NEET: SERIES[3], CET: SERIES[1] }
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** AD-18 Reports: engagement, learning, test scores and revenue for a date range. */
export default function ReportsPage() {
  usePageMeta({ title: 'Reports', hideDesktopTitle: true })
  const [range, setRange] = useState<Range>('4')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [fromStr, setFromStr] = useState(() => isoDay(addDays(mondayOf(), -21)))
  const [toStr, setToStr] = useState(() => isoDay(startOfDay()))

  const { from, to, weeks, rangeError } = useMemo(() => {
    if (range !== 'custom') {
      const n = Number(range)
      const first = addDays(mondayOf(), -7 * (n - 1))
      return { from: first, to: addDays(startOfDay(), 1), weeks: Array.from({ length: n }, (_, i) => addDays(first, i * 7)), rangeError: undefined }
    }
    const f = new Date(`${fromStr}T00:00:00`)
    const t = addDays(new Date(`${toStr}T00:00:00`), 1)
    if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime())) return { from: f, to: t, weeks: [] as Date[], rangeError: 'Pick both dates.' }
    if (f >= t) return { from: f, to: t, weeks: [] as Date[], rangeError: 'The start date must be before the end date.' }
    const ws: Date[] = []
    for (let m = mondayOf(f); m < t && ws.length < 60; m = addDays(m, 7)) ws.push(m)
    return { from: f, to: t, weeks: ws, rangeError: undefined }
  }, [range, fromStr, toStr])

  const r = useDb(
    (d) => {
      const inRange = (iso: string) => {
        const x = new Date(iso)
        return x >= from && x < to
      }
      const students = d.students.filter((s) => (exam === 'all' || s.exam === exam) && d.users.find((u) => u.id === s.userId)?.status === 'active')
      const ids = new Set(students.map((s) => s.userId))
      const examOf = new Map(d.students.map((s) => [s.userId, s.exam]))
      const acts = d.activity.filter((a) => ids.has(a.studentId) && inRange(a.at))
      const scores = d.weeklyScores.filter((w) => ids.has(w.studentId) && w.subject !== 'combined' && inRange(w.date))
      const taken = scores.filter((w) => !w.missed)
      const pays = d.payments.filter((p) => inRange(p.at) && (exam === 'all' || d.pricingPlans.find((x) => x.id === p.planId)?.exam === exam))
      const paid = pays.filter((p) => p.status === 'success')

      const active = new Set([...acts.map((a) => a.studentId), ...taken.map((w) => w.studentId)])
      const minutes = acts.reduce((t, a) => t + a.minutes, 0)
      const weekOf = (iso: string) => {
        const m = mondayOf(iso).getTime()
        return weeks.findIndex((w) => w.getTime() === m)
      }

      // engagement by week and type
      const types: ActivityType[] = ['notes', 'video', 'practice', 'test', 'textbook']
      const usedTypes = types.filter((t) => acts.some((a) => a.type === t))
      const engagement = weeks.map((w) => {
        const row: Record<string, string | number> = { week: weekLabel(w) }
        for (const t of usedTypes) row[t] = 0
        return row
      })
      const activePerWeek = weeks.map(() => new Set<string>())
      for (const a of acts) {
        const i = weekOf(a.at)
        if (i < 0 || a.type === 'login') continue
        engagement[i][a.type] = Math.round(((engagement[i][a.type] as number) + a.minutes / 60) * 10) / 10
        activePerWeek[i].add(a.studentId)
      }
      for (const w of taken) {
        const i = weekOf(w.date)
        if (i >= 0) activePerWeek[i].add(w.studentId)
      }

      // learning: hardest topics by average mastery (at least 3 students)
      const byTopic = new Map<string, { sum: number; n: number; low: number }>()
      for (const m of d.mastery) {
        if (!ids.has(m.studentId) || m.attempts < 1) continue
        const x = byTopic.get(m.topicId) ?? { sum: 0, n: 0, low: 0 }
        x.sum += m.value
        x.n++
        if (m.value < 0.4) x.low++
        byTopic.set(m.topicId, x)
      }
      const topicInfo = new Map<string, { name: string; chapter: string; subject: SubjectId }>()
      for (const c of d.chapters) for (const t of c.topics) topicInfo.set(t.id, { name: t.name, chapter: c.name, subject: c.subject })
      const hardest = [...byTopic.entries()]
        .filter(([, x]) => x.n >= 3)
        .map(([id, x]) => ({ id, ...topicInfo.get(id)!, students: x.n, avg: x.sum / x.n, low: x.low }))
        .filter((x) => x.name)
        .sort((a, b) => a.avg - b.avg)
        .slice(0, 10)
      const subjects: SubjectId[] = ['physics', 'chemistry', 'maths', 'biology']
      const subjectMastery = subjects
        .map((s) => {
          const vals = d.mastery.filter((m) => ids.has(m.studentId) && m.attempts > 0 && topicInfo.get(m.topicId)?.subject === s).map((m) => m.value)
          return { subject: s, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
        })
        .filter((x) => x.avg != null)

      // scores
      const pcts = taken.map((w) => Math.round((w.score / w.max) * 100))
      const spread = Array.from({ length: 10 }, (_, i) => ({ band: i === 9 ? '90–100' : `${i * 10}–${i * 10 + 9}`, students: 0 }))
      for (const p of pcts) spread[Math.min(9, Math.floor(p / 10))].students++
      const sorted = [...pcts].sort((a, b) => a - b)
      const examsShown = exam === 'all' ? EXAMS : [exam]
      const trend = weeks.map((w, wi) => {
        const row: Record<string, string | number | null> = { week: weekLabel(w) }
        for (const e of examsShown) {
          const xs = taken.filter((s) => examOf.get(s.studentId) === e && weekOf(s.date) === wi)
          row[e] = xs.length ? Math.round(xs.reduce((t, s) => t + (s.score / s.max) * 100, 0) / xs.length) : null
        }
        return row
      })

      // revenue
      const revenueWeeks = weeks.map((w) => ({ week: weekLabel(w), student: 0, parent: 0 }))
      for (const p of paid) {
        const i = weekOf(p.at)
        if (i >= 0) revenueWeeks[i][p.payer] = Math.round((revenueWeeks[i][p.payer] + p.amount / 1000) * 10) / 10
      }
      const byPlan = d.pricingPlans
        .map((pl) => ({ name: pl.name, amount: paid.filter((p) => p.planId === pl.id).reduce((t, p) => t + p.amount, 0), count: paid.filter((p) => p.planId === pl.id).length }))
        .filter((x) => x.count)

      return {
        students: students.length,
        active: active.size,
        minutes,
        perActiveWeek: active.size && weeks.length ? minutes / active.size / weeks.length : 0,
        practice: acts.filter((a) => a.type === 'practice').length,
        scheduled: scores.length,
        taken: taken.length,
        missed: scores.length - taken.length,
        engagement,
        usedTypes,
        activePerWeek: weeks.map((w, i) => ({ week: weekLabel(w), active: activePerWeek[i].size })),
        hardest,
        subjectMastery,
        spread,
        avgScore: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
        median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null,
        over50: pcts.length ? pcts.filter((p) => p >= 50).length / pcts.length : null,
        trend,
        examsShown,
        revenue: paid.reduce((t, p) => t + p.amount, 0),
        sales: paid.length,
        failed: pays.filter((p) => p.status === 'failed').length,
        discounts: paid.reduce((t, p) => t + (p.discount ?? 0), 0),
        byParent: paid.filter((p) => p.payer === 'parent').length,
        revenueWeeks,
        byPlan,
        hasData: acts.length + scores.length + pays.length > 0,
      }
    },
    [from.getTime(), to.getTime(), exam, weeks.length],
  )

  const label = range === 'custom' ? `${formatDate(from)} – ${formatDate(addDays(to, -1))}` : `Last ${range} weeks`
  const stamp = `${isoDay(from)}_${isoDay(addDays(to, -1))}`

  return (
    <div className="space-y-6">
      <AdminHeader title="Reports" subtitle="How students study, what they find hardest, how they score and what the business earns. Pick a date range and an exam." />

      <Card className="flex flex-wrap items-end gap-3 py-4 sm:py-4">
        <CalendarRange className="mb-2.5 size-5 text-ink-3" aria-hidden />
        <FilterSelect
          label="Date range"
          value={range}
          onChange={setRange}
          options={[
            { value: '4', label: 'Last 4 weeks' },
            { value: '8', label: 'Last 8 weeks' },
            { value: '12', label: 'Last 12 weeks' },
            { value: 'custom', label: 'Custom dates' },
          ]}
        />
        {range === 'custom' && (
          <>
            <Field label="From" className="w-44">
              {(id) => <Input id={id} type="date" value={fromStr} max={toStr} onChange={(e) => setFromStr(e.target.value)} className="h-9 text-sm" />}
            </Field>
            <Field label="To" className="w-44">
              {(id) => <Input id={id} type="date" value={toStr} min={fromStr} onChange={(e) => setToStr(e.target.value)} className="h-9 text-sm" />}
            </Field>
          </>
        )}
        <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...EXAMS.map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
        <p className="mb-2 ml-auto text-sm text-ink-3">
          {label} · {r.students} students
        </p>
      </Card>

      {rangeError ? (
        <EmptyState icon={<CalendarRange />} title="Check the dates" body={rangeError} />
      ) : !r.hasData ? (
        <EmptyState
          icon={<BarChart3 />}
          title="No data for this range"
          body="Nobody studied, took a test or paid between these dates. Try a wider range."
          action={
            <Button variant="secondary" onClick={() => setRange('4')}>
              Show the last 4 weeks
            </Button>
          }
        />
      ) : (
        <>
          {/* engagement */}
          <section aria-labelledby="eng-title" className="space-y-4">
            <SectionHead
              id="eng-title"
              title="Engagement"
              sub="Who studies, how long and on what."
              onExport={() => exportCsv(`engagement_${stamp}`, r.engagement.map((row, i) => ({ Week: row.week as string, 'Active students': r.activePerWeek[i].active, ...Object.fromEntries(r.usedTypes.map((t) => [`${TYPE_LABEL[t]} (hours)`, row[t] as number])) })))}
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatTile label="Active students" value={`${r.active} of ${r.students}`} icon={<Users />} delta={r.students ? `${Math.round((r.active / r.students) * 100)}% studied at least once` : undefined} />
              <StatTile label="Study time" value={formatMinutes(r.minutes)} icon={<Clock3 />} delta={`${formatMinutes(r.perActiveWeek)} a week per active student`} />
              <StatTile label="Weekly tests taken" value={`${r.taken} of ${r.scheduled}`} icon={<GraduationCap />} delta={r.scheduled ? `${Math.round((r.taken / r.scheduled) * 100)}% · ${r.missed} missed` : 'None scheduled'} />
              <StatTile label="Practice sessions" value={r.practice} icon={<Target />} delta={r.active ? `${(r.practice / r.active).toFixed(1)} per active student` : undefined} />
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader title="Study hours by week" subtitle="Time spent in each part of the app." />
                <Bars
                  className="mt-4"
                  data={r.engagement}
                  xKey="week"
                  stacked
                  unit=" h"
                  bars={r.usedTypes.map((t) => ({ key: t, label: TYPE_LABEL[t]!, color: TYPE_COLOR[t]! }))}
                  summary={`Study hours per week, ${label}.`}
                />
              </Card>
              <Card>
                <CardHeader title="Active students by week" subtitle="Studied or took a test." />
                <Bars className="mt-4" data={r.activePerWeek} xKey="week" bars={[{ key: 'active', label: 'Active students', color: SERIES[0] }]} summary={`Active students per week, ${label}.`} />
              </Card>
            </div>
          </section>

          {/* learning */}
          <section aria-labelledby="learn-title" className="space-y-4">
            <SectionHead
              id="learn-title"
              title="Learning"
              sub="Topics with the lowest average mastery, among students who practised them."
              onExport={() => exportCsv(`hardest-topics_${stamp}`, r.hardest.map((h) => ({ Topic: h.name, Chapter: h.chapter, Subject: SUBJECT_NAME[h.subject], Students: h.students, 'Average mastery': `${Math.round(h.avg * 100)}%`, 'Below 40%': h.low })))}
            />
            <div className="grid gap-4 xl:grid-cols-3">
              <Card padded={false} className="overflow-hidden xl:col-span-2">
                <div className="px-5 pb-3 pt-5">
                  <CardHeader title="Hardest topics" subtitle="Good candidates for better notes, a video or easier practice questions." />
                </div>
                {r.hardest.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <caption className="sr-only">Hardest topics</caption>
                      <thead className="border-y border-line bg-gray-50/70 text-left text-caption font-semibold uppercase tracking-wide text-ink-3">
                        <tr>
                          <th className="px-5 py-2.5">Topic</th>
                          <th className="px-3 py-2.5">Subject</th>
                          <th className="px-3 py-2.5 text-right">Students</th>
                          <th className="px-3 py-2.5 text-right">Below 40%</th>
                          <th className="px-5 py-2.5">Average mastery</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {r.hardest.map((h) => (
                          <tr key={h.id}>
                            <td className="px-5 py-3">
                              <p className="font-semibold text-ink">{h.name}</p>
                              <p className="text-caption text-ink-3">{h.chapter}</p>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full" style={{ background: SUBJECT_COLOR[h.subject] }} aria-hidden />
                                {SUBJECT_NAME[h.subject]}
                              </span>
                            </td>
                            <td className="tabular px-3 py-3 text-right">{h.students}</td>
                            <td className="tabular px-3 py-3 text-right">{h.low}</td>
                            <td className="px-5 py-3">
                              <MasteryBar value={h.avg} className="w-36" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState compact icon={<BookOpenCheck />} title="Not enough practice yet" body="A topic shows here once three or more students have practised it." />
                )}
              </Card>
              <Card>
                <CardHeader title="Mastery by subject" subtitle="Average over every practised topic." />
                <ul className="mt-5 space-y-4">
                  {r.subjectMastery.map((s) => (
                    <li key={s.subject}>
                      <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-ink">
                        <span className="size-2 rounded-full" style={{ background: SUBJECT_COLOR[s.subject] }} aria-hidden />
                        {SUBJECT_NAME[s.subject]}
                      </p>
                      <MasteryBar value={s.avg} />
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-sm text-ink-3">
                  Weak topics feed each student's next plan. See them in{' '}
                  <Link to="/admin/plans" className="font-semibold text-primary-700 hover:underline">
                    Plan review
                  </Link>
                  .
                </p>
              </Card>
            </div>
          </section>

          {/* scores */}
          <section aria-labelledby="score-title" className="space-y-4">
            <SectionHead
              id="score-title"
              title="Weekly test scores"
              sub="Subject papers only; combined papers are reported separately in each student's profile."
              onExport={() => exportCsv(`score-spread_${stamp}`, [...r.spread.map((s) => ({ Score: `${s.band}%`, Papers: s.students })), ...r.trend.map((t) => ({ Score: `Average, week of ${t.week}`, Papers: '', ...Object.fromEntries(r.examsShown.map((e) => [EXAM_META[e].name, t[e] ?? ''])) }))])}
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatTile label="Average score" value={r.avgScore != null ? `${r.avgScore}%` : '—'} icon={<BarChart3 />} delta={`${r.taken} papers`} />
              <StatTile label="Median score" value={r.median != null ? `${r.median}%` : '—'} icon={<Target />} delta="Half the papers scored more" />
              <StatTile label="Scored 50% or more" value={r.over50 != null ? `${Math.round(r.over50 * 100)}%` : '—'} icon={<GraduationCap />} delta="Of papers taken" />
              <StatTile label="Missed papers" value={r.missed} icon={<TrendingDown />} delta={r.scheduled ? `${Math.round((r.missed / r.scheduled) * 100)}% of scheduled` : undefined} to="/admin/weekly-tests" />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader title="Score spread" subtitle="How many papers fell in each score band." />
                <Bars className="mt-4" data={r.spread} xKey="band" bars={[{ key: 'students', label: 'Papers', color: SERIES[0] }]} summary={`Score spread of ${r.taken} papers. Most papers scored ${r.spread.reduce((a, b) => (b.students > a.students ? b : a)).band} percent.`} />
              </Card>
              <Card>
                <CardHeader title="Average by week" subtitle={r.examsShown.length > 1 ? 'Per exam, in percent.' : `${EXAM_META[r.examsShown[0]].name}, in percent.`} />
                <LineTrend className="mt-4" data={r.trend} xKey="week" unit="%" lines={r.examsShown.map((e) => ({ key: e, label: EXAM_META[e].name, color: EXAM_COLOR[e] }))} summary={`Weekly average score per exam, ${label}.`} />
              </Card>
            </div>
          </section>

          {/* revenue */}
          <section aria-labelledby="rev-title" className="space-y-4">
            <SectionHead
              id="rev-title"
              title="Revenue"
              sub="Successful payments, including 18% GST."
              onExport={() => exportCsv(`revenue_${stamp}`, r.revenueWeeks.map((w) => ({ Week: w.week, 'Paid by students (₹)': Math.round(w.student * 1000), 'Paid by parents (₹)': Math.round(w.parent * 1000), 'Total (₹)': Math.round((w.student + w.parent) * 1000) })))}
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatTile label="Revenue" value={formatINR(r.revenue)} icon={<IndianRupee />} delta={`${r.sales} ${r.sales === 1 ? 'payment' : 'payments'}`} to="/admin/payments" />
              <StatTile label="Average payment" value={r.sales ? formatINR(Math.round(r.revenue / r.sales)) : '—'} icon={<IndianRupee />} delta={`${formatINR(r.discounts)} in coupon discounts`} />
              <StatTile label="Paid by parents" value={r.sales ? `${Math.round((r.byParent / r.sales) * 100)}%` : '—'} icon={<Users />} delta={`${r.byParent} of ${r.sales} payments`} />
              <StatTile label="Failed payments" value={r.failed} icon={<TrendingDown />} delta="Bank or card declined" />
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader title="Revenue by week" subtitle="In thousand rupees (₹k), by who paid." />
                <Bars
                  className="mt-4"
                  data={r.revenueWeeks}
                  xKey="week"
                  stacked
                  unit="k"
                  bars={[
                    { key: 'student', label: 'Students', color: SERIES[0] },
                    { key: 'parent', label: 'Parents', color: SERIES[1] },
                  ]}
                  summary={`Revenue per week, ${label}: ${formatINR(r.revenue)} in all.`}
                />
              </Card>
              <Card>
                <CardHeader title="By plan" />
                {r.byPlan.length ? (
                  <ul className="mt-4 space-y-4">
                    {r.byPlan.map((p) => (
                      <li key={p.name}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="font-semibold text-ink">{p.name}</span>
                          <span className="tabular font-semibold text-ink">{formatINR(p.amount)}</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                          <div className="h-full rounded-full bg-primary-600" style={{ width: `${(p.amount / Math.max(1, r.revenue)) * 100}%` }} />
                        </div>
                        <p className="mt-1 text-caption text-ink-3">
                          {p.count} {p.count === 1 ? 'payment' : 'payments'}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-ink-3">No payments in this range.</p>
                )}
              </Card>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function SectionHead({ id, title, sub, onExport }: { id: string; title: string; sub: string; onExport: () => void }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
      <div>
        <h2 id={id} className="t-h2 text-ink">
          {title}
        </h2>
        <p className="text-sm text-ink-3">{sub}</p>
      </div>
      <ExportButton onClick={onExport} label="Export CSV" />
    </div>
  )
}
