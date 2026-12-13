import { Link } from 'react-router'
import { AlertTriangle, ArrowRight, BookOpenCheck, CalendarCheck, CalendarX2, ClipboardList, Clock, Database, Flag, GraduationCap, Sparkles, UserCheck, Users, Wallet } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import type { AdminRole } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState, ProgressBar } from '@/components/ui/feedback'
import { Avatar, StatTile } from '@/components/ui/misc'
import { Bars, LineTrend, SERIES } from '@/components/common/charts'
import { SubscriptionBadge } from '@/components/common/status'
import { ADMIN_ROLE_LABEL } from '@/app/nav'
import { FLAG_REASON } from '@/data/services/reports'
import { formatDate, formatNumber, formatRelative } from '@/lib/format'
import { initialsOf, pluralize } from '@/lib/utils'
import { activeStudentIds, addDays, lastWeeks, mondayOf, startOfDay, studentRows, testAverageByExam, weekLabel } from '../data'
import { useAdmin, waited } from '../parts'

function dashData(d: DB, role: AdminRole, userId: string) {
  const mine = role === 'mentor' ? new Set(d.students.filter((s) => s.mentorId === userId).map((s) => s.userId)) : null
  const inScope = (id: string) => !mine || mine.has(id)
  const rows = studentRows(d, role === 'mentor' ? { mentorId: userId } : {})
  const today = startOfDay()
  const monday = mondayOf()
  const weeks = lastWeeks(10)

  const activeToday = [...activeStudentIds(d, today, addDays(today, 1))].filter(inScope).length
  const scoresThisWeek = d.weeklyScores.filter((s) => inScope(s.studentId) && new Date(s.date) >= monday)
  const testsThisWeek = scoresThisWeek.filter((s) => !s.missed).length
  const missedThisWeek = scoresThisWeek.filter((s) => s.missed).length
  const waiting = d.plans
    .filter((p) => p.status === 'under_review' && (role !== 'mentor' || p.assignedTo === userId || (!p.assignedTo && inScope(p.studentId))))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const openFlags = d.flags.filter((f) => f.status === 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  const studentTrend = weeks.map((w) => {
    const end = addDays(w, 7)
    return {
      week: weekLabel(w),
      active: [...activeStudentIds(d, w, end)].filter(inScope).length,
      new: rows.filter((r) => new Date(r.createdAt) >= w && new Date(r.createdAt) < end).length,
    }
  })
  const scopedD = mine ? { ...d, weeklyScores: d.weeklyScores.filter((s) => mine.has(s.studentId)) } : d
  const testTrend = testAverageByExam(scopedD as DB, weeks.slice(-8))

  const expiring = rows.filter((r) => r.sub.status === 'expiring').sort((a, b) => (a.sub.daysLeft ?? 0) - (b.sub.daysLeft ?? 0))
  const attention = rows
    .map((r) => {
      const idle = r.lastActiveAt ? Math.floor((Date.now() - new Date(r.lastActiveAt).getTime()) / 86400000) : 99
      const missed = d.weeklyScores.some((s) => s.studentId === r.id && s.missed && new Date(s.date) >= addDays(monday, -7))
      return { r, idle, missed }
    })
    .filter((x) => x.idle >= (d.settings?.inactiveAfterDays ?? 3) || x.missed)
    .sort((a, b) => b.idle - a.idle)

  // Content manager. Maharashtra Board twins ("msb-" chapters) are copies kept in step with
  // their NCERT question, so count the bank the way the Question bank page shows it.
  const bank = d.questions.filter((q) => !q.chapterId.startsWith('msb-'))
  const activeQ = bank.filter((q) => q.status === 'active')
  const unverified = activeQ.filter((q) => q.verification === 'unverified' || q.verification === 'failed').length
  const inReview = d.contentItems.filter((c) => c.status === 'in_review').sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
  const jobsThisWeek = d.aiJobs.filter((j) => new Date(j.createdAt) >= monday).length
  const questionTrend = weeks.slice(-8).map((w) => {
    const end = addDays(w, 7)
    const added = bank.filter((q) => new Date(q.updatedAt) >= w && new Date(q.updatedAt) < end)
    return { week: weekLabel(w), template: added.filter((q) => q.source === 'template').length, llm: added.filter((q) => q.source === 'llm').length, manual: added.filter((q) => q.source === 'manual').length }
  })
  const chapterName = new Map(d.chapters.map((c) => [c.id, c.name]))

  return {
    rows,
    activeToday,
    testsThisWeek,
    missedThisWeek,
    waiting,
    openFlags,
    studentTrend,
    testTrend,
    expiring,
    attention,
    activeSubs: rows.filter((r) => r.sub.status === 'active' || r.sub.status === 'expiring').length,
    activeQ: activeQ.length,
    unverified,
    inReview,
    jobsThisWeek,
    usage: d.aiUsage,
    questionTrend,
    chapterName,
    names: new Map(d.users.map((u) => [u.id, u.name])),
    examOf: new Map(d.students.map((s) => [s.userId, s.exam])),
  }
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** AD-01 Dashboard: KPIs, trends, work queues and expiring subscriptions, shaped by the admin's role. */
export default function DashboardPage() {
  usePageMeta({ title: 'Dashboard', hideDesktopTitle: true })
  const { user, role } = useAdmin()
  const x = useDb((d) => dashData(d, role, user.id), [role, user.id])
  const idleDays = useDb((d) => d.settings?.inactiveAfterDays ?? 3)
  const usagePct = Math.round((x.usage.used / x.usage.limit) * 100)

  const kpis =
    role === 'content_manager'
      ? [
          { label: 'Questions in the bank', value: formatNumber(x.activeQ), icon: <Database />, to: '/admin/questions' },
          { label: 'Unverified or failed', value: x.unverified, icon: <AlertTriangle />, to: '/admin/questions?verification=unverified', delta: x.unverified ? 'Hidden from students until checked' : 'All checked', trend: 'none' as const },
          { label: 'Open problem reports', value: x.openFlags.length, icon: <Flag />, to: '/admin/flags' },
          { label: 'Content waiting for review', value: x.inReview.length, icon: <BookOpenCheck />, to: '/admin/content?status=in_review' },
          { label: 'AI jobs this week', value: x.jobsThisWeek, icon: <Sparkles />, to: '/admin/ai' },
          { label: 'LLM usage this month', value: `${usagePct}%`, icon: <Wallet />, to: '/admin/ai', delta: `${formatNumber(x.usage.used)} of ${formatNumber(x.usage.limit)} calls`, trend: 'none' as const },
        ]
      : [
          { label: role === 'mentor' ? 'My students' : 'Total students', value: x.rows.length, icon: <GraduationCap />, to: '/admin/students' },
          role === 'mentor'
            ? { label: 'Need attention', value: x.attention.length, icon: <AlertTriangle />, to: '/admin/students?view=attention', delta: `Idle ${idleDays}+ days or missed a test`, trend: 'none' as const }
            : { label: 'Active subscriptions', value: x.activeSubs, icon: <UserCheck />, to: '/admin/payments', delta: `${x.expiring.length} ending this week`, trend: 'none' as const },
          { label: 'Active today', value: x.activeToday, icon: <Users />, to: '/admin/reports', delta: `${Math.round((x.activeToday / Math.max(1, x.rows.length)) * 100)}% of ${role === 'mentor' ? 'your' : 'all'} students`, trend: 'none' as const },
          { label: 'Tests taken this week', value: x.testsThisWeek, icon: <CalendarCheck />, to: role === 'mentor' ? '/admin/students' : '/admin/weekly-tests', delta: x.missedThisWeek ? `${x.missedThisWeek} missed` : 'None missed', trend: x.missedThisWeek ? ('down' as const) : ('none' as const) },
          { label: 'Plans waiting for review', value: x.waiting.length, icon: <ClipboardList />, to: '/admin/plans', delta: x.waiting[0] ? `Oldest waiting ${waited(x.waiting[0].createdAt)}` : 'Queue is clear', trend: 'none' as const },
          role === 'mentor'
            ? { label: 'Missed tests this week', value: x.missedThisWeek, icon: <CalendarX2 />, to: '/admin/students' }
            : { label: 'Open problem reports', value: x.openFlags.length, icon: <Flag />, to: '/admin/flags' },
        ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary-700">{formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="t-h1 mt-1 text-ink">
            {greeting()}, {user.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-ink-2">
            {role === 'mentor'
              ? 'Your students and the plans waiting for your approval.'
              : role === 'content_manager'
                ? 'The question bank, content waiting for review and AI studio at a glance.'
                : 'How students, tests, plans and payments are doing today.'}
          </p>
        </div>
        <Badge tone={role === 'super_admin' ? 'primary' : role === 'mentor' ? 'info' : 'accent'} className="h-7 px-3 text-sm">
          {ADMIN_ROLE_LABEL[role]}
        </Badge>
      </div>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        {kpis.map((k) => (
          <StatTile key={k.label} label={k.label} value={k.value} icon={k.icon} to={k.to} delta={'delta' in k ? k.delta : undefined} trend={'trend' in k ? k.trend : 'none'} />
        ))}
      </section>

      {role === 'content_manager' ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title="Questions added per week" subtitle="By where the question came from" />
            <Bars
              className="mt-4"
              data={x.questionTrend}
              xKey="week"
              stacked
              bars={[
                { key: 'template', label: 'Template', color: SERIES[0] },
                { key: 'llm', label: 'LLM', color: SERIES[2] },
                { key: 'manual', label: 'Manual', color: SERIES[1] },
              ]}
              summary={`Questions added in the last 8 weeks: ${x.questionTrend.map((w) => `${w.week} ${w.template + w.llm + w.manual}`).join(', ')}`}
            />
          </Card>
          <Card>
            <CardHeader title="LLM usage" subtitle={`Resets ${formatDate(x.usage.resetsAt, { day: 'numeric', month: 'long' })}`} action={<Link to="/admin/ai" className={buttonClasses('ghost', 'sm')}>AI studio</Link>} />
            <div className="mt-4 flex items-end gap-3">
              <p className="tabular font-display text-4xl font-semibold">{formatNumber(x.usage.used)}</p>
              <p className="pb-1 text-ink-3">of {formatNumber(x.usage.limit)} calls this month</p>
            </div>
            <ProgressBar className="mt-3" value={x.usage.used} max={x.usage.limit} tone={usagePct >= 80 ? 'warning' : 'primary'} size="md" label="LLM usage" />
            {usagePct >= 80 && (
              <p className="mt-3 flex items-center gap-2 text-sm font-medium text-warning-text">
                <AlertTriangle className="size-4" aria-hidden /> Near the limit. Template jobs use fewer calls than LLM jobs.
              </p>
            )}
            <Bars className="mt-5" height={150} data={x.usage.daily.map((v, i) => ({ day: formatDate(addDays(startOfDay(), i - 13), { day: 'numeric', month: 'short' }), calls: v }))} xKey="day" bars={[{ key: 'calls', label: 'Calls', color: SERIES[0] }]} summary="LLM calls per day for the last 14 days" />
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title={role === 'mentor' ? 'Your students per week' : 'New and active students'} subtitle="Last 10 weeks" />
            <LineTrend
              className="mt-4"
              data={x.studentTrend}
              xKey="week"
              lines={[
                { key: 'active', label: 'Active students', color: SERIES[0] },
                { key: 'new', label: 'New sign-ups', color: SERIES[1] },
              ]}
              summary={`Active students per week: ${x.studentTrend.map((w) => `${w.week} ${w.active}`).join(', ')}`}
            />
          </Card>
          <Card>
            <CardHeader title="Weekly test average by exam" subtitle="Average subject score, percent of maximum" />
            <LineTrend
              className="mt-4"
              data={x.testTrend}
              xKey="week"
              unit="%"
              yDomain={[0, 100]}
              lines={(['JEE', 'NEET', 'CET'] as const).map((e, i) => ({ key: e, label: EXAM_META[e].name, color: [SERIES[0], SERIES[3], SERIES[1]][i] }))}
              summary={`Weekly test averages: ${x.testTrend.map((w) => `${w.week} JEE ${w.JEE ?? '—'}, NEET ${w.NEET ?? '—'}, CET ${w.CET ?? '—'}`).join('; ')}`}
            />
          </Card>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {role !== 'content_manager' && (
          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Plans waiting longest" subtitle={`${x.waiting.length} waiting for approval`} action={<Link to="/admin/plans" className={buttonClasses('ghost', 'sm')}>View queue</Link>} />
            </div>
            {x.waiting.length === 0 ? (
              <EmptyState compact icon={<ClipboardList />} title="No plans waiting" body="New plans arrive after students take their weekly tests." />
            ) : (
              <ul className="divide-y divide-line">
                {x.waiting.slice(0, 5).map((p) => {
                  const name = x.names.get(p.studentId) ?? ''
                  const hours = (Date.now() - new Date(p.createdAt).getTime()) / 3600000
                  return (
                    <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                      <Avatar initials={initialsOf(name)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">{name}</p>
                        <p className="text-sm text-ink-3">
                          {EXAM_META[x.examOf.get(p.studentId) ?? 'JEE'].name} · {SUBJECT_NAME[p.subject]} {p.from} → {p.to}
                        </p>
                      </div>
                      <Badge tone={hours > 24 ? 'warning' : 'neutral'} icon={<Clock aria-hidden />}>
                        {waited(p.createdAt)}
                      </Badge>
                      <Link to={`/admin/plans/${p.id}`} className={buttonClasses('secondary', 'sm')}>
                        Open
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}

        {role === 'mentor' ? (
          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Students who need attention" subtitle={`No study for ${idleDays} days or more, or a missed weekly test`} />
            </div>
            {x.attention.length === 0 ? (
              <EmptyState compact icon={<UserCheck />} title="Everyone is on track" body="All your students studied in the last three days." />
            ) : (
              <ul className="divide-y divide-line">
                {x.attention.slice(0, 5).map(({ r, idle, missed }) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar initials={initialsOf(r.name)} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{r.name}</p>
                      <p className="text-sm text-ink-3">
                        {r.examName} · last active {r.lastActiveAt ? formatRelative(r.lastActiveAt) : 'never'}
                      </p>
                    </div>
                    {missed && <Badge tone="danger">Missed test</Badge>}
                    {idle >= 3 && <Badge tone="warning">Idle {idle} d</Badge>}
                    <Link to={`/admin/students/${r.id}`} className={buttonClasses('secondary', 'sm')}>
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : (
          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Newest problem reports" subtitle={`${x.openFlags.length} open`} action={<Link to="/admin/flags" className={buttonClasses('ghost', 'sm')}>All reports</Link>} />
            </div>
            {x.openFlags.length === 0 ? (
              <EmptyState compact icon={<Flag />} title="No open reports" body="Students report wrong answers and unclear notes here." />
            ) : (
              <ul className="divide-y divide-line">
                {x.openFlags.slice(0, 5).map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-danger-subtle text-danger-text">
                      <Flag className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{FLAG_REASON[f.reason]}</p>
                      <p className="truncate text-sm text-ink-3">
                        {x.chapterName.get(f.chapterId)} · {pluralize(f.reportedBy.length, 'report')} · {formatRelative(f.updatedAt)}
                      </p>
                    </div>
                    <Link to={`/admin/flags?open=${f.id}`} className={buttonClasses('secondary', 'sm')}>
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {role === 'content_manager' && (
          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Content waiting for review" subtitle="Notes drafts and textbook chapters sent for checking" action={<Link to="/admin/content?status=in_review" className={buttonClasses('ghost', 'sm')}>Content library</Link>} />
            </div>
            {x.inReview.length === 0 ? (
              <EmptyState compact icon={<BookOpenCheck />} title="Nothing to review" />
            ) : (
              <ul className="divide-y divide-line">
                {x.inReview.slice(0, 5).map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                    <Badge tone={c.kind === 'notes' ? 'primary' : 'info'}>{c.kind === 'notes' ? 'Notes' : 'Textbook'}</Badge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{x.chapterName.get(c.chapterId)}</p>
                      <p className="text-sm text-ink-3">
                        {c.updatedBy} · {c.updatedAt ? formatRelative(c.updatedAt) : ''}
                      </p>
                    </div>
                    <Link to={`/admin/content/${encodeURIComponent(c.id)}`} className={buttonClasses('secondary', 'sm')}>
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {role !== 'content_manager' && (
        <Card padded={false}>
          <div className="p-5 pb-3">
            <CardHeader title="Expiring soon" subtitle="Subscriptions ending in the next 7 days" action={role === 'super_admin' ? <Link to="/admin/payments" className={buttonClasses('ghost', 'sm')}>Payments</Link> : undefined} />
          </div>
          {x.expiring.length === 0 ? (
            <EmptyState compact icon={<CalendarCheck />} title="No subscriptions ending this week" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Subscriptions ending in the next 7 days</caption>
                <thead>
                  <tr className="border-y border-line bg-gray-50/70 text-left text-caption font-semibold uppercase tracking-wide text-ink-3">
                    <th className="px-5 py-2.5">Student</th>
                    <th className="px-5 py-2.5">Exam</th>
                    <th className="px-5 py-2.5">Plan</th>
                    <th className="px-5 py-2.5">Ends on</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {x.expiring.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3 font-semibold">{r.name}</td>
                      <td className="px-5 py-3">{r.examName}</td>
                      <td className="px-5 py-3">{r.sub.planName}</td>
                      <td className="tabular px-5 py-3">{r.sub.expiresAt ? formatDate(r.sub.expiresAt) : '—'}</td>
                      <td className="px-5 py-3">
                        <SubscriptionBadge status={r.sub.status} daysLeft={r.sub.daysLeft} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link to={`/admin/students/${r.id}?tab=subscription`} className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline">
                          Open <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
