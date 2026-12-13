import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, GraduationCap, HeartHandshake, KeyRound, Lock, ShieldCheck, UserRound, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db } from '@/data/db'
import { PARENT_INVITE_DAYS, acceptParentInvite, invitesForMobile } from '@/data/services/parents'
import { Button } from '@/components/ui/button'
import { Field, Input, PasswordInput, PhoneInput } from '@/components/ui/field'
import { Banner } from '@/components/ui/feedback'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { maskMobile } from '@/lib/format'
import { sleep } from '@/lib/utils'
import { AuthCard, AuthHeading, OtpPanel } from './parts'
import { clearFailures, destinationFor, findUser, mobile10, mobileError, recordFailure, sendOtp, useFinishLogin } from './lib'

type LoginState = { from?: string; identifier?: string; mobile?: string; tab?: 'student' | 'parent' } | null
type Joining = ReturnType<typeof invitesForMobile>[number]

const listNames = (names: string[]) => (names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** SH-03 Login: Student (email or mobile + password) and Parent (mobile + OTP). */
export default function LoginPage() {
  usePageMeta({ title: 'Log in' })
  const location = useLocation()
  const state = (location.state as LoginState) ?? null
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') ?? state?.tab) === 'parent' ? 'parent' : 'student'
  const [locked, setLocked] = useState<{ identifier: string; role: 'student' | 'parent' } | null>(null)

  if (locked) return <LockedState identifier={locked.identifier} role={locked.role} onBack={() => setLocked(null)} />

  return (
    <AuthCard>
      <AuthHeading title="Welcome back" subtitle={tab === 'student' ? 'Log in to pick up your plan where you left it.' : "Log in with your mobile number to see your child's progress."} />

      <Tabs
        value={tab}
        onValueChange={(v) => {
          const next = new URLSearchParams(params)
          if (v === 'parent') next.set('tab', 'parent')
          else next.delete('tab')
          setParams(next, { replace: true, state: location.state })
        }}
      >
        <TabsList variant="pill" className="grid w-full grid-cols-2">
          <TabsTrigger value="student" variant="pill">
            <GraduationCap className="size-4" aria-hidden /> Student
          </TabsTrigger>
          <TabsTrigger value="parent" variant="pill">
            <UsersRound className="size-4" aria-hidden /> Parent
          </TabsTrigger>
        </TabsList>
        <TabsContent value="student" className="pt-6">
          <StudentForm from={state?.from} initial={state?.identifier} onLocked={(identifier) => setLocked({ identifier, role: 'student' })} />
        </TabsContent>
        <TabsContent value="parent" className="pt-6">
          <ParentForm from={state?.from} initial={state?.mobile} onLocked={(identifier) => setLocked({ identifier, role: 'parent' })} />
        </TabsContent>
      </Tabs>

      <p className="mt-8 border-t border-line pt-6 text-center text-ink-2">
        {tab === 'student' ? (
          <>
            New to GurukulAI?{' '}
            <Link to="/register" className="font-semibold text-primary-700 hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <span className="text-sm">First time here? Enter the mobile number your child added in GurukulAI. Your account is set up as soon as you verify it.</span>
        )}
      </p>
      <p className="mt-4 text-center text-sm text-ink-3">
        <Link to="/admin/login" className="inline-flex items-center gap-1.5 font-semibold text-ink-2 hover:text-primary-700 hover:underline">
          <ShieldCheck className="size-4" aria-hidden />
          GurukulAI team? Admin log in
        </Link>
      </p>
    </AuthCard>
  )
}

/* ------------------------------------------------------------------ student */

function StudentForm({ from, initial, onLocked }: { from?: string; initial?: string; onLocked: (identifier: string) => void }) {
  const finish = useFinishLogin()
  const [identifier, setIdentifier] = useState(initial ?? '')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({})
  const [formError, setFormError] = useState<{ title: string; body?: string; parent?: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const idRef = useRef<HTMLInputElement>(null)
  const pwRef = useRef<HTMLInputElement>(null)

  const submit = async () => {
    const e: typeof errors = {}
    if (!identifier.trim()) e.identifier = 'Enter your email or mobile number.'
    if (!password) e.password = 'Enter your password.'
    setErrors(e)
    setFormError(null)
    if (e.identifier) return idRef.current?.focus()
    if (e.password) return pwRef.current?.focus()

    setLoading(true)
    await sleep(800)
    const d = db.get()
    const user = findUser(d, identifier)
    setLoading(false)

    const wrong = (triesLeft?: number) => {
      setFormError({
        title: 'Your email, mobile number or password is not right.',
        body: triesLeft != null && triesLeft <= 3 ? `${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left before we lock your account. If you are not sure, reset your password.` : 'Check them and try again.',
      })
      setPassword('')
      pwRef.current?.focus()
    }

    if (!user || user.role === 'admin') return wrong()
    if (user.role === 'parent') {
      setFormError({ title: 'This is a parent account.', body: 'Parents log in with their mobile number and a one-time code.', parent: true })
      return
    }
    if (user.status === 'locked') return onLocked(identifier)
    if (user.status === 'inactive') {
      setFormError({ title: 'This account is turned off.', body: 'Ask your institute or our help team to turn it back on.' })
      return
    }
    if (user.password !== password) {
      const left = recordFailure(user.id)
      if (left === 0) return onLocked(identifier)
      return wrong(left)
    }
    clearFailures(user.id)
    finish(user.id, destinationFor('student', from))
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-5"
    >
      {formError && (
        <Banner tone="danger" title={formError.title}>
          {formError.body}
          {formError.parent && (
            <>
              {' '}
              <Link to="/login?tab=parent" replace className="font-semibold underline">
                Use the Parent tab
              </Link>
            </>
          )}
        </Banner>
      )}
      <Field label="Email or mobile number" error={errors.identifier}>
        {(id, describedBy, invalid) => (
          <Input
            ref={idRef}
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
              if (errors.identifier) setErrors({ ...errors, identifier: undefined })
            }}
            autoFocus={!initial}
          />
        )}
      </Field>
      <Field
        label="Password"
        error={errors.password}
        labelAside={
          <Link to="/forgot-password" state={{ identifier }} className="text-sm font-semibold text-primary-700 hover:underline">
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
            autoFocus={!!initial}
          />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={loading} rightIcon={<ArrowRight />}>
        {loading ? 'Logging in…' : 'Log in'}
      </Button>
    </form>
  )
}

/* ------------------------------------------------------------------ parent */

function ParentForm({ from, initial, onLocked }: { from?: string; initial?: string; onLocked: (identifier: string) => void }) {
  const finish = useFinishLogin()
  const [mobile, setMobile] = useState(initial ? mobile10(initial) : '')
  const [error, setError] = useState<string>()
  const [formError, setFormError] = useState<{ title: string; body?: string; student?: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState<{ userId: string | null; mobile: string; joining: Joining[] } | null>(null)
  const ref = useRef<HTMLInputElement>(null)

  const send = async () => {
    const e = mobileError(mobile)
    setError(e)
    setFormError(null)
    if (e) return ref.current?.focus()
    setLoading(true)
    await sleep(800)
    const d = db.get()
    const user = findUser(d, mobile)
    const invites = invitesForMobile(d, mobile)
    const open = invites.filter((i) => i.state === 'pending')
    setLoading(false)
    if (user?.role === 'student') {
      setFormError({ title: 'This number belongs to a student account.', body: 'Students log in with their email or mobile and a password.', student: true })
      return
    }
    if (!user || user.role === 'admin') {
      // A parent's first visit: the child added this number, so verifying it sets up the account.
      if (!user && open.length) {
        sendOtp(`login:${mobile10(mobile)}`, 'login')
        setSent({ userId: null, mobile: mobile10(mobile), joining: open })
        return
      }
      if (!user && invites.length) {
        const child = invites[0].childName.split(' ')[0]
        setFormError({ title: `The invite from ${child} has expired.`, body: `Invites work for ${PARENT_INVITE_DAYS} days. Ask ${child} to send a new one from Settings in their GurukulAI app, then log in here again.` })
        return
      }
      setFormError({ title: 'We could not find a parent account with this number.', body: 'Use the mobile number your child added when they signed up or in their Settings. If they have not added you yet, ask them to invite you.' })
      return ref.current?.focus()
    }
    if (user.status === 'locked') return onLocked(mobile)
    if (user.status === 'inactive') {
      setFormError({ title: 'This account is turned off.', body: 'Contact our help team to turn it back on.' })
      return
    }
    sendOtp(`login:${mobile10(mobile)}`, 'login')
    setSent({ userId: user.id, mobile: mobile10(mobile), joining: open })
  }

  if (sent) {
    const names = sent.joining.map((j) => j.childName)
    const verified = () => {
      let id = sent.userId
      if (sent.joining.length) {
        db.update((d) => {
          for (const j of sent.joining) id = acceptParentInvite(d, j.studentId) ?? id
        })
        const who = sent.joining[0].parentName.split(' ')[0]
        toast.success(sent.userId ? `You now follow ${listNames(names.map((n) => n.split(' ')[0]))} too` : `Welcome, ${who}. Your parent account is ready.`, {
          description: `You can see ${names.length === 1 ? `${names[0].split(' ')[0]}'s` : 'their'} study time, test results and plan.`,
        })
      }
      if (id) finish(id, destinationFor('parent', from))
    }
    return (
      <div className="space-y-5">
        {sent.joining.length > 0 && (
          <Banner tone="info" icon={<HeartHandshake />} title={`${listNames(names)} added you as ${names.length === 1 ? 'their' : 'a'} parent`}>
            {sent.userId ? 'Verify your number to link them to your account.' : 'Verify your number to set up your parent account.'} You will see study time, weekly test results and the study plan. You cannot change anything.
          </Banner>
        )}
        <OtpPanel
          otpKey={`login:${sent.mobile}`}
          purpose="login"
          sentTo={maskMobile(sent.mobile)}
          submitLabel={sent.joining.length && !sent.userId ? 'Verify and set up account' : 'Verify and log in'}
          editAction={{ label: 'Change', onClick: () => setSent(null) }}
          onVerified={verified}
        />
      </div>
    )
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      className="space-y-5"
    >
      {formError && (
        <Banner tone="danger" title={formError.title}>
          {formError.body}
          {formError.student && (
            <>
              {' '}
              <Link to="/login" replace className="font-semibold underline">
                Use the Student tab
              </Link>
            </>
          )}
        </Banner>
      )}
      <Field label="Mobile number" error={error} hint="We will send a 6-digit code to this number.">
        {(id, describedBy, invalid) => (
          <PhoneInput
            ref={ref}
            id={id}
            name="tel"
            aria-describedby={describedBy}
            invalid={invalid}
            placeholder="98765 43210"
            value={mobile}
            onChange={(e) => {
              setMobile(e.target.value)
              if (error) setError(undefined)
            }}
          />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={loading} rightIcon={<ArrowRight />}>
        {loading ? 'Sending code…' : 'Send OTP'}
      </Button>
    </form>
  )
}

/* ------------------------------------------------------------------ locked */

function LockedState({ identifier, role, onBack }: { identifier: string; role: 'student' | 'parent'; onBack: () => void }) {
  const navigate = useNavigate()
  return (
    <AuthCard>
      <div role="alert" className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-navy-950 text-gold-500 ring-8 ring-gold-50" aria-hidden>
          <Lock className="size-7" />
        </span>
        <h1 className="t-h2 mt-6 text-ink">Your account is locked</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-2">
          {role === 'student'
            ? 'We locked it after 5 wrong passwords to keep your account safe. Reset your password to unlock it.'
            : 'This account has been locked to keep it safe. Ask your child to message their mentor from the Help page in GurukulAI, and we will unlock it.'}
        </p>
      </div>
      <div className="mt-8 space-y-3">
        {role === 'student' && (
          <Button size="lg" block leftIcon={<KeyRound />} onClick={() => navigate('/forgot-password', { state: { identifier } })}>
            Reset password
          </Button>
        )}
        <Button variant={role === 'student' ? 'ghost' : 'secondary'} size="lg" block onClick={onBack}>
          Back to log in
        </Button>
      </div>
    </AuthCard>
  )
}
