import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { AlertCircle, ArrowLeft, ArrowRight, Atom, GraduationCap, Info, ShieldCheck, Stethoscope } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { db } from '@/data/db'
import { EXAM_META, SUBJECT_NAME, subjectsFor, type ClassLevel, type ExamId, type StudyGroup } from '@/data/types'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, Input, PasswordInput, PhoneInput, RadioCard } from '@/components/ui/field'
import { sleep } from '@/lib/utils'
import { AuthCard, AuthHeading, PasswordRules, StepProgress } from './parts'
import {
  emailError,
  emptyDraft,
  findUser,
  mobile10,
  mobileError,
  passwordError,
  readDraft,
  registerOtpKey,
  saveDraft,
  sendOtp,
  type RegisterDraft,
} from './lib'

const STEPS = ['Account', 'Study', 'Parent']

const EXAMS: { id: ExamId; icon: ReactNode; blurb: string }[] = [
  { id: 'JEE', icon: <Atom />, blurb: 'Engineering · Physics, Chemistry, Maths' },
  { id: 'NEET', icon: <Stethoscope />, blurb: 'Medical · Physics, Chemistry, Biology' },
  { id: 'CET', icon: <GraduationCap />, blurb: 'Maharashtra · PCM or PCB group' },
]

function examFromParam(v: string | null): ExamId | undefined {
  const x = v?.trim().toUpperCase()
  if (!x) return undefined
  if (x.startsWith('JEE')) return 'JEE'
  if (x.startsWith('NEET')) return 'NEET'
  if (x.includes('CET')) return 'CET'
  return undefined
}

type Errors = Partial<Record<'name' | 'email' | 'mobile' | 'password' | 'classLevel' | 'exam' | 'group' | 'parentName' | 'parentMobile' | 'parentEmail' | 'consent', ReactNode>>

/** SH-04 Register: a 3-step form (Account, Study, Parent). Data stays in this tab until the mobile is verified. */
export default function RegisterPage() {
  usePageMeta({ title: 'Create account' })
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const editState = location.state as { step?: number; focus?: string } | null

  const [draft, setDraft] = useState<RegisterDraft>(() => {
    const saved = readDraft() ?? emptyDraft()
    const exam = saved.exam ?? examFromParam(params.get('exam'))
    const cls = Number(params.get('class'))
    return {
      ...saved,
      exam,
      group: saved.group ?? (exam === 'JEE' ? 'PCM' : exam === 'NEET' ? 'PCB' : undefined),
      classLevel: saved.classLevel ?? (cls === 11 || cls === 12 ? (cls as ClassLevel) : undefined),
      step: editState?.step ?? saved.step ?? 0,
    }
  })
  const [errors, setErrors] = useState<Errors>({})
  const [loading, setLoading] = useState(false)
  const refs = useRef<Record<string, HTMLInputElement | null>>({})
  const step = draft.step

  useEffect(() => saveDraft(draft), [draft])

  // "Edit number" from the OTP screen lands here with the mobile field focused.
  useEffect(() => {
    if (editState?.focus) window.setTimeout(() => refs.current[editState.focus!]?.focus(), 50)
  }, [editState?.focus])

  const set = <K extends keyof RegisterDraft>(k: K, v: RegisterDraft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    if (errors[k as keyof Errors]) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const focusFirst = (e: Errors, order: (keyof Errors)[]) => {
    const first = order.find((k) => e[k])
    if (first) window.setTimeout(() => refs.current[first]?.focus(), 0)
  }

  const validate = (s: number): Errors => {
    const e: Errors = {}
    const users = db.get().users
    if (s === 0) {
      if (draft.name.trim().length < 2) e.name = 'Enter your full name.'
      else if (!/^[\p{L} .'-]+$/u.test(draft.name.trim())) e.name = 'Use letters only in your name.'
      e.email = emailError(draft.email)
      e.mobile = mobileError(draft.mobile)
      e.password = passwordError(draft.password)
      if (!e.email && users.some((u) => u.email?.toLowerCase() === draft.email.trim().toLowerCase()))
        e.email = (
          <>
            An account already uses this email.{' '}
            <Link to="/login" state={{ identifier: draft.email.trim() }} className="font-semibold underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/forgot-password" state={{ identifier: draft.email.trim() }} className="font-semibold underline">
              reset your password
            </Link>
            .
          </>
        )
      if (!e.mobile && users.some((u) => u.mobile && mobile10(u.mobile) === mobile10(draft.mobile)))
        e.mobile = (
          <>
            An account already uses this mobile number.{' '}
            <Link to="/login" state={{ identifier: mobile10(draft.mobile) }} className="font-semibold underline">
              Log in instead
            </Link>
            .
          </>
        )
    }
    if (s === 1) {
      if (!draft.classLevel) e.classLevel = 'Choose your class.'
      if (!draft.exam) e.exam = 'Choose the exam you are preparing for.'
      else if (draft.exam === 'CET' && !draft.group) e.group = 'Choose your group for MHT-CET.'
    }
    if (s === 2) {
      if (draft.parentName.trim().length < 2) e.parentName = "Enter your parent's or guardian's name."
      e.parentMobile = mobileError(draft.parentMobile, "parent's mobile number")
      if (!e.parentMobile && mobile10(draft.parentMobile) === mobile10(draft.mobile)) e.parentMobile = 'This is your own number. Enter your parent’s mobile number.'
      if (!e.parentMobile) {
        const other = findUser(db.get(), draft.parentMobile)
        if (other && other.role !== 'parent') e.parentMobile = 'This number belongs to another GurukulAI account. Enter a different number.'
      }
      if (draft.parentEmail.trim()) e.parentEmail = emailError(draft.parentEmail)
      if (!draft.consent) e.consent = 'Tick the box to confirm your parent agrees.'
    }
    for (const k of Object.keys(e) as (keyof Errors)[]) if (!e[k]) delete e[k]
    return e
  }

  const next = async () => {
    const e = validate(step)
    setErrors(e)
    if (Object.keys(e).length) {
      focusFirst(e, ['name', 'email', 'mobile', 'password', 'classLevel', 'exam', 'group', 'parentName', 'parentMobile', 'parentEmail', 'consent'])
      return
    }
    if (step < 2) {
      setDraft((d) => ({ ...d, step: d.step + 1 }))
      window.scrollTo({ top: 0 })
      return
    }
    setLoading(true)
    await sleep(900)
    sendOtp(registerOtpKey(draft.mobile), 'register')
    const saved = { ...draft, name: draft.name.trim(), email: draft.email.trim().toLowerCase(), mobile: mobile10(draft.mobile), parentName: draft.parentName.trim(), parentMobile: mobile10(draft.parentMobile), parentEmail: draft.parentEmail.trim(), sentAt: new Date().toISOString() }
    saveDraft(saved)
    navigate('/verify')
  }

  const back = () => {
    setErrors({})
    setDraft((d) => ({ ...d, step: Math.max(0, d.step - 1) }))
  }

  const reg = (k: string) => (el: HTMLInputElement | null) => {
    refs.current[k] = el
  }

  return (
    <AuthCard>
      <AuthHeading title="Create your account" subtitle="It takes about 2 minutes. You will confirm your mobile number at the end." />
      <StepProgress steps={STEPS} current={step} />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        {step === 0 && (
          <div className="space-y-5" key="s0">
            <Field label="Full name" error={errors.name} required>
              {(id, d, inv) => (
                <Input ref={reg('name')} id={id} aria-describedby={d} invalid={inv} name="name" autoComplete="name" placeholder="e.g. Aditi Kulkarni" value={draft.name} onChange={(e) => set('name', e.target.value)} autoFocus={!editState?.focus} />
              )}
            </Field>
            <Field label="Email" error={errors.email} required>
              {(id, d, inv) => (
                <Input ref={reg('email')} id={id} aria-describedby={d} invalid={inv} type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={draft.email} onChange={(e) => set('email', e.target.value)} />
              )}
            </Field>
            <Field label="Mobile number" error={errors.mobile} hint="We will send a code to this number to confirm it." required>
              {(id, d, inv) => <PhoneInput ref={reg('mobile')} id={id} aria-describedby={d} invalid={inv} name="tel" placeholder="98765 43210" value={draft.mobile} onChange={(e) => set('mobile', e.target.value)} />}
            </Field>
            <Field label="Password" error={errors.password} required>
              {(id, d, inv) => (
                <div className="space-y-2.5">
                  <PasswordInput
                    ref={reg('password')}
                    id={id}
                    aria-describedby={[d, 'pw-rules'].filter(Boolean).join(' ')}
                    invalid={inv}
                    name="new-password"
                    autoComplete="new-password"
                    placeholder="Create a password"
                    value={draft.password}
                    onChange={(e) => set('password', e.target.value)}
                  />
                  <PasswordRules id="pw-rules" value={draft.password} />
                </div>
              )}
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-7" key="s1">
            <fieldset>
              <legend className="mb-2.5 text-sm font-semibold text-ink">
                Class<span className="ml-0.5 text-danger" aria-hidden>*</span>
              </legend>
              <div className="grid grid-cols-2 gap-3">
                {([11, 12] as ClassLevel[]).map((c, i) => (
                  <RadioCard
                    key={c}
                    ref={i === 0 ? reg('classLevel') : undefined}
                    name="classLevel"
                    value={c}
                    checked={draft.classLevel === c}
                    onChange={() => set('classLevel', c)}
                    aria-describedby={errors.classLevel ? 'err-class' : undefined}
                    title={`Class ${c}`}
                    description={c === 11 ? 'First year' : 'Board year'}
                    className="p-3.5"
                  />
                ))}
              </div>
              {errors.classLevel && <FieldError id="err-class">{errors.classLevel}</FieldError>}
            </fieldset>

            <fieldset>
              <legend className="mb-2.5 text-sm font-semibold text-ink">
                Exam you are preparing for<span className="ml-0.5 text-danger" aria-hidden>*</span>
              </legend>
              <div className="space-y-3">
                {EXAMS.map((x, i) => (
                  <RadioCard
                    key={x.id}
                    ref={i === 0 ? reg('exam') : undefined}
                    name="exam"
                    value={x.id}
                    checked={draft.exam === x.id}
                    onChange={() => {
                      set('exam', x.id)
                      set('group', x.id === 'JEE' ? 'PCM' : x.id === 'NEET' ? 'PCB' : undefined)
                    }}
                    aria-describedby={errors.exam ? 'err-exam' : undefined}
                    icon={x.icon}
                    title={EXAM_META[x.id].name}
                    description={x.blurb}
                  />
                ))}
              </div>
              {errors.exam && <FieldError id="err-exam">{errors.exam}</FieldError>}
            </fieldset>

            {draft.exam === 'CET' && (
              <fieldset className="animate-fade-in rounded-2xl border border-primary-100 bg-primary-50/40 p-4">
                <legend className="sr-only">MHT-CET group</legend>
                <p className="text-sm font-semibold text-ink" aria-hidden>
                  Your MHT-CET group<span className="ml-0.5 text-danger">*</span>
                </p>
                <p className="mt-0.5 text-sm text-ink-3">You study the Maharashtra Board syllabus for these subjects.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(['PCM', 'PCB'] as StudyGroup[]).map((g, i) => (
                    <RadioCard
                      key={g}
                      ref={i === 0 ? reg('group') : undefined}
                      name="group"
                      value={g}
                      checked={draft.group === g}
                      onChange={() => set('group', g)}
                      aria-describedby={errors.group ? 'err-group' : undefined}
                      title={g}
                      description={subjectsFor('CET', g)
                        .map((s) => SUBJECT_NAME[s])
                        .join(', ')}
                      className="p-3.5"
                    />
                  ))}
                </div>
                {errors.group && <FieldError id="err-group">{errors.group}</FieldError>}
              </fieldset>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5" key="s2">
            <div className="flex gap-3 rounded-2xl bg-info-subtle/60 px-4 py-3 text-sm text-info-text">
              <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
              <p>We send your parent an SMS invite. Once they confirm, they can see your scores, study time and plan. They cannot change anything.</p>
            </div>
            <Field label="Parent or guardian's name" error={errors.parentName} required>
              {(id, d, inv) => (
                <Input ref={reg('parentName')} id={id} aria-describedby={d} invalid={inv} name="parent-name" autoComplete="off" placeholder="e.g. Sunita Kulkarni" value={draft.parentName} onChange={(e) => set('parentName', e.target.value)} autoFocus />
              )}
            </Field>
            <Field label="Parent's mobile number" error={errors.parentMobile} hint="Your parent logs in with this number." required>
              {(id, d, inv) => <PhoneInput ref={reg('parentMobile')} id={id} aria-describedby={d} invalid={inv} name="parent-tel" autoComplete="off" placeholder="98765 43210" value={draft.parentMobile} onChange={(e) => set('parentMobile', e.target.value)} />}
            </Field>
            <Field label={<>Parent's email <span className="font-normal text-ink-3">(optional)</span></>} error={errors.parentEmail} hint="For weekly reports by email.">
              {(id, d, inv) => (
                <Input ref={reg('parentEmail')} id={id} aria-describedby={d} invalid={inv} type="email" name="parent-email" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="parent@example.com" value={draft.parentEmail} onChange={(e) => set('parentEmail', e.target.value)} />
              )}
            </Field>
            <div className={errors.consent ? 'rounded-2xl border border-danger/40 bg-danger-subtle/40 p-3.5' : 'rounded-2xl border border-line bg-gray-50 p-3.5'}>
              <Checkbox
                ref={reg('consent')}
                checked={draft.consent}
                onChange={(e) => set('consent', e.target.checked)}
                aria-invalid={!!errors.consent || undefined}
                aria-describedby={errors.consent ? 'err-consent' : undefined}
                label={<span className="font-semibold">My parent or guardian agrees to this account</span>}
                description="They know I am signing up, and they agree that GurukulAI keeps my study records and shares my progress with them. They will confirm this with a code on their phone."
              />
              {errors.consent && <FieldError id="err-consent">{errors.consent}</FieldError>}
            </div>
          </div>
        )}

        <div className="mt-8 flex gap-3">
          {step > 0 && (
            <Button type="button" variant="secondary" size="lg" onClick={back} leftIcon={<ArrowLeft />} disabled={loading}>
              Back
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1" loading={loading} rightIcon={step < 2 ? <ArrowRight /> : undefined}>
            {step < 2 ? 'Next' : loading ? 'Sending code…' : 'Create account'}
          </Button>
        </div>
        {step === 2 && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-caption text-ink-3">
            <ShieldCheck className="size-4 text-success" aria-hidden /> We send a 6-digit code to +91 {mobile10(draft.mobile).replace(/(\d{5})(\d{5})/, '$1 $2')}
          </p>
        )}
      </form>

      <p className="mt-8 border-t border-line pt-6 text-center text-ink-2">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-primary-700 hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  )
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-danger-text">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}
