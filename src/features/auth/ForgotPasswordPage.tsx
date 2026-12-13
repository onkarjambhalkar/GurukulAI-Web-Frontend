import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, CheckCircle2, KeyRound, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db } from '@/data/db'
import type { DBUser } from '@/data/seed/core'
import { Button } from '@/components/ui/button'
import { Field, Input, PasswordInput } from '@/components/ui/field'
import { Banner } from '@/components/ui/feedback'
import { maskEmail, maskMobile } from '@/lib/format'
import { sleep } from '@/lib/utils'
import { AuthCard, AuthHeading, OtpPanel, PasswordRules, StepProgress } from './parts'
import { clearFailures, digits, findUser, isEmail, passwordError, sendOtp } from './lib'

type Step = 'find' | 'otp' | 'reset' | 'done'
const STEPS = ['Find account', 'Verify', 'New password']

/** SH-06 Forgot password: email or mobile → OTP on that channel → new password → back to login. */
export default function ForgotPasswordPage() {
  usePageMeta({ title: 'Reset password' })
  const location = useLocation()
  const navigate = useNavigate()
  const initial = (location.state as { identifier?: string } | null)?.identifier ?? ''
  const [step, setStep] = useState<Step>('find')
  const [identifier, setIdentifier] = useState(initial)
  const [user, setUser] = useState<DBUser | null>(null)
  const [unlocked, setUnlocked] = useState(false)
  const channel: 'sms' | 'email' = identifier.includes('@') ? 'email' : 'sms'

  if (step === 'done' && user) {
    const admin = user.role === 'admin'
    return (
      <AuthCard>
        <div className="text-center" role="status">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-subtle text-success ring-8 ring-success-subtle/40" aria-hidden>
            <CheckCircle2 className="size-8" />
          </span>
          <h1 className="t-h2 mt-6 text-ink">Password changed</h1>
          <p className="mx-auto mt-2 max-w-sm text-ink-2">
            {unlocked ? 'Your account is unlocked. ' : ''}You can now log in with your new password.
          </p>
        </div>
        <Button size="lg" block className="mt-8" onClick={() => navigate(admin ? '/admin/login' : '/login', { replace: true, state: { identifier: identifier.trim() } })}>
          Log in
        </Button>
      </AuthCard>
    )
  }

  const current = step === 'find' ? 0 : step === 'otp' ? 1 : 2

  return (
    <AuthCard>
      <Link to="/login" className="-ml-1 mb-5 inline-flex items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-ink-2 hover:text-primary-700">
        <ArrowLeft className="size-4" aria-hidden /> Back to log in
      </Link>
      <AuthHeading
        icon={<KeyRound />}
        title={step === 'reset' ? 'Create a new password' : 'Reset your password'}
        subtitle={
          step === 'find'
            ? 'Enter the email or mobile number on your account. We will send you a code.'
            : step === 'otp'
              ? `Enter the code we sent ${channel === 'email' ? 'to your email' : 'by SMS'}.`
              : 'Choose a password you have not used on GurukulAI before.'
        }
      />
      <StepProgress steps={STEPS} current={current} />

      {step === 'find' && (
        <FindStep
          identifier={identifier}
          setIdentifier={setIdentifier}
          onFound={(u) => {
            setUser(u)
            sendOtp(`reset:${u.id}`, 'reset')
            setStep('otp')
          }}
        />
      )}
      {step === 'otp' && user && (
        <OtpPanel
          otpKey={`reset:${user.id}`}
          purpose="reset"
          channel={channel}
          sentTo={channel === 'email' ? maskEmail(user.email ?? identifier) : maskMobile(user.mobile ?? identifier)}
          submitLabel="Verify code"
          editAction={{ label: 'Change', onClick: () => setStep('find') }}
          onVerified={() => setStep('reset')}
        />
      )}
      {step === 'reset' && user && (
        <ResetStep
          user={user}
          onSaved={(u, wasLocked) => {
            setUser(u)
            setUnlocked(wasLocked)
            setStep('done')
            toast.success('Password changed')
          }}
        />
      )}
    </AuthCard>
  )
}

function FindStep({ identifier, setIdentifier, onFound }: { identifier: string; setIdentifier: (v: string) => void; onFound: (u: DBUser) => void }) {
  const [error, setError] = useState<ReactNode>()
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  const submit = async () => {
    const v = identifier.trim()
    let e: ReactNode
    if (!v) e = 'Enter your email or mobile number.'
    else if (v.includes('@') ? !isEmail(v) : digits(v).length !== 10) e = v.includes('@') ? 'Enter an email address like name@example.com.' : 'Enter a 10-digit mobile number, or your email.'
    setError(e)
    if (e) return ref.current?.focus()
    setLoading(true)
    await sleep(800)
    const u = findUser(db.get(), v)
    setLoading(false)
    if (!u) {
      setError('We could not find an account with this email or mobile number. Check it, or create a new account.')
      return ref.current?.focus()
    }
    if (u.role === 'parent' || !u.password) {
      setError(
        <>
          Parent accounts do not use a password.{' '}
          <Link to="/login?tab=parent" state={{ mobile: u.mobile }} className="font-semibold underline">
            Log in with a code
          </Link>{' '}
          instead.
        </>,
      )
      return
    }
    if (u.status === 'inactive') {
      setError('This account is turned off. Ask your institute or our help team to turn it back on.')
      return
    }
    onFound(u)
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Field label="Email or mobile number" error={error} hint="We send the code to the email or mobile you enter.">
        {(id, describedBy, invalid) => (
          <Input
            ref={ref}
            id={id}
            name="username"
            aria-describedby={describedBy}
            invalid={invalid}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            placeholder="you@example.com or 98765 43210"
            leading={<UserRound />}
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value)
              if (error) setError(undefined)
            }}
            autoFocus
          />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={loading}>
        {loading ? 'Sending code…' : 'Send OTP'}
      </Button>
    </form>
  )
}

function ResetStep({ user, onSaved }: { user: DBUser; onSaved: (u: DBUser, wasLocked: boolean) => void }) {
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ pw?: string; confirm?: string }>({})
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const pwRef = useRef<HTMLInputElement>(null)
  const cRef = useRef<HTMLInputElement>(null)

  const save = async () => {
    const e: typeof errors = {}
    e.pw = passwordError(pw)
    if (!e.pw && pw === user.password) e.pw = 'This is your current password. Choose a new one.'
    if (!confirm) e.confirm = 'Type the new password again.'
    else if (confirm !== pw) e.confirm = 'The two passwords do not match.'
    if (!e.pw) delete e.pw
    if (!e.confirm) delete e.confirm
    setErrors(e)
    setFormError(null)
    if (e.pw) return pwRef.current?.focus()
    if (e.confirm) return cRef.current?.focus()
    setLoading(true)
    await sleep(800)
    let wasLocked = false
    const saved = db.update((d) => {
      const u = d.users.find((x) => x.id === user.id)
      if (!u) return null
      u.password = pw
      if (u.status === 'locked') {
        u.status = 'active'
        wasLocked = true
      }
      return { ...u }
    })
    setLoading(false)
    if (!saved) {
      setFormError('We could not save your password. Please try again.')
      return
    }
    clearFailures(user.id)
    onSaved(saved, wasLocked)
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      {formError && <Banner tone="danger" title={formError} />}
      {/* Lets password managers save the new password against the right account. */}
      <input type="text" name="username" autoComplete="username" value={user.email ?? user.mobile ?? ''} readOnly hidden />
      <Field label="New password" error={errors.pw}>
        {(id, describedBy, invalid) => (
          <div className="space-y-2.5">
            <PasswordInput
              ref={pwRef}
              id={id}
              name="new-password"
              aria-describedby={[describedBy, 'reset-rules'].filter(Boolean).join(' ')}
              invalid={invalid}
              autoComplete="new-password"
              placeholder="Create a new password"
              value={pw}
              onChange={(e) => {
                setPw(e.target.value)
                if (errors.pw) setErrors({ ...errors, pw: undefined })
              }}
              autoFocus
            />
            <PasswordRules id="reset-rules" value={pw} />
          </div>
        )}
      </Field>
      <Field label="Confirm new password" error={errors.confirm}>
        {(id, describedBy, invalid) => (
          <PasswordInput
            ref={cRef}
            id={id}
            name="confirm-password"
            aria-describedby={describedBy}
            invalid={invalid}
            autoComplete="new-password"
            placeholder="Type it again"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value)
              if (errors.confirm) setErrors({ ...errors, confirm: undefined })
            }}
          />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={loading}>
        {loading ? 'Saving…' : 'Save new password'}
      </Button>
    </form>
  )
}
