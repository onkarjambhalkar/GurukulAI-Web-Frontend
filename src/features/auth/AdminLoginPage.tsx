import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { db } from '@/data/db'
import type { DBUser } from '@/data/seed/core'
import { Button } from '@/components/ui/button'
import { Field, Input, PasswordInput } from '@/components/ui/field'
import { Banner } from '@/components/ui/feedback'
import { maskMobile } from '@/lib/format'
import { sleep } from '@/lib/utils'
import { AuthCard, AuthHeading, OtpPanel, StepProgress } from './parts'
import { clearFailures, destinationFor, emailError, recordFailure, sendOtp, useFinishLogin } from './lib'

/** SH-08 Admin login: email + password (admin accounts only), then an OTP as the second step. */
export default function AdminLoginPage() {
  usePageMeta({ title: 'Admin login' })
  const location = useLocation()
  const navigate = useNavigate()
  const finish = useFinishLogin()
  const state = location.state as { from?: string; identifier?: string } | null
  const [email, setEmail] = useState(state?.identifier?.includes('@') ? state.identifier : '')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<{ title: string; body?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [admin, setAdmin] = useState<DBUser | null>(null)
  const [locked, setLocked] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const pwRef = useRef<HTMLInputElement>(null)

  if (locked) {
    return (
      <AuthCard>
        <div role="alert" className="text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-navy-950 text-gold-500 ring-8 ring-gold-50" aria-hidden>
            <Lock className="size-7" />
          </span>
          <h1 className="t-h2 mt-6 text-ink">This admin account is locked</h1>
          <p className="mx-auto mt-2 max-w-sm text-ink-2">We locked it after 5 wrong passwords. Reset your password with a code sent to your mobile, and the account unlocks.</p>
        </div>
        <div className="mt-8 space-y-3">
          <Button size="lg" block leftIcon={<KeyRound />} onClick={() => navigate('/forgot-password', { state: { identifier: email } })}>
            Reset password
          </Button>
          <Button variant="ghost" size="lg" block onClick={() => (setLocked(false), setPassword(''))}>
            Back to admin login
          </Button>
        </div>
      </AuthCard>
    )
  }

  if (admin) {
    return (
      <AuthCard>
        <AuthHeading icon={<ShieldCheck />} title="Confirm it is you" subtitle="Admin accounts need a one-time code as a second step." />
        <StepProgress steps={['Password', 'One-time code']} current={1} />
        <OtpPanel
          otpKey={`admin:${admin.id}`}
          purpose="admin"
          sentTo={maskMobile(admin.mobile ?? '')}
          submitLabel="Verify and open console"
          editAction={{ label: 'Back', onClick: () => (setAdmin(null), setPassword('')) }}
          onVerified={() => finish(admin.id, destinationFor('admin', state?.from, admin.adminRole))}
        />
      </AuthCard>
    )
  }

  const submit = async () => {
    const e: typeof errors = { email: emailError(email, 'work email'), password: password ? undefined : 'Enter your password.' }
    setErrors(e)
    setFormError(null)
    if (e.email) return emailRef.current?.focus()
    if (e.password) return pwRef.current?.focus()
    setLoading(true)
    await sleep(800)
    const u = db.get().users.find((x) => x.email?.toLowerCase() === email.trim().toLowerCase())
    setLoading(false)
    const wrong = (left?: number) => {
      setFormError({
        title: 'The email or password is not right.',
        body: left != null && left <= 3 ? `${left} ${left === 1 ? 'try' : 'tries'} left before this account is locked.` : 'Check them and try again.',
      })
      setPassword('')
      pwRef.current?.focus()
    }
    if (!u || u.role !== 'admin') return wrong()
    if (u.status === 'locked') return setLocked(true)
    if (u.status === 'inactive') {
      setFormError({ title: 'This admin account is turned off.', body: 'Ask a super admin to turn it back on.' })
      return
    }
    if (u.password !== password) {
      const left = recordFailure(u.id)
      if (left === 0) return setLocked(true)
      return wrong(left)
    }
    clearFailures(u.id)
    sendOtp(`admin:${u.id}`, 'admin')
    setAdmin(u)
  }

  return (
    <AuthCard>
      <AuthHeading icon={<ShieldCheck />} title="Admin login" subtitle="For the GurukulAI team: admins, mentors and content managers." />
      <StepProgress steps={['Password', 'One-time code']} current={0} />
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {formError && <Banner tone="danger" title={formError.title}>{formError.body}</Banner>}
        <Field label="Work email" error={errors.email}>
          {(id, describedBy, invalid) => (
            <Input
              ref={emailRef}
              id={id}
              type="email"
              name="username"
              aria-describedby={describedBy}
              invalid={invalid}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              leading={<Mail />}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (errors.email) setErrors({ ...errors, email: undefined })
              }}
              autoFocus={!email}
            />
          )}
        </Field>
        <Field
          label="Password"
          error={errors.password}
          labelAside={
            <Link to="/forgot-password" state={{ identifier: email }} className="text-sm font-semibold text-primary-700 hover:underline">
              Forgot password?
            </Link>
          }
        >
          {(id, describedBy, invalid) => (
            <PasswordInput
              ref={pwRef}
              id={id}
              name="password"
              aria-describedby={describedBy}
              invalid={invalid}
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (errors.password) setErrors({ ...errors, password: undefined })
              }}
              autoFocus={!!email}
            />
          )}
        </Field>
        <Button type="submit" size="lg" block loading={loading} rightIcon={<ArrowRight />}>
          {loading ? 'Checking…' : 'Continue'}
        </Button>
      </form>
      <p className="mt-8 border-t border-line pt-6 text-center text-sm text-ink-3">
        Every admin action is recorded in the audit log.
      </p>
      <p className="mt-3 text-center text-sm text-ink-3">
        Student or parent?{' '}
        <Link to="/login" className="font-semibold text-primary-700 hover:underline">
          Log in here
        </Link>
      </p>
    </AuthCard>
  )
}
