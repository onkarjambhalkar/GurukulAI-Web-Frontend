import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, Flag, Library, PenLine, PlayCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { db, useDb } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, WEEKDAYS, WEEKDAY_LONG, type Chapter, type ClassLevel, type PlanTaskType, type SubjectId, type Weekday } from '@/data/types'
import { chaptersOfStudent, studentOf, subjectsOfStudent } from '@/data/services/students'
import { notify } from '@/data/services/loop'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { ChipGroup } from '@/components/ui/misc'
import { SUBJECT_COLOR } from '@/components/common/charts'
import { formatMinutes, formatWeekdayDate } from '@/lib/format'
import { cn, pluralize, sleep } from '@/lib/utils'
import { buildStarterPlan, firstTestDate, redirectFor, starterChapters, starterTasks } from './lib'

const TASK_ICON: Record<PlanTaskType, typeof BookOpen> = { lesson: BookOpen, notes: PenLine, video: PlayCircle, practice: Flag, test: ClipboardCheck }

/** ST-04 Syllabus and starter plan: full syllabus tree, Chapter 1 starter plan, weekly test day. */
export default function SyllabusPage() {
  usePageMeta({ title: 'Your syllabus' })
  const user = useUser()
  const navigate = useNavigate()
  const data = useDb((d) => {
    const s = studentOf(d, user.id)
    return { s, chapters: chaptersOfStudent(d, user.id), subjects: subjectsOfStudent(d, user.id), starters: starterChapters(d, user.id), hasPlan: d.plans.some((p) => p.studentId === user.id) }
  }, [user.id])
  const [ready, setReady] = useState(false)
  const [subject, setSubject] = useState<SubjectId>(data.subjects[0])
  const [testDay, setTestDay] = useState<Weekday>(data.s.testDay)
  const [open, setOpen] = useState<Set<string>>(() => new Set(data.starters.map((c) => c.id)))
  const [starting, setStarting] = useState(false)

  // The syllabus comes from the server in the real app; show its loading state briefly.
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 450)
    return () => window.clearTimeout(t)
  }, [])

  const tasks = useMemo(() => starterTasks(data.starters, testDay), [data.starters, testDay])

  const redirect = redirectFor('syllabus', data.s.onboarding)
  if (redirect && !starting) return <Navigate to={redirect} replace />

  const exam = EXAM_META[data.s.exam]
  const totalTopics = data.chapters.reduce((n, c) => n + c.topics.length, 0)
  const bySubject = data.chapters.filter((c) => c.subject === subject)
  const first = firstTestDate(testDay)

  const start = async () => {
    setStarting(true)
    await sleep(900)
    db.update((d) => {
      const s = studentOf(d, user.id)
      s.testDay = testDay
      if (!d.plans.some((p) => p.studentId === user.id)) d.plans.push(buildStarterPlan(d, user.id, testDay))
      s.onboarding = 'done'
      notify(d, user.id, { type: 'plan_ready', title: 'Your starter plan is ready', body: `Start with Chapter 1. Your first weekly test is on ${formatWeekdayDate(first)}.`, to: '/plan' })
    })
    toast.success('You are all set', { description: 'Start with Chapter 1 today.' })
    navigate('/home', { replace: true })
  }

  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="space-y-6">
      <header className="max-w-2xl">
        <p className="text-sm font-semibold text-primary-700">Last step</p>
        <h1 className="t-h1 mt-1 text-ink">Your syllabus and starter plan</h1>
        <p className="mt-2 text-ink-2">Here is everything you will study for {exam.name}, and where to begin. Pick your weekly test day, then start learning.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        {/* ------------------------------------------------------------ syllabus tree */}
        <Card padded={false} className="min-w-0 overflow-hidden">
          <div className="border-b border-line p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden>
                  <Library className="size-5" />
                </span>
                <div>
                  <h2 className="t-h3 text-ink">Full syllabus</h2>
                  <p className="text-sm text-ink-3">
                    {ready ? `${pluralize(data.chapters.length, 'chapter')} · ${pluralize(totalTopics, 'topic')} · Class 11 and 12` : 'Loading your syllabus…'}
                  </p>
                </div>
              </div>
              <Badge tone="accent" icon={<BookOpen aria-hidden />}>
                {exam.board}
              </Badge>
            </div>
            <ChipGroup
              className="mt-4"
              label="Subject"
              value={subject}
              onChange={setSubject}
              options={data.subjects.map((s) => ({ value: s, label: SUBJECT_NAME[s], count: data.chapters.filter((c) => c.subject === s).length }))}
            />
          </div>

          {!ready ? (
            <div className="space-y-3 p-4 sm:p-5" aria-busy aria-label="Loading syllabus">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="size-8 rounded-lg" />
                  <Skeleton className={cn('h-4', i % 2 ? 'w-2/3' : 'w-1/2')} />
                  <Skeleton className="ml-auto h-4 w-16" />
                </div>
              ))}
            </div>
          ) : (
            <div className="p-2 sm:p-3">
              {([11, 12] as ClassLevel[]).map((cls) => {
                const list = bySubject.filter((c) => c.classLevel === cls)
                if (!list.length) return null
                const marks = list.reduce((n, c) => n + c.weightage, 0)
                return (
                  <section key={cls} aria-labelledby={`cls-${cls}`} className="mb-2">
                    <div className="flex items-center justify-between px-3 pb-1 pt-3">
                      <h3 id={`cls-${cls}`} className="text-caption font-semibold uppercase tracking-wider text-ink-3">
                        Class {cls} · {SUBJECT_NAME[subject]}
                      </h3>
                      <span className="tabular text-caption text-ink-3">
                        {pluralize(list.length, 'chapter')} · ~{marks} marks
                      </span>
                    </div>
                    <ul>
                      {list.map((c) => (
                        <ChapterRow key={c.id} c={c} open={open.has(c.id)} starter={data.starters.some((x) => x.id === c.id)} onToggle={() => toggle(c.id)} />
                      ))}
                    </ul>
                  </section>
                )
              })}
              <p className="px-3 pb-2 pt-1 text-caption text-ink-3">Marks are the expected share of a 100-mark {SUBJECT_NAME[subject]} paper, from past {exam.name} papers.</p>
            </div>
          )}
        </Card>

        {/* ------------------------------------------------------------ starter plan */}
        <div className="min-w-0 space-y-6 lg:sticky lg:top-24">
          <section aria-labelledby="starter-title" className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-raised sm:p-6">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-white/10 blur-2xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 right-10 size-48 rounded-full bg-gold-500/25 blur-3xl" />
            <p className="relative flex items-center gap-2 text-sm font-semibold text-white/75">
              <Sparkles className="size-4 text-gold-500" aria-hidden /> Your starter plan
            </p>
            <h2 id="starter-title" className="relative mt-1 font-display text-[26px] font-semibold leading-8">
              Chapter 1
            </h2>
            <p className="relative mt-1 text-sm text-white/80">Every student begins here. After your first chapter tests, we find your weak topics and build your own plan.</p>
            <ul className="relative mt-4 space-y-2">
              {data.starters.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: SUBJECT_COLOR[c.subject] }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-caption text-white/65">{SUBJECT_NAME[c.subject]}</span>
                    <span className="block truncate font-semibold">{c.name}</span>
                  </span>
                  <span className="tabular shrink-0 text-caption text-white/70">{pluralize(c.topics.length, 'topic')}</span>
                </li>
              ))}
            </ul>
          </section>

          <Card>
            <fieldset>
              <legend className="t-h3 text-ink">Weekly test day</legend>
              <p className="mt-0.5 text-sm text-ink-3">Your subject tests and the combined test open on this day every week.</p>
              <div className="mt-4 grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((d) => (
                  <label
                    key={d}
                    className="flex h-12 cursor-pointer flex-col items-center justify-center rounded-xl border border-line-strong text-sm font-semibold text-ink-2 transition-colors hover:border-primary-300 has-[:checked]:border-primary-600 has-[:checked]:bg-primary-600 has-[:checked]:text-white has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/20"
                  >
                    <input type="radio" name="testDay" value={d} checked={testDay === d} onChange={() => setTestDay(d)} className="sr-only" aria-label={WEEKDAY_LONG[d]} />
                    <span aria-hidden>{d}</span>
                  </label>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-sm text-ink-2" aria-live="polite">
                <CalendarDays className="size-4 shrink-0 text-primary-600" aria-hidden />
                <span>
                  First weekly test: <span className="font-semibold text-ink">{formatWeekdayDate(first)}</span>
                </span>
              </p>
            </fieldset>
          </Card>

          <Card>
            <h2 className="t-h3 text-ink">Your first week</h2>
            <p className="mt-0.5 text-sm text-ink-3">Lesson, notes, video, practice, then a chapter test, on the days before your test.</p>
            <WeekPreview tasks={tasks} testDay={testDay} />
          </Card>

          <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-page/95 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <Button size="lg" block onClick={start} loading={starting} rightIcon={<ArrowRight />} disabled={!ready}>
              {starting ? 'Setting up your plan…' : 'Start learning'}
            </Button>
            <p className="mt-2 text-center text-caption text-ink-3">You can change your test day later in Settings.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ chapter row */

function ChapterRow({ c, open, starter, onToggle }: { c: Chapter; open: boolean; starter: boolean; onToggle: () => void }) {
  const panel = `ch-${c.id}`
  return (
    <li className={cn('rounded-2xl transition-colors', open && 'bg-gray-50')}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panel} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-gray-50">
        <span className={cn('tabular flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold', starter ? 'bg-gold-100 text-gold-700' : 'bg-primary-50 text-primary-700')}>{c.order}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-ink">{c.name}</span>
            {starter && (
              <Badge tone="accent" className="h-5 px-2">
                Starter
              </Badge>
            )}
          </span>
          <span className="block text-caption text-ink-3">{pluralize(c.topics.length, 'topic')}</span>
        </span>
        <span className="tabular shrink-0 text-right">
          <span className="block text-sm font-semibold text-ink">{c.weightage}</span>
          <span className="block text-caption text-ink-3">marks</span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul id={panel} className="animate-fade-in space-y-1 px-3 pb-3 pl-14">
          {c.topics.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 border-l-2 border-line py-1.5 pl-3 text-sm">
              <span className="text-ink-2">{t.name}</span>
              <span className="tabular shrink-0 text-caption text-ink-3">{t.weightage} marks</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/* ------------------------------------------------------------------ week preview */

function WeekPreview({ tasks, testDay }: { tasks: ReturnType<typeof starterTasks>; testDay: Weekday }) {
  const days = [...new Set(tasks.map((t) => t.day))]
  return (
    <ol className="mt-4 space-y-3">
      {days.map((day) => {
        const list = tasks.filter((t) => t.day === day)
        const mins = list.reduce((n, t) => n + t.minutes, 0)
        return (
          <li key={day} className="flex gap-3">
            <span className="w-10 shrink-0 pt-0.5 text-sm font-semibold text-ink">{day}</span>
            <div className="min-w-0 flex-1 border-l border-line pl-3">
              <ul className="space-y-1.5">
                {list.map((t) => {
                  const Icon = TASK_ICON[t.type]
                  return (
                    <li key={t.id} className="flex items-center gap-2 text-sm text-ink-2">
                      <Icon className="size-4 shrink-0 text-ink-3" aria-hidden />
                      <span className="truncate">{t.title}</span>
                    </li>
                  )
                })}
              </ul>
              <p className="tabular mt-1 text-caption text-ink-3">{formatMinutes(mins)}</p>
            </div>
          </li>
        )
      })}
      <li className="flex gap-3">
        <span className="w-10 shrink-0 pt-0.5 text-sm font-semibold text-primary-700">{testDay}</span>
        <p className="flex flex-1 items-center gap-2 rounded-xl bg-primary-50 px-3 py-2 text-sm font-semibold text-primary-700">
          <CalendarDays className="size-4 shrink-0" aria-hidden /> Weekly tests
        </p>
      </li>
    </ol>
  )
}
