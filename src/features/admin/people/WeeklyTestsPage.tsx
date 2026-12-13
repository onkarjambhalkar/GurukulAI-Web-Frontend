import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Clock3,
  ExternalLink,
  Eye,
  Layers,
  MessageSquareWarning,
  Pencil,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ExamId, SubjectId, Weekday } from '@/data/types'
import { EXAM_META, SUBJECT_NAME, WEEKDAYS, WEEKDAY_LONG, subjectsFor } from '@/data/types'
import type { TestRule } from '@/data/seed/admin-people'
import { findTopic } from '@/data/services/students'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { RichText } from '@/components/common/tex'
import { Badge, type Tone } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/field'
import { Avatar, ChipGroup, StatTile } from '@/components/ui/misc'
import { Drawer, Switch } from '@/components/ui/overlay'
import { formatDate, formatRelative } from '@/lib/format'
import { cn, initialsOf } from '@/lib/utils'
import { addDays, mondayOf, startOfDay } from '../data'
import { AdminHeader, ConfirmDialog, DifficultyBadge, ExportButton, Fact, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import {
  SUBJECT_SHORT,
  buildPaper,
  formatHour,
  isCombinedWeek,
  nextCombinedWeek,
  paperName,
  patternOf,
  ruleOf,
  saveRule,
  sendReminders,
  weekPapers,
  type PaperRow,
  type PaperStatus,
  type PaperSubject,
} from './weekly'

const STATUS: Record<PaperStatus, { label: string; tone: Tone; icon: ReactNode; bar: string }> = {
  done: { label: 'Done', tone: 'success', icon: <CheckCircle2 aria-hidden />, bar: 'bg-success' },
  partial: { label: 'Partly missed', tone: 'warning', icon: <CircleAlert aria-hidden />, bar: 'bg-warning' },
  missed: { label: 'Missed', tone: 'danger', icon: <XCircle aria-hidden />, bar: 'bg-danger' },
  live: { label: 'Open now', tone: 'primary', icon: <CircleDashed aria-hidden />, bar: 'bg-primary-600' },
  upcoming: { label: 'Upcoming', tone: 'neutral', icon: <Clock3 aria-hidden />, bar: 'bg-gray-300' },
}
const BAR_ORDER: PaperStatus[] = ['done', 'partial', 'missed', 'live', 'upcoming']

type StatusView = 'all' | 'live' | 'upcoming' | 'done' | 'missed'
const inStatus = (r: PaperRow, v: StatusView) => v === 'all' || (v === 'missed' ? r.status === 'missed' || r.status === 'partial' : r.status === v)
const needsMessage = (r: PaperRow) => r.status === 'missed' || r.status === 'partial'
const EXAMS: ExamId[] = ['JEE', 'NEET', 'CET']

function weekRange(monday: Date) {
  const sunday = addDays(monday, 6)
  const same = monday.getMonth() === sunday.getMonth()
  const a = monday.toLocaleDateString('en-IN', same ? { day: 'numeric' } : { day: 'numeric', month: 'short' })
  return `${a} – ${formatDate(sunday)}`
}

function weekName(offset: number, monday: Date) {
  if (offset === 0) return 'This week'
  if (offset === -1) return 'Last week'
  if (offset === 1) return 'Next week'
  return `Week of ${formatDate(monday, { day: 'numeric', month: 'short' })}`
}

/** AD-12 Weekly tests: rules, the day-wise schedule, sample papers and the missed list. */
export default function WeeklyTestsPage() {
  usePageMeta({ title: 'Weekly tests', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const offset = Math.max(-8, Math.min(1, Number(params.get('week') ?? 0) || 0))
  const monday = useMemo(() => addDays(mondayOf(), offset * 7), [offset])
  const [day, setDay] = useState<Weekday | null>(null)
  const [status, setStatus] = useState<StatusView>('all')
  const [exam, setExam] = useState<'all' | ExamId>('all')
  const [selected, setSelected] = useState<string[]>([])
  const [preview, setPreview] = useState<{ studentId?: string; exam?: ExamId } | null>(null)
  const [editing, setEditing] = useState<ExamId | null>(null)
  const [messageAll, setMessageAll] = useState(false)

  useEffect(() => {
    setDay(null)
    setSelected([])
  }, [offset])

  const { rows, paused } = useDb((d) => weekPapers(d, monday), [monday.getTime()])
  const rules = useDb((d) => d.testRules)
  const today = startOfDay()

  const setOffset = (n: number) => {
    const p = new URLSearchParams(params)
    if (n === 0) p.delete('week')
    else p.set('week', String(n))
    setParams(p, { replace: true })
  }

  const filtered = rows.filter((r) => (!day || r.testDay === day) && (exam === 'all' || r.exam === exam))
  const shown = filtered.filter((r) => inStatus(r, status))
  const count = (v: StatusView) => filtered.filter((r) => inStatus(r, v)).length

  const done = rows.filter((r) => r.status === 'done' || r.status === 'partial')
  const avgs = done.map((r) => r.avg).filter((x): x is number => x != null)
  const live = rows.filter((r) => r.status === 'live')
  const upcoming = rows.filter((r) => r.status === 'upcoming')
  const missed = rows.filter(needsMessage)
  const combinedExams = EXAMS.filter((e) => {
    const r = rules.find((x) => x.exam === e)
    return r && isCombinedWeek(r, monday)
  })

  const remind = (list: PaperRow[]) => {
    if (!list.length) return
    sendReminders(list, user.id)
    const msgd = list.every(needsMessage)
    toast.success(list.length === 1 ? `${msgd ? 'Message' : 'Reminder'} sent to ${list[0].name}` : `${msgd ? 'Messages' : 'Reminders'} sent to ${list.length} students`, {
      description: msgd ? 'Parents get an alert too where the rule is on.' : 'They get it in the app and by SMS.',
    })
  }

  const exportRows = () =>
    exportCsv(
      `weekly-tests-${monday.toISOString().slice(0, 10)}`,
      shown.map((r) => ({
        Student: r.name,
        Exam: EXAM_META[r.exam].name,
        Class: r.classLevel,
        'Test day': formatDate(r.date),
        Status: STATUS[r.status].label,
        ...Object.fromEntries(r.scores.map((s) => [paperName(s.subject), s.missed ? 'Missed' : s.pct != null ? `${s.pct}%` : ''])),
        Average: r.avg != null ? `${r.avg}%` : '',
      })),
    )

  const columns: Column<PaperRow>[] = [
    {
      key: 'name',
      header: 'Student',
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(r.name)} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.name}</p>
            <p className="truncate text-caption text-ink-3">
              Class {r.classLevel} · {EXAM_META[r.exam].name}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'day',
      header: 'Test day',
      sortValue: (r) => r.date.getTime(),
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className="font-medium text-ink">{formatDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
          <p className="text-caption text-ink-3">
            {formatHour(r.openHour)} – {formatHour(r.closeHour)}
          </p>
        </div>
      ),
    },
    {
      key: 'papers',
      header: 'Papers',
      cell: (r) =>
        r.status === 'missed' && r.scores.length > 1 ? (
          <span className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md border border-danger/25 bg-danger-subtle px-2 text-caption font-semibold text-danger-text">
            <XCircle className="size-3.5" aria-hidden />
            All {r.scores.length} papers missed
          </span>
        ) : (
        <div className="flex flex-wrap gap-1.5">
          {r.scores.map((s) => (
            <ScoreChip key={s.subject} subject={s.subject} pct={s.pct} missed={s.missed} />
          ))}
        </div>
        ),
    },
    { key: 'avg', header: 'Average', align: 'right', sortValue: (r) => r.avg ?? -1, cell: (r) => <span className="tabular font-semibold">{r.avg != null ? `${r.avg}%` : <span className="text-ink-3">—</span>}</span> },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => BAR_ORDER.indexOf(r.status),
      cell: (r) => (
        <div className="whitespace-nowrap">
          <Badge tone={STATUS[r.status].tone} icon={STATUS[r.status].icon}>
            {STATUS[r.status].label}
          </Badge>
          {r.remindedAt && <p className="mt-1 text-caption text-ink-3">{needsMessage(r) ? 'Messaged' : 'Reminded'} {formatRelative(r.remindedAt)}</p>}
        </div>
      ),
    },
    {
      key: 'menu',
      header: <span className="sr-only">Actions</span>,
      className: 'w-12',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'Preview paper', icon: <Eye />, onSelect: () => setPreview({ studentId: r.studentId }) },
            {
              label: needsMessage(r) ? 'Message student and parent' : 'Send reminder',
              icon: needsMessage(r) ? <MessageSquareWarning /> : <BellRing />,
              onSelect: () => remind([r]),
              disabled: r.status === 'done' || (offset < 0 && !needsMessage(r)),
            },
            { label: 'Open student', icon: <ExternalLink />, onSelect: () => navigate(`/admin/students/${r.studentId}?tab=tests`), separatorBefore: true },
          ]}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Weekly tests"
        subtitle="Each student gets their papers on the test day they chose, built from the topics they covered that week. One paper per subject, plus a combined paper on combined weeks."
        actions={
          <>
            <ExportButton onClick={exportRows} disabled={!shown.length} />
            <Button leftIcon={<Eye />} onClick={() => setPreview({})}>
              Preview a paper
            </Button>
          </>
        }
      />

      {/* week switcher */}
      <Card className="flex flex-wrap items-center justify-between gap-3 py-3 sm:py-3">
        <div className="flex items-center gap-2">
          <IconButton label="Previous week" variant="ghost" onClick={() => setOffset(offset - 1)} disabled={offset <= -8}>
            <ChevronLeft />
          </IconButton>
          <div className="min-w-[180px] text-center">
            <p className="font-display text-lg font-semibold text-ink">{weekName(offset, monday)}</p>
            <p className="text-caption text-ink-3">{weekRange(monday)}</p>
          </div>
          <IconButton label="Next week" variant="ghost" onClick={() => setOffset(offset + 1)} disabled={offset >= 1}>
            <ChevronRight />
          </IconButton>
          {offset !== 0 && (
            <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>
              Back to this week
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {combinedExams.length ? (
            <Badge tone="accent" icon={<Layers aria-hidden />}>
              Combined test week · {combinedExams.map((e) => EXAM_META[e].name).join(', ')}
            </Badge>
          ) : (
            <span className="text-ink-3">No combined test this week</span>
          )}
          {paused.length > 0 && (
            <Badge tone="neutral" icon={<Users aria-hidden />}>
              {paused.length} paused · plan ended
            </Badge>
          )}
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Students with a test" value={rows.length} icon={<Users />} delta={`${rows.reduce((n, r) => n + r.scores.length, 0)} papers in all`} />
        <StatTile label="Taken" value={done.length} icon={<CheckCircle2 />} delta={avgs.length ? `Average score ${Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length)}%` : 'No papers taken yet'} />
        <StatTile
          label={live.length ? 'Open now' : 'Still to come'}
          value={live.length || upcoming.length}
          icon={<CircleDashed />}
          delta={live.length ? `Close at ${formatHour(live[0].closeHour)} today${upcoming.length ? ` · ${upcoming.length} later` : ''}` : upcoming.length ? 'Later this week' : 'None left this week'}
        />
        <StatTile label="Missed" value={missed.length} icon={<XCircle />} delta={missed.length ? `${missed.filter((r) => r.remindedAt).length} messaged today` : 'Everyone took their test'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Day-wise schedule"
            subtitle="Students pick their own test day. Select a day to see its students."
            action={
              day && (
                <Button size="sm" variant="ghost" onClick={() => setDay(null)}>
                  Show all days
                </Button>
              )
            }
          />
          <div className="mt-4 grid grid-cols-7 gap-2">
            {WEEKDAYS.map((w, i) => {
              const date = addDays(monday, i)
              const list = rows.filter((r) => r.testDay === w)
              const isToday = date.getTime() === today.getTime()
              const on = day === w
              return (
                <button
                  key={w}
                  type="button"
                  disabled={!list.length}
                  aria-pressed={on}
                  onClick={() => setDay(on ? null : w)}
                  className={cn(
                    'flex min-h-[132px] flex-col rounded-xl border p-2.5 text-left transition-colors sm:p-3',
                    on ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-600/15' : 'border-line hover:border-gray-300 hover:bg-gray-50',
                    !list.length && 'cursor-default bg-gray-50/60 hover:border-line hover:bg-gray-50/60',
                  )}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className={cn('text-caption font-semibold uppercase tracking-wide', isToday ? 'text-primary-700' : 'text-ink-3')}>{w}</span>
                    {isToday && <span className="rounded-full bg-primary-600 px-1.5 py-px text-[10px] font-bold uppercase text-white">Today</span>}
                  </span>
                  <span className="text-caption text-ink-3">{date.getDate()} {date.toLocaleDateString('en-IN', { month: 'short' })}</span>
                  {list.length ? (
                    <>
                      <span className="tabular mt-auto font-display text-2xl font-semibold text-ink">{list.length}</span>
                      <span className="text-caption text-ink-3">{list.length === 1 ? 'student' : 'students'}</span>
                      <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                        {BAR_ORDER.map((s) => {
                          const n = list.filter((r) => r.status === s).length
                          return n ? <span key={s} className={STATUS[s].bar} style={{ width: `${(n / list.length) * 100}%` }} /> : null
                        })}
                      </span>
                      <span className="sr-only">{BAR_ORDER.map((s) => `${list.filter((r) => r.status === s).length} ${STATUS[s].label}`).join(', ')}</span>
                    </>
                  ) : (
                    <span className="mt-auto text-caption text-ink-3">No tests</span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-3">
            {BAR_ORDER.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2 rounded-full', STATUS[s].bar)} aria-hidden />
                {STATUS[s].label}
              </span>
            ))}
          </div>
        </Card>

        <MissedCard rows={missed} offset={offset} onMessage={(r) => remind([r])} onMessageAll={() => setMessageAll(true)} onOpen={(id) => navigate(`/admin/students/${id}?tab=tests`)} />
      </div>

      <DataTable
        caption="Weekly test papers"
        columns={columns}
        rows={shown}
        rowKey={(r) => r.studentId}
        onRowClick={(r) => navigate(`/admin/students/${r.studentId}?tab=tests`)}
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => {
          const list = shown.filter((r) => ids.includes(r.studentId) && r.status !== 'done' && (offset >= 0 || needsMessage(r)))
          return (
            <Button size="sm" leftIcon={<BellRing />} disabled={!list.length} onClick={() => (remind(list), setSelected([]))}>
              Remind or message ({list.length})
            </Button>
          )
        }}
        toolbar={
          <div className="flex flex-wrap items-center gap-3">
            <ChipGroup
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All', count: count('all') },
                { value: 'live', label: 'Open now', count: count('live') },
                { value: 'upcoming', label: 'Upcoming', count: count('upcoming') },
                { value: 'done', label: 'Done', count: count('done') },
                { value: 'missed', label: 'Missed', count: count('missed') },
              ]}
            />
            <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...EXAMS.map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
            {day && (
              <Badge tone="primary" icon={<CalendarDays aria-hidden />}>
                {WEEKDAY_LONG[day]} only
              </Badge>
            )}
          </div>
        }
        empty={<EmptyState compact icon={<CalendarDays />} title="No papers match" body={day ? `No ${WEEKDAY_LONG[day]} papers with these filters.` : 'Try another status or exam.'} />}
      />

      <section aria-labelledby="rules-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="rules-title" className="t-h3 text-ink">
              Test rules
            </h2>
            <p className="text-sm text-ink-3">
              Question count, time and marking come from the{' '}
              <Link to="/admin/exams" className="font-semibold text-primary-700 hover:underline">
                exam pattern
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {EXAMS.map((e) => (
            <RuleCard key={e} exam={e} onEdit={() => setEditing(e)} onPreview={() => setPreview({ exam: e })} />
          ))}
        </div>
      </section>

      <RuleDrawer exam={editing} onClose={() => setEditing(null)} adminId={user.id} />
      <PreviewDrawer state={preview} monday={monday} weekLabel={weekName(offset, monday)} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={messageAll}
        onOpenChange={setMessageAll}
        title={`Message ${missed.filter((r) => !r.remindedAt).length} students who missed?`}
        body="Each student gets a message that their plan stays the same this week and when their next test is. Parents get an alert where the rule for that exam is on."
        confirmLabel="Send messages"
        onConfirm={() => {
          remind(missed.filter((r) => !r.remindedAt))
          setMessageAll(false)
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ pieces */

function ScoreChip({ subject, pct, missed }: { subject: PaperSubject; pct?: number; missed?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 text-caption',
        missed ? 'border-danger/25 bg-danger-subtle text-danger-text' : 'border-line bg-gray-50 text-ink-2',
      )}
      title={paperName(subject)}
    >
      <span className="size-1.5 rounded-full" style={{ background: SUBJECT_COLOR[subject] }} aria-hidden />
      <span className="sr-only">{paperName(subject)}</span>
      <span aria-hidden>{SUBJECT_SHORT[subject]}</span>
      <span className="tabular font-semibold">{missed ? 'Missed' : pct != null ? `${pct}%` : '—'}</span>
    </span>
  )
}

function MissedCard({ rows, offset, onMessage, onMessageAll, onOpen }: { rows: PaperRow[]; offset: number; onMessage: (r: PaperRow) => void; onMessageAll: () => void; onOpen: (id: string) => void }) {
  const pending = rows.filter((r) => !r.remindedAt)
  return (
    <Card className="flex flex-col">
      <CardHeader title={`Missed ${offset === 0 ? 'this week' : offset === -1 ? 'last week' : 'that week'}`} subtitle="The plan stays the same; the next try is the following week." />
      {rows.length ? (
        <>
          <ul className="-mx-2 mt-3 max-h-[300px] flex-1 divide-y divide-line overflow-y-auto">
            {rows.map((r) => (
              <li key={r.studentId} className="flex items-center gap-3 px-2 py-2.5">
                <Avatar initials={initialsOf(r.name)} size="sm" />
                <button type="button" onClick={() => onOpen(r.studentId)} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-ink hover:text-primary-700">{r.name}</p>
                  <p className="truncate text-caption text-ink-3">
                    {r.scores
                      .filter((s) => s.missed)
                      .map((s) => paperName(s.subject))
                      .join(', ')}{' '}
                    · {formatDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}
                  </p>
                </button>
                {r.remindedAt ? (
                  <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>
                    Messaged
                  </Badge>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => onMessage(r)}>
                    Message
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Button className="mt-3" variant="secondary" block leftIcon={<MessageSquareWarning />} disabled={!pending.length} onClick={onMessageAll}>
            {pending.length ? `Message all who missed (${pending.length})` : 'Everyone has been messaged'}
          </Button>
        </>
      ) : (
        <EmptyState compact icon={<CheckCircle2 />} title="No missed tests" body={offset > 0 ? 'This week has not started yet.' : 'Every student took their papers so far.'} className="my-auto" />
      )}
    </Card>
  )
}

function RuleCard({ exam, onEdit, onPreview }: { exam: ExamId; onEdit: () => void; onPreview: () => void }) {
  const { rule, pattern } = useDb((d) => ({ rule: ruleOf(d, exam), pattern: patternOf(d, exam) }), [exam])
  const next = nextCombinedWeek(rule)
  const thisWeek = next.getTime() === mondayOf().getTime()
  const m = pattern.marking
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Badge tone="primary">{exam}</Badge>
          <h3 className="mt-2 font-display text-lg font-semibold text-ink">{EXAM_META[exam].name}</h3>
        </div>
        <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={onEdit}>
          Edit rules
        </Button>
      </div>
      <dl className="mt-4 grid flex-1 grid-cols-2 gap-x-4 gap-y-3.5 text-sm">
        <Fact label="Open on test day" value={`${formatHour(rule.openHour)} – ${formatHour(rule.closeHour)}`} />
        <Fact label="Each subject paper" value={`${pattern.perSubject.questions} Q · ${pattern.perSubject.durationMin} min`} />
        <Fact label="Marking" value={`+${m.correct} / ${m.wrong ? `−${Math.abs(m.wrong)}` : 'no negative'}`} />
        <Fact label="Combined paper" value={`Every ${rule.combinedEveryWeeks} weeks`} />
        <Fact label="Next combined" value={thisWeek ? 'This week' : `Week of ${formatDate(next, { day: 'numeric', month: 'short' })}`} />
        <Fact label="Reminder" value={`${rule.reminderHours} h before`} />
        <Fact label="Topics per paper" value={`At least ${rule.minTopics}`} />
        <Fact label="Missed test" value={rule.tellParentOnMiss ? 'Parent alerted' : 'Student only'} />
      </dl>
      <Button className="mt-5 self-start" size="sm" variant="ghost" leftIcon={<Eye />} onClick={onPreview}>
        Preview a {exam} paper
      </Button>
    </Card>
  )
}

/* ------------------------------------------------------------------ edit rules */

const OPEN_HOURS = [5, 6, 7, 8, 9, 10]
const CLOSE_HOURS = [18, 19, 20, 21, 22, 23, 24]

function RuleDrawer({ exam, onClose, adminId }: { exam: ExamId | null; onClose: () => void; adminId: string }) {
  const current = useDb((d) => (exam ? ruleOf(d, exam) : null), [exam])
  const [draft, setDraft] = useState<TestRule | null>(null)
  const [discard, setDiscard] = useState(false)

  useEffect(() => {
    setDraft(current ? { ...current } : null)
    // reset only when another exam opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam])

  const dirty = !!draft && !!current && JSON.stringify(draft) !== JSON.stringify(current)
  const minErr = draft && (!Number.isInteger(draft.minTopics) || draft.minTopics < 1 || draft.minTopics > 10) ? 'Enter a whole number from 1 to 10.' : undefined
  const set = <K extends keyof TestRule>(k: K, v: TestRule[K]) => setDraft((x) => (x ? { ...x, [k]: v } : x))
  const tryClose = () => (dirty ? setDiscard(true) : onClose())

  const weeks = draft ? Array.from({ length: draft.combinedEveryWeeks }, (_, i) => addDays(mondayOf(), i * 7)) : []
  const nextCombined = draft ? nextCombinedWeek(draft) : null

  const save = () => {
    if (!draft || !current || !exam || minErr) return
    const changes: string[] = []
    if (draft.openHour !== current.openHour || draft.closeHour !== current.closeHour) changes.push(`Window ${formatHour(draft.openHour)} – ${formatHour(draft.closeHour)}`)
    if (draft.combinedEveryWeeks !== current.combinedEveryWeeks) changes.push(`Combined every ${draft.combinedEveryWeeks} weeks`)
    if (draft.combinedFrom !== current.combinedFrom) changes.push(`Next combined week of ${formatDate(nextCombinedWeek(draft), { day: 'numeric', month: 'short' })}`)
    if (draft.reminderHours !== current.reminderHours) changes.push(`Reminder ${draft.reminderHours} h before`)
    if (draft.minTopics !== current.minTopics) changes.push(`At least ${draft.minTopics} topics`)
    if (draft.tellParentOnMiss !== current.tellParentOnMiss) changes.push(draft.tellParentOnMiss ? 'Parent alert on' : 'Parent alert off')
    saveRule(exam, draft, adminId, changes)
    toast.success(`${EXAM_META[exam].name} rules saved`, { description: 'They apply from the next paper. Papers open today keep their current window.' })
    onClose()
  }

  return (
    <>
      <Drawer
        open={!!exam}
        onOpenChange={(o) => !o && tryClose()}
        title={exam ? `${EXAM_META[exam].name} test rules` : ''}
        description="Applies to every student preparing for this exam."
        width="lg"
        footer={
          <>
            <Button variant="secondary" onClick={tryClose}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!dirty || !!minErr}>
              Save rules
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-6">
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">When papers are open</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Opens at">
                  {(id) => (
                    <Select id={id} value={draft.openHour} onChange={(e) => set('openHour', Number(e.target.value))}>
                      {OPEN_HOURS.map((h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Closes at">
                  {(id) => (
                    <Select id={id} value={draft.closeHour} onChange={(e) => set('closeHour', Number(e.target.value))}>
                      {CLOSE_HOURS.map((h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <p className="text-sm text-ink-3">
                On the student's own test day. Papers stay open for {draft.closeHour - draft.openHour} hours.
              </p>
            </fieldset>

            <fieldset className="space-y-3 border-t border-line pt-5">
              <legend className="sr-only">Combined paper</legend>
              <p className="text-sm font-semibold text-ink">Combined paper</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Every" hint="All subjects in the real exam pattern.">
                  {(id, desc) => (
                    <Select id={id} aria-describedby={desc} value={draft.combinedEveryWeeks} onChange={(e) => set('combinedEveryWeeks', Number(e.target.value))}>
                      {[2, 3, 4, 5, 6, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} weeks
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Next one in">
                  {(id) => (
                    <Select
                      id={id}
                      value={nextCombined ? nextCombined.toISOString() : ''}
                      onChange={(e) => set('combinedFrom', new Date(e.target.value).toISOString())}
                    >
                      {weeks.map((w, i) => (
                        <option key={w.toISOString()} value={w.toISOString()}>
                          {i === 0 ? 'This week' : i === 1 ? 'Next week' : `Week of ${formatDate(w, { day: 'numeric', month: 'short' })}`}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t border-line pt-5">
              <legend className="sr-only">Paper and reminders</legend>
              <p className="text-sm font-semibold text-ink">Paper and reminders</p>
              <Field label="Fewest topics in a paper" error={minErr} hint="Papers come from the week's topics. If a student covered fewer, earlier covered topics fill the rest.">
                {(id, desc, invalid) => (
                  <Input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={10}
                    aria-describedby={desc}
                    invalid={invalid}
                    value={Number.isNaN(draft.minTopics) ? '' : draft.minTopics}
                    onChange={(e) => set('minTopics', e.target.value === '' ? NaN : Number(e.target.value))}
                    className="max-w-[140px]"
                  />
                )}
              </Field>
              <Field label="Reminder before the paper opens">
                {(id) => (
                  <Select id={id} value={draft.reminderHours} onChange={(e) => set('reminderHours', Number(e.target.value))} className="max-w-[240px]">
                    {[2, 6, 12, 24].map((h) => (
                      <option key={h} value={h}>
                        {h} hours before
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Switch
                checked={draft.tellParentOnMiss}
                onCheckedChange={(v) => set('tellParentOnMiss', v)}
                label="Alert the parent when a test is missed"
                description="Sent the next morning with the date of the next test."
              />
            </fieldset>
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard your changes?"
        body="The rules you changed for this exam are not saved."
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          setDiscard(false)
          onClose()
        }}
      />
    </>
  )
}

/* ------------------------------------------------------------------ preview */

function PreviewDrawer({ state, monday, weekLabel, onClose }: { state: { studentId?: string; exam?: ExamId } | null; monday: Date; weekLabel: string; onClose: () => void }) {
  const students = useDb(
    (d) => {
      const end = addDays(monday, 7)
      return d.students
        .filter((s) => d.users.find((u) => u.id === s.userId)?.status === 'active' && s.onboarding === 'done')
        .map((s) => {
          const topics = new Set(d.activity.filter((a) => a.studentId === s.userId && a.topicId && new Date(a.at) >= monday && new Date(a.at) < end).map((a) => a.topicId))
          return { id: s.userId, name: d.users.find((u) => u.id === s.userId)!.name, exam: s.exam, group: s.group, topics: topics.size }
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    [monday.getTime()],
  )
  const [studentId, setStudentId] = useState('')
  const [paper, setPaper] = useState<PaperSubject>('physics')
  const [seed, setSeed] = useState(7)

  useEffect(() => {
    if (!state) return
    const ofExam = students.filter((s) => s.exam === (state.exam ?? 'JEE'))
    const busiest = [...ofExam].sort((a, b) => b.topics - a.topics)[0]
    const first = state.studentId ?? busiest?.id ?? students[0]?.id ?? ''
    setStudentId(first)
    setPaper('physics')
    setSeed(7)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const student = students.find((s) => s.id === studentId)
  const subjects: PaperSubject[] = student ? [...subjectsFor(student.exam, student.group), 'combined'] : []
  const paperData = useDb((d) => (studentId && d.students.some((s) => s.userId === studentId) ? buildPaper(d, studentId, paper, monday, seed) : null), [studentId, paper, monday.getTime(), seed])

  return (
    <Drawer
      open={!!state}
      onOpenChange={(o) => !o && onClose()}
      title="Sample paper"
      description={`Built the way the test day builds it, from ${weekLabel.toLowerCase()}'s study.`}
      width="xl"
      footer={
        <>
          <Button variant="secondary" leftIcon={<RefreshCw />} onClick={() => setSeed((s) => s + 31)}>
            Another sample
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Student" hint="Papers use this student's covered topics.">
            {(id, desc) => (
              <Select id={id} aria-describedby={desc} value={studentId} onChange={(e) => (setStudentId(e.target.value), setPaper('physics'))}>
                {EXAMS.map((e) => (
                  <optgroup key={e} label={EXAM_META[e].name}>
                    {students
                      .filter((s) => s.exam === e)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.topics} {s.topics === 1 ? 'topic' : 'topics'} this week
                        </option>
                      ))}
                  </optgroup>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <ChipGroup label="Paper" value={paper} onChange={setPaper} options={subjects.map((s) => ({ value: s, label: paperName(s) }))} />

        {paperData && <PaperView paper={paperData} which={paper} name={student?.name ?? ''} />}
      </div>
    </Drawer>
  )
}

function PaperView({ paper, which, name }: { paper: ReturnType<typeof buildPaper>; which: PaperSubject; name: string }) {
  const [all, setAll] = useState(false)
  useEffect(() => setAll(false), [which, name])
  const items = paper.sections.flatMap((s) => s.items)
  const want = paper.sections.reduce((n, s) => n + s.want, 0)
  const fromWeek = items.filter((i) => i.thisWeek).length
  const short = paper.sections.filter((s) => s.items.length < s.want)
  const diff = { easy: 0, medium: 0, hard: 0 }
  for (const i of items) diff[i.q.difficulty]++
  const m = paper.marking
  const limit = all ? Infinity : 12
  const starts = paper.sections.map((_, i) => paper.sections.slice(0, i).reduce((t, x) => t + x.items.length, 0))

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-gray-50/70 p-4 text-sm sm:grid-cols-4">
        <Fact label="Questions" value={<span className="tabular">{items.length < want ? `${items.length} of ${want}` : want}</span>} />
        <Fact label="Time" value={`${paper.durationMin} min`} />
        <Fact label="Marking" value={`+${m.correct} / ${m.wrong ? `−${Math.abs(m.wrong)}` : '0'}`} />
        <Fact label="From this week" value={`${fromWeek} Q · ${paper.weekTopics} ${paper.weekTopics === 1 ? 'topic' : 'topics'}`} />
      </dl>

      {short.map((s) => (
        <Banner
          key={s.subject}
          tone="warning"
          title={`Not enough checked ${SUBJECT_NAME[s.subject]} questions`}
          action={
            <Link to="/admin/ai" className="font-semibold text-warning-text underline">
              Open AI studio
            </Link>
          }
        >
          The paper needs {s.want}; the bank has {s.items.length} checked {paper.exam} questions. Students get a shorter paper until more are added.
        </Banner>
      ))}
      {paper.weekTopics < paper.minTopics && (
        <Banner tone="info" title={`${name.split(' ')[0]} covered ${paper.weekTopics} ${paper.weekTopics === 1 ? 'topic' : 'topics'} this week`}>
          The rule asks for at least {paper.minTopics}, so earlier covered topics fill the rest of the paper.
        </Banner>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-3">
        <span>Difficulty:</span>
        <span>{diff.easy} easy</span>
        <span>{diff.medium} medium</span>
        <span>{diff.hard} hard</span>
        <span className="ml-auto">{items.filter((i) => i.q.type === 'numerical').length} numerical</span>
      </div>

      {paper.sections.map((s, si) => {
        const visible = s.items.slice(0, Math.max(0, limit - starts[si]))
        if (!visible.length) return null
        return (
          <section key={s.subject} aria-label={SUBJECT_NAME[s.subject]}>
            {which === 'combined' && (
              <h3 className="mb-2 mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="size-2 rounded-full" style={{ background: SUBJECT_COLOR[s.subject] }} aria-hidden />
                {SUBJECT_NAME[s.subject]} · {s.items.length} questions
              </h3>
            )}
            <ol className="space-y-2" start={starts[si] + 1}>
              {visible.map((it, i) => (
                <PaperQuestion key={it.q.id} n={starts[si] + i + 1} item={it} subject={s.subject} />
              ))}
            </ol>
          </section>
        )
      })}
      {items.length > 12 && (
        <Button variant="ghost" block onClick={() => setAll((x) => !x)}>
          {all ? 'Show fewer' : `Show all ${items.length} questions`}
        </Button>
      )}
    </div>
  )
}

function PaperQuestion({ n, item, subject }: { n: number; item: ReturnType<typeof buildPaper>['sections'][number]['items'][number]; subject: SubjectId }) {
  const topic = useDb((d) => findTopic(d, item.q.topicId)?.topic.name ?? '', [item.q.topicId])
  return (
    <li className="flex gap-3 rounded-xl border border-line p-3">
      <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-caption font-semibold text-ink-2">{n}</span>
      <div className="min-w-0 flex-1">
        <RichText text={item.q.stem} className="line-clamp-3 text-sm text-ink" />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={item.thisWeek ? 'primary' : 'neutral'}>{item.thisWeek ? 'This week' : 'Revision'}</Badge>
          <DifficultyBadge value={item.q.difficulty} />
          <Badge tone="neutral">{item.q.type === 'mcq' ? 'MCQ' : 'Numerical'}</Badge>
          <span className="truncate text-caption text-ink-3">
            <span className="sr-only">{SUBJECT_NAME[subject]}, </span>
            {topic}
          </span>
        </div>
      </div>
      <Link to={`/admin/questions/${encodeURIComponent(item.q.id)}`} className="self-start rounded-full p-1.5 text-ink-3 hover:bg-gray-100 hover:text-primary-700" aria-label={`Open question ${n} in the question bank`}>
        <ExternalLink className="size-4" />
      </Link>
    </li>
  )
}
