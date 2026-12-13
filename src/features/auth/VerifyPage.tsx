import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MessageSquareText, UserRoundPlus } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db } from '@/data/db'
import { U } from '@/data/seed/core'
import { EXAM_META } from '@/data/types'
import { notify } from '@/data/services/loop'
import { buttonClasses } from '@/components/ui/button'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Avatar } from '@/components/ui/misc'
import { maskMobile } from '@/lib/format'
import { initialsOf, uid } from '@/lib/utils'
import { AuthCard, AuthHeading, OtpPanel } from './parts'
import { clearDraft, mobile10, readDraft, registerOtpKey, useFinishLogin, type RegisterDraft } from './lib'

/** SH-05 Verify OTP: confirms the student's mobile, then creates the account and opens onboarding. */
export default function VerifyPage() {
  usePageMeta({ title: 'Verify your mobile number' })
  const navigate = useNavigate()
  const finish = useFinishLogin()
  const [draft] = useState(() => readDraft())
  const [error, setError] = useState<string | null>(null)

  if (!draft || !draft.sentAt || !draft.exam || !draft.classLevel) {
    return (
      <AuthCard>
        <EmptyState
          icon={<UserRoundPlus />}
          title="Nothing to verify yet"
          body="Fill in the sign-up form first. We send the code once your details are complete."
          action={
            <Link to="/register" className={buttonClasses('primary', 'md')}>
              Create an account
            </Link>
          }
        />
      </AuthCard>
    )
  }

  const onVerified = () => {
    const result = createAccount(draft)
    if (!result.ok) {
      setError(result.error)
      return
    }
    clearDraft()
    toast.success(`Mobile number verified. Welcome, ${draft.name.split(' ')[0]}!`)
    finish(result.id, '/onboarding/exam')
  }

  return (
    <AuthCard>
      <AuthHeading icon={<MessageSquareText />} title="Verify your mobile number" subtitle="Enter the code to finish creating your account." />

      <div className="mb-6 flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
        <Avatar initials={initialsOf(draft.name)} size="md" />
        <div className="min-w-0 text-sm">
          <p className="truncate font-semibold text-ink">{draft.name}</p>
          <p className="truncate text-ink-3">
            Class {draft.classLevel} · {EXAM_META[draft.exam].name}
            {draft.exam === 'CET' && draft.group ? ` (${draft.group})` : ''}
          </p>
        </div>
      </div>

      {error && (
        <Banner tone="danger" title="We could not create your account" className="mb-5">
          {error}{' '}
          <Link to="/login" className="font-semibold underline">
            Log in instead
          </Link>
        </Banner>
      )}

      <OtpPanel
        otpKey={registerOtpKey(draft.mobile)}
        purpose="register"
        sentTo={maskMobile(draft.mobile)}
        submitLabel="Verify and continue"
        editAction={{ label: 'Edit number', onClick: () => navigate('/register', { state: { step: 0, focus: 'mobile' } }) }}
        onVerified={onVerified}
      />

      <p className="mt-8 border-t border-line pt-6 text-center text-sm text-ink-3">
        Wrong details?{' '}
        <Link to="/register" state={{ step: 0 }} className="font-semibold text-primary-700 hover:underline">
          Go back to the form
        </Link>
      </p>
    </AuthCard>
  )
}

/** Create the student user, profile, parent invite and notifications. Nothing is created before the OTP. */
function createAccount(draft: RegisterDraft): { ok: true; id: string } | { ok: false; error: string } {
  return db.update((d) => {
    const email = draft.email.trim().toLowerCase()
    const mobile = mobile10(draft.mobile)
    if (d.users.some((u) => u.email?.toLowerCase() === email)) return { ok: false as const, error: 'An account with this email was created while you were signing up.' }
    if (d.users.some((u) => u.mobile && mobile10(u.mobile) === mobile)) return { ok: false as const, error: 'An account with this mobile number already exists.' }

    const now = new Date().toISOString()
    const id = uid('u')
    // Mentors take new students in turn: whoever has fewer students gets the next one.
    const load = (m: string) => d.students.filter((s) => s.mentorId === m).length
    const mentorId = load(U.kajal) <= load(U.rahul) ? U.kajal : U.rahul
    const exam = draft.exam!
    const group = exam === 'JEE' ? 'PCM' : exam === 'NEET' ? 'PCB' : (draft.group ?? 'PCM')

    d.users.push({ id, role: 'student', name: draft.name.trim(), email, mobile, status: 'active', createdAt: now, lastActiveAt: now, password: draft.password })
    d.students.push({
      userId: id,
      classLevel: draft.classLevel!,
      exam,
      group,
      testDay: 'Sun',
      onboarding: 'exam',
      mentorId,
      notify: { email: true, sms: true },
      parentInvite: {
        name: draft.parentName.trim(),
        mobile: mobile10(draft.parentMobile),
        email: draft.parentEmail.trim() || undefined,
        status: 'pending',
        token: `inv-${Math.random().toString(36).slice(2, 12)}`,
        sentAt: now,
      },
    })

    const first = draft.name.trim().split(' ')[0]
    notify(d, id, { type: 'system', title: `Welcome to GurukulAI, ${first}`, body: 'Choose your exam and plan, then start with your Chapter 1 starter plan.', to: '/onboarding/exam' })
    notify(d, id, { type: 'parent_alert', title: `Invite sent to ${draft.parentName.trim()}`, body: `We sent an SMS to ${maskMobile(draft.parentMobile)}. They confirm with a code to follow your progress.`, to: '/settings' })
    notify(d, mentorId, { type: 'system', title: 'A new student joined', body: `${draft.name.trim()} (Class ${draft.classLevel}, ${EXAM_META[exam].name}) is assigned to you. Their starter plan begins this week.`, to: '/admin/students' })
    return { ok: true as const, id }
  })
}
