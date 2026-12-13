import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, Circle, MessageSquareText, Mail, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OtpInput } from '@/components/ui/misc'
import { cn, sleep } from '@/lib/utils'
import type { OtpRow } from '@/data/seed/core'
import { PASSWORD_RULES, RESEND_SEC, checkOtp, otpMessage, passwordStrength, sendOtp, useCountdown, type OtpCheck } from './lib'

/* ------------------------------------------------------------------ layout pieces */

/** White card on tablet and desktop; plain on phones so the form gets the full width. */
export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('animate-fade-in sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-raised', className)}>{children}</div>
}

export function AuthHeading({ title, subtitle, icon, eyebrow, className }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; eyebrow?: ReactNode; className?: string }) {
  return (
    <header className={cn('mb-6', className)}>
      {icon && (
        <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 ring-8 ring-primary-50/50 [&_svg]:size-6" aria-hidden>
          {icon}
        </span>
      )}
      {eyebrow && <p className="mb-1 text-sm font-semibold text-primary-700">{eyebrow}</p>}
      <h1 className="t-h2 text-ink sm:text-[28px] sm:leading-9">{title}</h1>
      {subtitle && <p className="mt-1.5 text-ink-2">{subtitle}</p>}
    </header>
  )
}

/** "or" divider line. */
export function Divider({ children }: { children?: ReactNode }) {
  return (
    <div className="my-6 flex items-center gap-3 text-caption font-semibold uppercase tracking-wider text-ink-3">
      <span className="h-px flex-1 bg-line" aria-hidden />
      {children}
      <span className="h-px flex-1 bg-line" aria-hidden />
    </div>
  )
}

/* ------------------------------------------------------------------ password rules */

const STRENGTH = [
  { label: '', tone: 'bg-gray-200', text: 'text-ink-3' },
  { label: 'Weak', tone: 'bg-danger', text: 'text-danger-text' },
  { label: 'Fair', tone: 'bg-warning', text: 'text-warning-text' },
  { label: 'Good', tone: 'bg-success', text: 'text-success-text' },
  { label: 'Strong', tone: 'bg-success', text: 'text-success-text' },
]

/** Live password checklist with a strength meter (SH-04, SH-06). */
export function PasswordRules({ value, id, className }: { value: string; id?: string; className?: string }) {
  const s = passwordStrength(value)
  const meta = STRENGTH[s]
  return (
    <div id={id} className={cn('rounded-2xl bg-gray-50 px-4 py-3', className)}>
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn('h-1.5 rounded-full transition-colors', i <= s ? meta.tone : 'bg-gray-200')} />
          ))}
        </div>
        <span className={cn('w-14 text-right text-caption font-semibold', meta.text)} aria-live="polite">
          {meta.label ? meta.label : <span className="text-ink-3">Strength</span>}
        </span>
      </div>
      <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value)
          return (
            <li key={r.id} className={cn('flex items-center gap-2 text-sm', ok ? 'text-success-text' : 'text-ink-3')}>
              {ok ? <Check className="size-4 shrink-0" aria-hidden /> : <Circle className="size-3.5 shrink-0 opacity-60" aria-hidden />}
              <span>
                {r.label}
                <span className="sr-only">{ok ? ' (done)' : ' (not yet)'}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ step progress */

export function StepProgress({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="mb-6">
      <p className="text-sm font-semibold text-ink-3">
        Step <span className="tabular">{current + 1}</span> of {steps.length} · <span className="text-ink">{steps[current]}</span>
      </p>
      <ol className="mt-2.5 grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Sign-up steps">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === current ? 'step' : undefined}>
            <span className={cn('block h-1.5 rounded-full transition-colors duration-300', i < current ? 'bg-success' : i === current ? 'bg-primary-600' : 'bg-gray-200')} aria-hidden />
            <span className={cn('mt-1.5 hidden text-caption font-semibold sm:block', i === current ? 'text-primary-700' : i < current ? 'text-ink-2' : 'text-ink-3')}>
              {i < current && <Check className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />}
              {s}
              <span className="sr-only">{i < current ? ' (done)' : i === current ? ' (current step)' : ''}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ------------------------------------------------------------------ OTP panel */

export interface OtpPanelProps {
  /** Key of the OTP row in the store; the caller sends the first code before showing the panel. */
  otpKey: string
  purpose: OtpRow['purpose']
  /** Masked destination, e.g. "+91 90••• ••001". */
  sentTo: string
  channel?: 'sms' | 'email'
  submitLabel?: string
  onVerified: () => void | Promise<void>
  /** "Edit number" or "Use another number". */
  editAction?: { label: string; onClick: () => void }
  /** Extra content under the boxes (e.g. a consent line). */
  footer?: ReactNode
  autoFocus?: boolean
}

/** Six boxes, Verify, resend after 30 s; wrong, expired and too-many-tries states (SH-03 parent, SH-05, SH-06, SH-07, SH-08). */
export function OtpPanel({ otpKey, purpose, sentTo, channel = 'sms', submitLabel = 'Verify', onVerified, editAction, footer, autoFocus = true }: OtpPanelProps) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<Exclude<OtpCheck, { ok: true }> | null>(null)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [round, setRound] = useState(0)
  const left = useCountdown(RESEND_SEC, round)
  const wrap = useRef<HTMLDivElement>(null)
  const errId = useId()
  const hintId = useId()
  const blocked = error?.reason === 'too_many' || error?.reason === 'expired' || error?.reason === 'missing'

  // Link every box to the error (or the hint) for screen readers.
  useEffect(() => {
    wrap.current?.querySelectorAll('input').forEach((i) => i.setAttribute('aria-describedby', error ? errId : hintId))
  }, [error, errId, hintId])

  const focusFirst = () => window.setTimeout(() => wrap.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus(), 0)

  const verify = async (value = code) => {
    if (loading || blocked) return
    if (value.length < 6) {
      setError({ ok: false, reason: 'wrong' })
      focusFirst()
      return
    }
    setLoading(true)
    await sleep(700)
    const r = checkOtp(otpKey, value)
    if (r.ok) {
      await onVerified()
      return
    }
    setLoading(false)
    setError(r)
    setCode('')
    focusFirst()
  }

  const resend = async () => {
    setResending(true)
    await sleep(600)
    sendOtp(otpKey, purpose)
    setResending(false)
    setError(null)
    setCode('')
    setRound((n) => n + 1)
    toast.success(channel === 'email' ? 'New code sent to your email' : 'New code sent by SMS')
    focusFirst()
  }

  const shortCode = code.length < 6 && error?.reason === 'wrong' && !error.triesLeft
  const message = error ? (shortCode ? 'Enter all 6 digits of the code.' : otpMessage(error)) : null
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        verify()
      }}
    >
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-gray-50 px-4 py-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-card text-primary-700 shadow-card" aria-hidden>
          {channel === 'email' ? <Mail className="size-[18px]" /> : <MessageSquareText className="size-[18px]" />}
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-ink-3">{channel === 'email' ? 'We emailed a 6-digit code to' : 'We sent a 6-digit code by SMS to'}</p>
          <p className="tabular truncate font-semibold text-ink">{sentTo}</p>
        </div>
        {editAction && (
          <button type="button" onClick={editAction.onClick} className="shrink-0 self-center rounded-lg px-2 py-1 text-sm font-semibold text-primary-700 hover:bg-primary-50 hover:underline">
            {editAction.label}
          </button>
        )}
      </div>

      <fieldset className="mt-6" disabled={loading}>
        <legend className="mb-2.5 text-sm font-semibold text-ink">Enter the code</legend>
        <div ref={wrap} className="[&>div]:justify-between [&>div]:gap-1.5 sm:[&>div]:gap-2.5 [&_input]:min-w-0 max-[380px]:[&_input]:size-11 max-[380px]:[&_input]:text-xl">
          <OtpInput
            value={code}
            autoFocus={autoFocus}
            invalid={!!error}
            disabled={blocked || loading}
            onChange={(v) => {
              setCode(v)
              if (error && !blocked) setError(null)
              if (v.length === 6 && /^\d{6}$/.test(v)) verify(v)
            }}
          />
        </div>
        {message ? (
          <p id={errId} role="alert" className="mt-2.5 text-sm text-danger-text">
            {message}
          </p>
        ) : (
          <p id={hintId} className="mt-2.5 text-sm text-ink-3">
            The code works for 10 minutes.
          </p>
        )}
      </fieldset>

      <div className="mt-6 space-y-3">
        {blocked ? (
          <Button type="button" size="lg" block loading={resending} disabled={left > 0} leftIcon={<RotateCcw />} onClick={resend}>
            {left > 0 ? `Send a new code in ${mm}:${ss}` : 'Send a new code'}
          </Button>
        ) : (
          <Button type="submit" size="lg" block loading={loading}>
            {loading ? 'Checking…' : submitLabel}
          </Button>
        )}
        {!blocked && (
          <p className="text-center text-sm text-ink-3">
            Did not get it?{' '}
            {left > 0 ? (
              <span className="tabular">
                Resend in {mm}:{ss}
              </span>
            ) : (
              <button type="button" onClick={resend} disabled={resending} className="font-semibold text-primary-700 hover:underline disabled:opacity-60">
                {resending ? 'Sending…' : 'Resend code'}
              </button>
            )}
          </p>
        )}
      </div>
      {footer}
    </form>
  )
}
