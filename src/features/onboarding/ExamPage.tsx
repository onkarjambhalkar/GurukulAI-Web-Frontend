import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ArrowRight, Atom, BookOpenCheck, Check, ClipboardList, GraduationCap, Info, Stethoscope } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { db, useDb } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, subjectsFor, type ExamId, type StudyGroup } from '@/data/types'
import { studentOf } from '@/data/services/students'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RadioCard } from '@/components/ui/field'
import { formatINR } from '@/lib/format'
import { cn, sleep } from '@/lib/utils'
import { redirectFor } from './lib'

const ICON: Record<ExamId, ReactNode> = { JEE: <Atom />, NEET: <Stethoscope />, CET: <GraduationCap /> }
const GROUP_LABEL: Record<ExamId, string> = { JEE: 'PCM', NEET: 'PCB', CET: 'PCM or PCB group' }
const FOR: Record<ExamId, string> = { JEE: 'Engineering (NITs, IIITs and more)', NEET: 'Medical (MBBS, BDS and more)', CET: 'Maharashtra engineering, pharmacy and agriculture' }

/** ST-01 Choose exam: first login only; pre-selected from registration. */
export default function ExamPage() {
  usePageMeta({ title: 'Choose your exam' })
  const user = useUser()
  const navigate = useNavigate()
  const data = useDb(
    (d) => ({
      s: studentOf(d, user.id),
      patterns: d.examPatterns,
      prices: d.pricingPlans.filter((p) => p.active && !p.archived),
    }),
    [user.id],
  )
  const [exam, setExam] = useState<ExamId>(data.s.exam)
  const [group, setGroup] = useState<StudyGroup>(data.s.group)
  const [saving, setSaving] = useState(false)

  const redirect = redirectFor('exam', data.s.onboarding)
  if (redirect) return <Navigate to={redirect} replace />

  const changed = exam !== data.s.exam || (exam === 'CET' && group !== data.s.group)
  const effectiveGroup: StudyGroup = exam === 'JEE' ? 'PCM' : exam === 'NEET' ? 'PCB' : group

  const save = async () => {
    setSaving(true)
    await sleep(500)
    db.update((d) => {
      const s = studentOf(d, user.id)
      s.exam = exam
      s.group = effectiveGroup
      s.onboarding = 'plan'
    })
    navigate('/onboarding/plan')
  }

  return (
    <div className="mx-auto max-w-4xl">
      <header className="max-w-2xl">
        <p className="text-sm font-semibold text-primary-700">Welcome, {user.name.split(' ')[0]}</p>
        <h1 className="t-h1 mt-1 text-ink">Which exam are you preparing for?</h1>
        <p className="mt-2 text-ink-2">Your syllabus, weekly tests and study plan follow this exam. We picked the one you chose when you signed up; change it here if you need to.</p>
      </header>

      <fieldset className="mt-8">
        <legend className="sr-only">Exam</legend>
        <div className="grid gap-4 md:grid-cols-3">
          {(['JEE', 'NEET', 'CET'] as ExamId[]).map((id) => {
            const meta = EXAM_META[id]
            const pattern = data.patterns.find((p) => p.exam === id)
            const price = data.prices.find((p) => p.exam === id)
            const subs = id === 'CET' ? null : subjectsFor(id)
            return (
              <label
                key={id}
                className={cn(
                  'group relative flex cursor-pointer flex-col rounded-3xl border-2 border-line bg-card p-5 shadow-card transition-[border-color,box-shadow,background-color] hover:border-primary-200 hover:shadow-raised',
                  'has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50/40 has-[:checked]:shadow-raised has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/15',
                )}
              >
                <input type="radio" name="exam" value={id} checked={exam === id} onChange={() => setExam(id)} className="peer sr-only" aria-describedby={`exam-${id}-desc`} />
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 transition-colors group-has-[:checked]:bg-primary-600 group-has-[:checked]:text-white [&_svg]:size-6" aria-hidden>
                    {ICON[id]}
                  </span>
                  <span
                    aria-hidden
                    className="flex size-6 items-center justify-center rounded-full border-2 border-line-strong text-white transition-colors group-has-[:checked]:border-primary-600 group-has-[:checked]:bg-primary-600"
                  >
                    <Check className="size-3.5 opacity-0 transition-opacity group-has-[:checked]:opacity-100" strokeWidth={3} />
                  </span>
                </div>
                <span className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="font-display text-xl font-semibold text-ink">{meta.name}</span>
                  <Badge tone="neutral">{GROUP_LABEL[id]}</Badge>
                </span>
                <span id={`exam-${id}-desc`} className="mt-1 block text-sm text-ink-3">
                  {FOR[id]}
                </span>
                {data.s.exam === id && (
                  <span className="mt-3">
                    <Badge tone="primary" icon={<Check aria-hidden />}>
                      Chosen at sign-up
                    </Badge>
                  </span>
                )}
                <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm text-ink-2">
                  <li className="flex items-start gap-2">
                    <BookOpenCheck className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                    <span>
                      {subs ? subs.map((s) => SUBJECT_NAME[s]).join(', ') : 'Physics, Chemistry, and Maths or Biology'} · {meta.board}
                    </span>
                  </li>
                  {pattern && (
                    <li className="flex items-start gap-2">
                      <ClipboardList className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                      <span>
                        {pattern.perSubject.questions} questions a subject · +{pattern.marking.correct} right, {pattern.marking.wrong ? `${pattern.marking.wrong} wrong` : 'no negative marking'}
                      </span>
                    </li>
                  )}
                </ul>
                {price && (
                  <span className="mt-auto pt-4">
                    <span className="tabular font-display text-lg font-semibold text-ink">{formatINR(price.price)}</span>
                    <span className="text-sm text-ink-3"> · {price.validity === 'one_year' ? '1 year' : 'until the exam'}</span>
                  </span>
                )}
              </label>
            )
          })}
        </div>
      </fieldset>

      {exam === 'CET' && (
        <fieldset className="mt-6 animate-fade-in rounded-3xl border border-line bg-card p-5 shadow-card">
          <legend className="sr-only">MHT-CET group</legend>
          <p className="font-display text-lg font-semibold text-ink" aria-hidden>
            Your MHT-CET group
          </p>
          <p className="mt-0.5 text-sm text-ink-3">You study the Maharashtra Board syllabus. Pick the subjects you will take in the exam.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(['PCM', 'PCB'] as StudyGroup[]).map((g) => (
              <RadioCard
                key={g}
                name="group"
                value={g}
                checked={group === g}
                onChange={() => setGroup(g)}
                title={g === 'PCM' ? 'PCM: Physics, Chemistry, Maths' : 'PCB: Physics, Chemistry, Biology'}
                description={g === 'PCM' ? 'For engineering and technology' : 'For pharmacy, agriculture and allied courses'}
              />
            ))}
          </div>
        </fieldset>
      )}

      {changed && (
        <p role="status" className="mt-6 flex items-start gap-2.5 rounded-2xl bg-info-subtle/70 px-4 py-3 text-sm text-info-text">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            You are changing from {EXAM_META[data.s.exam].name}
            {data.s.exam === 'CET' ? ` (${data.s.group})` : ''} to {EXAM_META[exam].name}
            {exam === 'CET' ? ` (${group})` : ''}. Your syllabus, tests and plan price will change to match.
          </span>
        </p>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t border-line bg-page/95 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-sm text-ink-3 sm:text-left">
            {EXAM_META[exam].name} · {subjectsFor(exam, effectiveGroup)
              .map((s) => SUBJECT_NAME[s])
              .join(', ')}
          </p>
          <Button size="lg" onClick={save} loading={saving} rightIcon={<ArrowRight />} className="sm:min-w-56">
            Continue
          </Button>
        </div>
      </div>
    </div>
  )
}
