import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { AlertTriangle, BookOpen, CalendarPlus, ClipboardCheck, FileText, KeyRound, Lock, LogIn, Mail, PencilLine, PlayCircle, Send, Unlink, UserCheck, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb, type DB } from '@/data/db'
import type { ActivityType, SubjectId } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { chapterMastery, chaptersOfStudent, currentPlan, masteryMap, minutesByDay, overallMastery, subjectsOfStudent, subscriptionOf, weakTopics } from '@/data/services/students'
import { Bars, LineTrend, SERIES, SUBJECT_COLOR } from '@/components/common/charts'
import { MasteryBar } from '@/components/common/mastery'
import { PlanStatusBadge, SubscriptionBadge } from '@/components/common/status'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Avatar } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { formatDate, formatMinutes, formatRelative, formatINR, maskMobile } from '@/lib/format'
import { initialsOf } from '@/lib/utils'
import { mentors } from '../data'
import { AdminHeader, ConfirmDialog, Fact, useAdmin } from '../parts'
import { attentionOf, resendInvite, resetPassword, setActive, unlinkParent } from './actions'
import { AssignMentorModal } from './StudentsPage'
import { ExtendModal } from './shared'

type Tab = 'profile' | 'activity' | 'tests' | 'mastery' | 'plans' | 'subscription' | 'parent'
const TABS: { value: Tab; label: string }[] = [
  { value: 'profile', label: 'Profile' },
  { value: 'activity', label: 'Activity' },
  { value: 'tests', label: 'Tests' },
  { value: 'mastery', label: 'Mastery' },
  { value: 'plans', label: 'Plans' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'parent', label: 'Parent' },
]

const ACT_ICON: Record<ActivityType, typeof BookOpen> = { textbook: BookOpen, notes: FileText, video: PlayCircle, practice: PencilLine, test: ClipboardCheck, login: LogIn }

function load(d: DB, id: string) {
  const s = d.students.find((x) => x.userId === id)
  const u = d.users.find((x) => x.id === id)
  if (!s || !u) return null
  const parent = s.parentId ? d.users.find((x) => x.id === s.parentId) : undefined
  return {
    s,
    u,
    parent,
    parentProfile: s.parentId ? d.parents.find((p) => p.userId === s.parentId) : undefined,
    mentor: s.mentorId ? d.users.find((x) => x.id === s.mentorId) : undefined,
    sub: subscriptionOf(d, id),
    mastery: overallMastery(d, id),
    attention: attentionOf(d, id),
    subjects: subjectsOfStudent(d, id),
  }
}

/** AD-14 Student 360. */
export default function StudentDetailPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'profile') as Tab
  const { user, isMentor, isSuper } = useAdmin()
  const x = useDb((d) => load(d, id), [id])
  const mentorList = useDb((d) => mentors(d).map((m) => ({ id: m.id, name: m.name, count: d.students.filter((s) => s.mentorId === m.id).length })))
  usePageMeta({ title: x?.u.name ?? 'Student', back: '/admin/students', hideDesktopTitle: true })
  const [assign, setAssign] = useState(false)
  const [deactivate, setDeactivate] = useState(false)
  const [reset, setReset] = useState(false)
  const [extend, setExtend] = useState(false)

  if (!x)
    return (
      <Card>
        <EmptyState icon={<UserMinus />} title="Student not found" body="The link may be wrong, or the account was removed." action={<Link to="/admin/students" className={buttonClasses('secondary', 'md')}>Back to students</Link>} />
      </Card>
    )
  if (isMentor && x.s.mentorId !== user.id)
    return (
      <Card>
        <EmptyState icon={<Lock />} title="This student is with another mentor" body={`${x.mentor?.name ?? 'Another mentor'} looks after ${x.u.name}. Ask a super admin if they should move to you.`} action={<Link to="/admin/students" className={buttonClasses('secondary', 'md')}>Back to my students</Link>} />
      </Card>
    )

  const { s, u } = x
  return (
    <div>
      <AdminHeader
        crumbs={[{ label: isMentor ? 'My students' : 'Students', to: '/admin/students' }, { label: u.name }]}
        title={
          <span className="flex items-center gap-4">
            <Avatar initials={initialsOf(u.name)} size="lg" />
            <span>{u.name}</span>
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              Class {s.classLevel} · {EXAM_META[s.exam].name} · {s.group}
              {s.city && ` · ${s.city}`}
            </span>
            <SubscriptionBadge status={x.sub.status} daysLeft={x.sub.daysLeft} />
            {u.status !== 'active' && <Badge tone="neutral">Deactivated</Badge>}
            {u.status === 'active' && x.attention.needs && (
              <Badge tone="warning" icon={<AlertTriangle aria-hidden />}>
                Needs attention
              </Badge>
            )}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<KeyRound />} onClick={() => setReset(true)}>
              Reset password
            </Button>
            {isSuper && (
              <Button variant="secondary" size="sm" leftIcon={<UserCheck />} onClick={() => setAssign(true)}>
                {x.mentor ? 'Change mentor' : 'Assign mentor'}
              </Button>
            )}
            {isSuper &&
              (u.status === 'active' ? (
                <Button variant="ghost" size="sm" className="text-danger-text hover:bg-danger-subtle" leftIcon={<UserMinus />} onClick={() => setDeactivate(true)}>
                  Deactivate
                </Button>
              ) : (
                <Button size="sm" leftIcon={<UserPlus />} onClick={() => (setActive([u.id], true, user.id), toast.success(`${u.name} can sign in again`))}>
                  Reactivate
                </Button>
              ))}
          </>
        }
      />

      {u.status !== 'active' && (
        <Banner tone="locked" title="This account is deactivated" className="mb-5">
          {u.name} cannot sign in and gets no weekly tests or messages. Everything is kept; reactivate the account to restore access.
        </Banner>
      )}
      {u.status === 'active' && (x.sub.status === 'expired' || x.sub.status === 'none') && (
        <Banner tone="warning" title="Study content is locked" className="mb-5" action={isSuper ? <Button size="sm" variant="secondary" onClick={() => setExtend(true)}>Extend access</Button> : undefined}>
          The subscription has {x.sub.status === 'none' ? 'not started' : `ended on ${formatDate(x.sub.expiresAt!)}`}. {u.name} can sign in but cannot open lessons or take tests.
        </Banner>
      )}

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'profile' ? {} : { tab: v }, { replace: true })}>
        <TabsList className="mb-5">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile">
          <ProfileTab x={x} />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityTab id={id} />
        </TabsContent>
        <TabsContent value="tests">
          <TestsTab id={id} subjects={x.subjects} />
        </TabsContent>
        <TabsContent value="mastery">
          <MasteryTab id={id} subjects={x.subjects} />
        </TabsContent>
        <TabsContent value="plans">
          <PlansTab id={id} />
        </TabsContent>
        <TabsContent value="subscription">
          <SubscriptionTab id={id} canExtend={isSuper} onExtend={() => setExtend(true)} />
        </TabsContent>
        <TabsContent value="parent">
          <ParentTab x={x} canManage={isSuper} />
        </TabsContent>
      </Tabs>

      {assign && <AssignMentorModal ids={[u.id]} mentors={mentorList} current={s.mentorId} onClose={() => setAssign(false)} />}
      {extend && <ExtendModal studentId={u.id} onClose={() => setExtend(false)} />}
      <ConfirmDialog open={deactivate} onOpenChange={setDeactivate} title={`Deactivate ${u.name}?`} body="They are signed out and cannot sign in. Their progress, tests and payments are kept." confirmLabel="Deactivate" danger onConfirm={() => (setActive([u.id], false, user.id), toast.success('Account deactivated'))} />
      <ConfirmDialog
        open={reset}
        onOpenChange={setReset}
        title="Send a password reset link?"
        body={`${u.name} gets a link to set a new password.`}
        confirmLabel="Send link"
        onConfirm={() => {
          const to = resetPassword(u.id, user.id)
          toast.success('Reset link sent', { description: to ? `Sent to ${to}.` : undefined })
        }}
      />
    </div>
  )
}

type X = NonNullable<ReturnType<typeof load>>

function ProfileTab({ x }: { x: X }) {
  const { s, u } = x
  const week = useDb((d) => minutesByDay(d, u.id, 7).reduce((n, m) => n + m.minutes, 0), [u.id])
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card>
        <CardHeader title="Details" />
        <dl className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Email" value={u.email ?? '—'} />
          <Fact label="Mobile" value={u.mobile ? <span className="tabular">+91 {u.mobile}</span> : '—'} />
          <Fact label="City" value={s.city ?? '—'} />
          <Fact label="Exam" value={`${EXAM_META[s.exam].name} (${EXAM_META[s.exam].board})`} />
          <Fact label="Class and group" value={`Class ${s.classLevel} · ${s.group}`} />
          <Fact label="Weekly test day" value={s.testDay} />
          <Fact label="Joined" value={formatDate(u.createdAt)} />
          <Fact label="Last studied" value={u.lastActiveAt ? formatRelative(u.lastActiveAt) : 'Never'} />
          <Fact label="Messages" value={[s.notify.sms && 'SMS', s.notify.email && 'Email'].filter(Boolean).join(' and ') || 'Off'} />
        </dl>
      </Card>
      <div className="space-y-5">
        <Card>
          <CardHeader title="At a glance" />
          <dl className="mt-4 space-y-4">
            <Fact label="Overall mastery" value={<MasteryBar value={x.mastery} />} />
            <Fact label="Studied this week" value={<span className="tabular">{formatMinutes(week)}</span>} />
            <Fact label="Mentor" value={x.mentor?.name ?? <Badge tone="warning">No mentor</Badge>} />
            <Fact label="Parent" value={x.parent?.name ?? (s.parentInvite ? `Invite ${s.parentInvite.status}` : 'Not linked')} />
          </dl>
        </Card>
        {x.attention.needs && (
          <Card className="border-warning/40 bg-warning-subtle/40">
            <p className="flex items-center gap-2 font-semibold text-warning-text">
              <AlertTriangle className="size-4" aria-hidden /> Why this student needs attention
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
              {x.attention.idle >= 3 && <li>No study for {x.attention.idle} days.</li>}
              {x.attention.missed && <li>Missed a weekly test in the last two weeks.</li>}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}

function ActivityTab({ id }: { id: string }) {
  const data = useDb(
    (d) => ({
      days: minutesByDay(d, id, 14),
      events: d.activity.filter((a) => a.studentId === id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40),
    }),
    [id],
  )
  const groups = new Map<string, typeof data.events>()
  for (const e of data.events) {
    const k = formatDate(e.at, { weekday: 'long', day: 'numeric', month: 'short' })
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  const total = data.days.reduce((n, m) => n + m.minutes, 0)
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start">
      <Card padded={false}>
        <div className="p-5 pb-2">
          <CardHeader title="Recent activity" subtitle="The latest 40 study sessions and sign-ins" />
        </div>
        {data.events.length ? (
          <div className="px-5 pb-5">
            {[...groups].map(([day, list]) => (
              <section key={day} className="mt-4">
                <h3 className="text-caption font-bold uppercase tracking-wide text-ink-3">{day}</h3>
                <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
                  {list.map((e) => {
                    const Icon = ACT_ICON[e.type]
                    return (
                      <li key={e.id} className="flex items-center gap-3 px-3.5 py-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{e.title}</p>
                          {e.detail && <p className="truncate text-caption text-ink-3">{e.detail}</p>}
                        </div>
                        <span className="tabular shrink-0 text-sm text-ink-3">{e.minutes ? formatMinutes(e.minutes) : ''}</span>
                        <span className="tabular w-16 shrink-0 text-right text-caption text-ink-3">{formatDate(e.at, { hour: 'numeric', minute: '2-digit' })}</span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <EmptyState icon={<BookOpen />} title="No activity yet" body="Study sessions show up here as soon as the student starts." />
        )}
      </Card>
      <Card>
        <CardHeader title="Study time, last 14 days" subtitle={`${formatMinutes(total)} in total`} />
        <Bars className="mt-4" height={200} data={data.days.map((m) => ({ day: formatDate(m.date, { day: 'numeric', month: 'short' }), minutes: m.minutes }))} xKey="day" bars={[{ key: 'minutes', label: 'Minutes', color: SERIES[0] }]} unit=" min" summary={`Minutes studied per day, ${formatMinutes(total)} in the last 14 days`} />
      </Card>
    </div>
  )
}

function TestsTab({ id, subjects }: { id: string; subjects: SubjectId[] }) {
  const scores = useDb((d) => d.weeklyScores.filter((s) => s.studentId === id).sort((a, b) => b.date.localeCompare(a.date)), [id])
  const byWeek = new Map<string, Record<string, number | string | null>>()
  for (const s of [...scores].reverse()) {
    if (s.subject === 'combined' || s.missed) continue
    const k = formatDate(s.date, { day: 'numeric', month: 'short' })
    const row = byWeek.get(k) ?? { week: k }
    row[s.subject] = Math.round((s.score / s.max) * 100)
    byWeek.set(k, row)
  }
  const data = [...byWeek.values()].slice(-10)
  const missed = scores.filter((s) => s.missed).length
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Weekly test scores" subtitle={`Percent of full marks, last ${data.length} tests${missed ? ` · ${missed} missed in total` : ''}`} />
        {data.length ? (
          <LineTrend className="mt-4" height={260} data={data} xKey="week" unit="%" lines={subjects.map((s) => ({ key: s, label: SUBJECT_NAME[s], color: SUBJECT_COLOR[s] }))} summary="Weekly test score per subject" />
        ) : (
          <EmptyState compact icon={<ClipboardCheck />} title="No weekly tests yet" body="The first weekly test is on the student's test day." />
        )}
      </Card>
      <Card padded={false}>
        <div className="p-5 pb-3">
          <CardHeader title="All weekly tests" />
        </div>
        <table className="w-full text-sm">
          <caption className="sr-only">Weekly tests</caption>
          <thead>
            <tr className="border-y border-line bg-gray-50/70 text-left text-caption font-semibold uppercase tracking-wide text-ink-3">
              <th className="px-5 py-2.5">Date</th>
              <th className="px-5 py-2.5">Subject</th>
              <th className="px-5 py-2.5 text-right">Score</th>
              <th className="px-5 py-2.5">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {scores.slice(0, 20).map((s, i) => (
              <tr key={i}>
                <td className="tabular px-5 py-2.5 text-ink-2">{formatDate(s.date)}</td>
                <td className="px-5 py-2.5">{s.subject === 'combined' ? 'Combined test' : SUBJECT_NAME[s.subject]}</td>
                <td className="tabular px-5 py-2.5 text-right font-semibold">{s.missed ? '—' : `${s.score} / ${s.max}`}</td>
                <td className="px-5 py-2.5">{s.missed ? <Badge tone="danger">Missed</Badge> : <Badge tone={s.score / s.max >= 0.6 ? 'success' : s.score / s.max >= 0.4 ? 'warning' : 'danger'}>{Math.round((s.score / s.max) * 100)}%</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function MasteryTab({ id, subjects }: { id: string; subjects: SubjectId[] }) {
  const data = useDb(
    (d) => {
      const map = masteryMap(d, id)
      const chapters = chaptersOfStudent(d, id)
      return {
        weak: weakTopics(d, id, { limit: 8 }),
        bySubject: subjects.map((s) => ({ s, rows: chapters.filter((c) => c.subject === s).map((c) => ({ c, m: chapterMastery(c, map) })) })),
      }
    },
    [id, subjects.join()],
  )
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
      <div className="space-y-5">
        {data.bySubject.map(({ s, rows }) => {
          const started = rows.filter((r) => r.m != null)
          return (
            <Card key={s}>
              <CardHeader title={SUBJECT_NAME[s]} subtitle={`${started.length} of ${rows.length} chapters started`} />
              <ul className="mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2">
                {started
                  .sort((a, b) => (a.m ?? 0) - (b.m ?? 0))
                  .map(({ c, m }) => (
                    <li key={c.id} className="min-w-0">
                      <p className="mb-1 truncate text-sm font-medium">
                        <span className="text-ink-3">{c.classLevel}.</span> {c.name}
                      </p>
                      <MasteryBar value={m} />
                    </li>
                  ))}
              </ul>
              {!started.length && <p className="mt-3 text-sm text-ink-3">No chapters started yet.</p>}
            </Card>
          )
        })}
      </div>
      <Card>
        <CardHeader title="Weakest topics" subtitle="What the planner puts first: high weightage, low mastery" />
        {data.weak.length ? (
          <ol className="mt-4 space-y-3">
            {data.weak.map((w, i) => (
              <li key={w.topic.id} className="flex items-start gap-3">
                <span className="tabular mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-caption font-bold text-ink-2">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{w.topic.name}</p>
                  <p className="truncate text-caption text-ink-3">
                    {SUBJECT_NAME[w.chapter.subject]} · {w.chapter.name}
                  </p>
                  <MasteryBar value={w.mastery} size="xs" className="mt-1.5" />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-ink-3">No weak topics. Every attempted topic is at Good or better.</p>
        )}
      </Card>
    </div>
  )
}

function PlansTab({ id }: { id: string }) {
  const plans = useDb((d) => d.plans.filter((p) => p.studentId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [id])
  const cur = useDb((d) => currentPlan(d, id), [id])
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 p-5 pb-3">
        <CardHeader title="Study plans" subtitle="Newest first. A plan covers one subject for one week." />
        {cur.review && (
          <Link to={`/admin/plans/${cur.review.id}`} className={buttonClasses('primary', 'sm')}>
            Review the waiting plan
          </Link>
        )}
      </div>
      {plans.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {plans.map((p) => (
            <li key={p.id}>
              <Link to={`/admin/plans/${p.id}`} className="flex flex-wrap items-center gap-4 px-5 py-3.5 hover:bg-gray-50/80">
                <span className="w-24 shrink-0 font-semibold">{SUBJECT_NAME[p.subject]}</span>
                <span className="tabular w-24 shrink-0 font-semibold">
                  {p.from} → {p.to}
                </span>
                <PlanStatusBadge status={p.status} />
                <span className="min-w-0 flex-1 truncate text-sm text-ink-3">
                  {p.source === 'starter' ? 'Starter plan' : p.source === 'mentor' ? 'Edited by mentor' : 'Drafted by the planner'}
                  {p.approvedByName && ` · approved by ${p.approvedByName}`}
                  {p.resultScore != null && ` · scored ${p.resultScore}`}
                </span>
                <span className="tabular shrink-0 text-sm text-ink-3">{formatDate(p.createdAt, { day: 'numeric', month: 'short' })}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<ClipboardCheck />} title="No plans yet" body="The starter plan is made when the student finishes signing up." />
      )}
    </Card>
  )
}

function SubscriptionTab({ id, canExtend, onExtend }: { id: string; canExtend: boolean; onExtend: () => void }) {
  const x = useDb(
    (d) => ({
      sub: subscriptionOf(d, id),
      payments: d.payments.filter((p) => p.studentId === id).sort((a, b) => b.at.localeCompare(a.at)),
      plans: new Map(d.pricingPlans.map((p) => [p.id, p.name])),
    }),
    [id],
  )
  return (
    <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)] xl:items-start">
      <Card>
        <CardHeader title="Subscription" action={<SubscriptionBadge status={x.sub.status} daysLeft={x.sub.daysLeft} />} />
        <dl className="mt-4 space-y-4">
          <Fact label="Plan" value={x.sub.planName ?? 'No plan'} />
          <Fact label="Started" value={x.sub.startedAt ? formatDate(x.sub.startedAt) : '—'} />
          <Fact label={x.sub.status === 'expired' ? 'Ended' : 'Ends'} value={x.sub.expiresAt ? `${formatDate(x.sub.expiresAt)}${x.sub.status !== 'expired' ? ` · ${x.sub.daysLeft} days left` : ''}` : '—'} />
        </dl>
        {canExtend && x.sub.status !== 'none' && (
          <Button variant="secondary" size="sm" block className="mt-5" leftIcon={<CalendarPlus />} onClick={onExtend}>
            Extend access
          </Button>
        )}
      </Card>
      <Card padded={false}>
        <div className="p-5 pb-3">
          <CardHeader title="Payments" />
        </div>
        {x.payments.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {x.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5 text-sm">
                <span className="tabular w-28 shrink-0 text-ink-2">{formatDate(p.at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{x.plans.get(p.planId)}</span>
                  <span className="block text-caption text-ink-3">
                    Paid by {p.payerName} ({p.payer}) · {p.method}
                    {p.coupon && ` · ${p.coupon}`}
                  </span>
                </span>
                <span className="tabular font-semibold">{formatINR(p.amount - (p.discount ?? 0))}</span>
                <Badge tone={p.status === 'success' ? 'success' : p.status === 'failed' ? 'danger' : p.status === 'refunded' ? 'neutral' : 'warning'}>{p.status === 'success' ? 'Paid' : p.status === 'failed' ? 'Failed' : p.status === 'refunded' ? 'Refunded' : 'Pending'}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon={<FileText />} title="No payments" body="Payments made by the student or their parent show here." />
        )}
      </Card>
    </div>
  )
}

function ParentTab({ x, canManage }: { x: X; canManage: boolean }) {
  const { user } = useAdmin()
  const [unlink, setUnlink] = useState(false)
  const { s, u, parent } = x
  if (parent)
    return (
      <Card className="max-w-2xl">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar initials={initialsOf(parent.name)} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="t-h3">{parent.name}</p>
            <p className="text-sm text-ink-3">Linked parent · {parent.lastActiveAt ? `last opened the app ${formatRelative(parent.lastActiveAt)}` : 'has not opened the app yet'}</p>
          </div>
          {canManage && (
            <Button variant="ghost" size="sm" className="text-danger-text hover:bg-danger-subtle" leftIcon={<Unlink />} onClick={() => setUnlink(true)}>
              Unlink
            </Button>
          )}
        </div>
        <dl className="mt-5 grid gap-5 sm:grid-cols-2">
          <Fact label="Mobile" value={parent.mobile ? <span className="tabular">{maskMobile(parent.mobile)}</span> : '—'} />
          <Fact label="Email" value={parent.email ?? '—'} />
          <Fact label="Gets messages by" value={[x.parentProfile?.notify.sms && 'SMS', x.parentProfile?.notify.email && 'Email'].filter(Boolean).join(' and ') || 'Off'} />
          <Fact label="Children on GurukulAI" value={x.parentProfile?.childIds.length ?? 1} />
        </dl>
        <ConfirmDialog open={unlink} onOpenChange={setUnlink} title={`Unlink ${parent.name}?`} body={`They will no longer see ${u.name}'s study, results or plan. ${u.name} can invite them again from Settings.`} confirmLabel="Unlink" danger onConfirm={() => (unlinkParent(u.id, user.id), toast.success('Parent unlinked'))} />
      </Card>
    )
  if (s.parentInvite)
    return (
      <Card className="max-w-2xl">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-12 items-center justify-center rounded-full bg-info-subtle text-info-text">
            <Mail className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="t-h3">{s.parentInvite.name}</p>
            <p className="text-sm text-ink-3">
              Invite {s.parentInvite.status === 'expired' ? 'expired' : 'sent'} {formatRelative(s.parentInvite.sentAt)} to <span className="tabular">{maskMobile(s.parentInvite.mobile)}</span>
            </p>
          </div>
          <Badge tone={s.parentInvite.status === 'expired' ? 'warning' : 'info'}>{s.parentInvite.status === 'expired' ? 'Expired' : 'Waiting'}</Badge>
        </div>
        <p className="mt-4 text-sm text-ink-2">The parent links their account by opening the link in the SMS and confirming with a code. Invites expire after 7 days.</p>
        {canManage && (
          <Button className="mt-4" size="sm" leftIcon={<Send />} onClick={() => (resendInvite(u.id, user.id), toast.success('Invite sent again', { description: `${s.parentInvite!.name} gets a new link by SMS.` }))}>
            Send the invite again
          </Button>
        )}
      </Card>
    )
  return (
    <Card className="max-w-2xl">
      <EmptyState icon={<UserPlus />} title="No parent linked" body={`${u.name} has not invited a parent yet. They can do it from Settings in the app.`} compact />
    </Card>
  )
}

