import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarClock, ChartNoAxesColumnIncreasing, CheckCircle2, Clock3, Eye, HeartHandshake, Link2Off, ListChecks, ShieldCheck, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import { EXAM_META } from '@/data/types'
import { notify } from '@/data/services/loop'
import { PARENT_INVITE_DAYS, acceptParentInvite, parentInviteState } from '@/data/services/parents'
import { Button, buttonClasses } from '@/components/ui/button'
import { Banner } from '@/components/ui/feedback'
import { Avatar } from '@/components/ui/misc'
import { Modal } from '@/components/ui/overlay'
import { formatDate, maskMobile } from '@/lib/format'
import { initialsOf, sleep } from '@/lib/utils'
import { AuthCard, AuthHeading, OtpPanel } from './parts'
import { mobile10, sendOtp, useFinishLogin } from './lib'

const INVITE_DAYS = PARENT_INVITE_DAYS

/** SH-07 Parent invite: the parent sees the child, gives consent and verifies their mobile with an OTP. */
export default function InvitePage() {
  usePageMeta({ title: 'Parent invite' })
  const { token = '' } = useParams()
  const finish = useFinishLogin()
  const info = useDb(
    (d) => {
      const s = d.students.find((x) => x.parentInvite?.token === token)
      if (!s || !s.parentInvite) return null
      const child = d.users.find((u) => u.id === s.userId)
      if (!child) return null
      const inv = s.parentInvite
      const status = parentInviteState(inv)
      const parentName = s.parentId ? d.users.find((u) => u.id === s.parentId)?.name : undefined
      return { s, child, inv, status, parentName }
    },
    [token],
  )
  const [step, setStep] = useState<'review' | 'otp' | 'declined'>('review')
  const [confirmDecline, setConfirmDecline] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (step === 'declined') {
    return (
      <Outcome icon={<HeartHandshake />} tone="neutral" title="Thank you for telling us" body="We have cancelled this invite. No account was created, and we will not send you more messages about it.">
        <Link to="/" className={buttonClasses('secondary', 'lg', 'w-full')}>
          Go to GurukulAI
        </Link>
      </Outcome>
    )
  }

  if (!info) {
    return (
      <Outcome icon={<Link2Off />} tone="danger" title="This invite link does not work" body="Check that you opened the full link from the SMS. If it still does not work, ask your child to send a new invite from their profile.">
        <Link to="/login?tab=parent" className={buttonClasses('primary', 'lg', 'w-full')}>
          Go to parent log in
        </Link>
      </Outcome>
    )
  }

  const { child, inv, s } = info
  const first = child.name.split(' ')[0]

  if (info.status === 'accepted') {
    return (
      <Outcome icon={<CheckCircle2 />} tone="success" title="This invite is already accepted" body={`${info.parentName ?? inv.name} already follows ${first}'s progress. Log in with your mobile number to see it.`}>
        <Link to="/login?tab=parent" state={{ mobile: inv.mobile }} className={buttonClasses('primary', 'lg', 'w-full')}>
          Log in as parent
        </Link>
      </Outcome>
    )
  }

  if (info.status === 'expired') {
    return (
      <Outcome icon={<Clock3 />} tone="warning" title="This invite has expired" body={`Invites work for ${INVITE_DAYS} days. Ask ${first} to send a new one from their profile in GurukulAI. It only takes a minute.`}>
        <Link to="/login?tab=parent" className={buttonClasses('secondary', 'lg', 'w-full')}>
          I already have a parent account
        </Link>
      </Outcome>
    )
  }

  const accept = async () => {
    setError(null)
    const other = db.get().users.find((u) => u.mobile && mobile10(u.mobile) === mobile10(inv.mobile) && u.role !== 'parent')
    if (other) {
      setError('This mobile number is already used by a student or staff account, so it cannot be a parent login. Ask your child to send the invite to another number.')
      return
    }
    setLoading(true)
    await sleep(700)
    sendOtp(`invite:${token}`, 'invite')
    setLoading(false)
    setStep('otp')
  }

  const onVerified = () => {
    const parentId = db.update((d) => acceptParentInvite(d, s.userId))
    if (!parentId) {
      setError('Something went wrong while saving. Please try again.')
      setStep('review')
      return
    }
    toast.success(`Welcome, ${inv.name.split(' ')[0]}. You now follow ${first}'s progress.`)
    finish(parentId, '/parent')
  }

  const decline = () => {
    db.update((d) => {
      const st = d.students.find((x) => x.userId === s.userId)
      if (!st?.parentInvite) return
      st.parentInvite.status = 'expired'
      notify(d, st.userId, { type: 'parent_alert', title: 'Your parent invite was declined', body: `The person at ${maskMobile(st.parentInvite.mobile)} said they are not your parent. Check the number in your profile and send a new invite.`, to: '/settings' })
    })
    setConfirmDecline(false)
    setStep('declined')
  }

  const exam = `${EXAM_META[s.exam].name}${s.exam === 'CET' ? ` (${s.group})` : ''}`

  if (step === 'otp') {
    return (
      <AuthCard>
        <AuthHeading icon={<ShieldCheck />} title="Verify your mobile number" subtitle={`This confirms your consent and sets up your parent login for ${first}.`} />
        {error && <Banner tone="danger" title={error} className="mb-5" />}
        <OtpPanel
          otpKey={`invite:${token}`}
          purpose="invite"
          sentTo={maskMobile(inv.mobile)}
          submitLabel="Verify and accept"
          editAction={{ label: 'Back', onClick: () => setStep('review') }}
          onVerified={onVerified}
          footer={<p className="mt-6 text-center text-caption text-ink-3">You will log in with this number and a code each time. No password needed.</p>}
        />
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <AuthHeading eyebrow={`Invite for ${inv.name}`} title={`${first} invited you to GurukulAI`} subtitle={`Follow ${first}'s weekly progress as their parent or guardian.`} />

      <section aria-label="Student" className="rounded-2xl bg-brand-soft p-4 ring-1 ring-primary-100">
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(child.name)} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold text-ink">{child.name}</p>
            <p className="truncate text-sm text-ink-2">
              Class {s.classLevel} · {exam}
              {s.city ? ` · ${s.city}` : ''}
            </p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-primary-100 pt-3 text-sm">
          <div>
            <dt className="text-caption text-ink-3">Invite sent</dt>
            <dd className="font-semibold text-ink">{formatDate(inv.sentAt)}</dd>
          </div>
          <div>
            <dt className="text-caption text-ink-3">Your mobile</dt>
            <dd className="tabular font-semibold text-ink">{maskMobile(inv.mobile)}</dd>
          </div>
        </dl>
      </section>

      <h2 className="mt-6 text-sm font-semibold text-ink">What you will see</h2>
      <ul className="mt-3 space-y-2.5">
        <Point icon={<ChartNoAxesColumnIncreasing />}>Weekly test scores and how they change</Point>
        <Point icon={<CalendarClock />}>Study time each day and any missed tests</Point>
        <Point icon={<ListChecks />}>The study plan a mentor approves each week</Point>
        <Point icon={<Eye />}>View only: you cannot change {first}'s work or plan</Point>
      </ul>

      <div className="mt-6 rounded-2xl border border-line bg-gray-50 p-4 text-sm text-ink-2">
        <p className="font-semibold text-ink">Your consent</p>
        <p className="mt-1">
          By accepting, you confirm that you are {child.name}'s parent or guardian, that you agree to {first} using GurukulAI, and that GurukulAI may keep {first}'s study records and share their progress with you. You
          can withdraw consent at any time from your profile.
        </p>
      </div>

      {error && <Banner tone="danger" title={error} className="mt-5" />}

      <div className="mt-6 space-y-3">
        <Button size="lg" block loading={loading} onClick={accept} leftIcon={<ShieldCheck />}>
          {loading ? 'Sending code…' : 'Accept and verify my number'}
        </Button>
        <Button variant="ghost" size="lg" block onClick={() => setConfirmDecline(true)} leftIcon={<UserX />} className="text-ink-2 hover:bg-gray-100 hover:text-ink">
          Not my child
        </Button>
      </div>

      <Modal
        open={confirmDecline}
        onOpenChange={setConfirmDecline}
        size="sm"
        title={`Is ${child.name} not your child?`}
        description="We will cancel this invite and let them know the number may be wrong. You can still be invited again later."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDecline(false)}>
              Go back
            </Button>
            <Button variant="danger" onClick={decline}>
              Yes, cancel the invite
            </Button>
          </>
        }
      />
    </AuthCard>
  )
}

function Point({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-sm text-ink-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <span className="pt-1.5">{children}</span>
    </li>
  )
}

function Outcome({ icon, tone, title, body, children }: { icon: ReactNode; tone: 'success' | 'warning' | 'danger' | 'neutral'; title: string; body: string; children?: ReactNode }) {
  const t = {
    success: 'bg-success-subtle text-success-text ring-success-subtle/40',
    warning: 'bg-warning-subtle text-warning-text ring-warning-subtle/40',
    danger: 'bg-danger-subtle text-danger-text ring-danger-subtle/40',
    neutral: 'bg-primary-50 text-primary-700 ring-primary-50/50',
  }[tone]
  return (
    <AuthCard>
      <div className="text-center" role={tone === 'danger' ? 'alert' : 'status'}>
        <span className={`mx-auto flex size-16 items-center justify-center rounded-full ring-8 [&_svg]:size-8 ${t}`} aria-hidden>
          {icon}
        </span>
        <h1 className="t-h2 mt-6 text-ink">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-2">{body}</p>
      </div>
      {children && <div className="mt-8">{children}</div>}
    </AuthCard>
  )
}
