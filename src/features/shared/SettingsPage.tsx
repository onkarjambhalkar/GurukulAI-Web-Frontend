import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Bell, CalendarDays, KeyRound, Link2, LogOut, Mail, MessageSquare, Send, ShieldCheck, Smartphone, User, UserPlus, Users } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb, type DB } from '@/data/db'
import { session, useUser } from '@/data/session'
import { EXAM_META, WEEKDAY_LONG, WEEKDAYS, type Weekday } from '@/data/types'
import { PARENT_INVITE_DAYS, parentInviteState } from '@/data/services/parents'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Field, Input, PasswordInput, PhoneInput } from '@/components/ui/field'
import { Avatar } from '@/components/ui/misc'
import { Modal, Switch } from '@/components/ui/overlay'
import { formatDate, maskMobile } from '@/lib/format'
import { cn, initialsOf, sleep } from '@/lib/utils'
import { ADMIN_ROLE_LABEL } from '@/app/nav'
import { emailError, mobileError, passwordError, PASSWORD_RULES } from '@/features/auth/lib'
import { PasswordRules } from '@/features/auth/parts'

/* ------------------------------------------------------------------ data */

function settingsData(d: DB, userId: string) {
  const user = d.users.find((u) => u.id === userId)!
  const student = d.students.find((s) => s.userId === userId)
  const parent = d.parents.find((p) => p.userId === userId)
  const parentUser = student?.parentId ? d.users.find((u) => u.id === student.parentId) : undefined
  const children = parent ? parent.childIds.map((id) => ({ user: d.users.find((u) => u.id === id)!, profile: d.students.find((s) => s.userId === id)! })).filter((c) => c.user && c.profile) : []
  return { user, student, parent, parentUser, children }
}

type S = ReturnType<typeof settingsData>

const SECTIONS = [
  { id: 'profile', label: 'Personal details', icon: User },
  { id: 'study', label: 'Weekly test day', icon: CalendarDays, student: true },
  { id: 'password', label: 'Password', icon: KeyRound },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'linked', label: 'Linked accounts', icon: Link2, notAdmin: true },
  { id: 'logout', label: 'Log out', icon: LogOut },
]

/** SH-10 Profile and settings, for every role. */
export default function SettingsPage() {
  usePageMeta({ title: 'Profile and settings' })
  const me = useUser()
  const s = useDb((d) => settingsData(d, me.id), [me.id])
  const role = s.user.role
  const sections = SECTIONS.filter((x) => (!x.student || role === 'student') && (!x.notAdmin || role !== 'admin'))

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
      <aside className="lg:sticky lg:top-24">
        <div className="flex items-center gap-3 lg:block">
          <Avatar initials={initialsOf(s.user.name)} size="lg" />
          <div className="min-w-0 lg:mt-3">
            <p className="truncate font-display text-lg font-semibold text-ink">{s.user.name}</p>
            <p className="truncate text-sm text-ink-3">
              {role === 'student' && s.student ? `Class ${s.student.classLevel} · ${EXAM_META[s.student.exam].name}` : role === 'admin' && s.user.adminRole ? ADMIN_ROLE_LABEL[s.user.adminRole] : 'Parent'}
            </p>
          </div>
        </div>
        <nav aria-label="Settings sections" className="mt-5 hidden lg:block">
          <ul className="space-y-0.5">
            {sections.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-gray-100 hover:text-ink">
                  <x.icon className="size-4" aria-hidden /> {x.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0 space-y-6">
        <h1 className="t-h1 text-ink">Profile and settings</h1>
        <ProfileSection s={s} />
        {role === 'student' && s.student && <TestDaySection s={s} />}
        {role === 'parent' ? <OtpLoginNote /> : <PasswordSection userId={s.user.id} />}
        <NotificationSection s={s} />
        {role !== 'admin' && <LinkedSection s={s} />}
        <LogoutSection admin={role === 'admin'} />
      </div>
    </div>
  )
}

function Section({ id, title, subtitle, icon, children, className }: { id: string; title: string; subtitle?: string; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card id={id} className={cn('scroll-mt-24', className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 [&_svg]:size-5">{icon}</span>
        <CardHeader title={title} subtitle={subtitle} className="flex-1" />
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  )
}

/* ------------------------------------------------------------------ profile */

function ProfileSection({ s }: { s: S }) {
  const [name, setName] = useState(s.user.name)
  const [email, setEmail] = useState(s.user.email ?? '')
  const [mobile, setMobile] = useState(s.user.mobile ?? '')
  const [city, setCity] = useState(s.student?.city ?? '')
  const [errors, setErrors] = useState<{ name?: string; email?: string; mobile?: string }>({})
  const [busy, setBusy] = useState(false)
  const isParent = s.user.role === 'parent'
  const dirty = name !== s.user.name || email !== (s.user.email ?? '') || mobile !== (s.user.mobile ?? '') || city !== (s.student?.city ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    const err: typeof errors = {}
    if (name.trim().length < 2) err.name = 'Enter your full name.'
    if (!isParent || email) {
      const em = emailError(email)
      if (em && !(isParent && !email)) err.email = em
    }
    if (s.user.role !== 'admin') {
      const mm = mobileError(mobile)
      if (mm) err.mobile = mm
    }
    const taken = db.get().users.find((u) => u.id !== s.user.id && ((email && u.email?.toLowerCase() === email.trim().toLowerCase()) || (mobile && u.mobile === mobile)))
    if (taken) {
      if (email && taken.email?.toLowerCase() === email.trim().toLowerCase()) err.email = 'Another account already uses this email.'
      else err.mobile = 'Another account already uses this mobile number.'
    }
    setErrors(err)
    if (Object.keys(err).length) return
    setBusy(true)
    await sleep(600)
    db.update((d) => {
      const u = d.users.find((x) => x.id === s.user.id)!
      u.name = name.trim()
      u.email = email.trim() || undefined
      if (s.user.role !== 'admin') u.mobile = mobile
      const st = d.students.find((x) => x.userId === s.user.id)
      if (st) st.city = city.trim() || undefined
    })
    setBusy(false)
    toast.success('Details saved')
  }

  return (
    <Section id="profile" title="Personal details" subtitle={s.user.role === 'admin' ? 'Your name and email for the admin console.' : 'Used on your account, invoices and messages.'} icon={<User />}>
      <form onSubmit={save} noValidate className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name}>
            {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
          </Field>
          <Field label="Email" required={!isParent} hint={isParent ? 'Optional. For the weekly report by email.' : undefined} error={errors.email}>
            {(id, d, inv) => <Input id={id} type="email" aria-describedby={d} invalid={inv} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}
          </Field>
          {s.user.role !== 'admin' && (
            <Field label="Mobile number" required hint={isParent ? 'You log in with this number.' : 'We send OTPs and reminders here.'} error={errors.mobile}>
              {(id, d, inv) => <PhoneInput id={id} aria-describedby={d} invalid={inv} value={mobile} onChange={(e) => setMobile(e.target.value)} />}
            </Field>
          )}
          {s.student && (
            <Field label="City" hint="Optional.">
              {(id) => <Input id={id} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />}
            </Field>
          )}
        </div>
        {s.student && (
          <div className="rounded-2xl bg-gray-50 px-4 py-3.5">
            <dl className="grid grid-cols-3 gap-4">
              {[
                ['Class', `Class ${s.student.classLevel}`],
                ['Exam', EXAM_META[s.student.exam].name],
                ['Group', s.student.group],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-caption text-ink-3">{k}</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t border-line pt-3 text-caption text-ink-3">
              To change your class, exam or group, write to us from{' '}
              <Link to="/help" className="font-semibold text-primary-700 hover:underline">
                Help
              </Link>
              . Your plan and tests change with it.
            </p>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={busy} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Section>
  )
}

/* ------------------------------------------------------------------ test day (students) */

function TestDaySection({ s }: { s: S }) {
  const current = s.student!.testDay
  const [day, setDay] = useState<Weekday>(current)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  async function apply() {
    setBusy(true)
    await sleep(600)
    db.update((d) => {
      const st = d.students.find((x) => x.userId === s.user.id)
      if (st) st.testDay = day
    })
    setBusy(false)
    setConfirm(false)
    toast.success(`Test day changed to ${WEEKDAY_LONG[day]}`, { description: 'It applies from next week. This week’s tests stay as they are.' })
  }

  return (
    <Section id="study" title="Weekly test day" subtitle="Your weekly tests open on this day, and your plan is arranged around it." icon={<CalendarDays />}>
      <div role="radiogroup" aria-label="Weekly test day" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {WEEKDAYS.map((w) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={day === w}
            aria-label={WEEKDAY_LONG[w]}
            onClick={() => setDay(w)}
            className={cn(
              'flex h-16 flex-col items-center justify-center rounded-2xl border-2 text-sm font-semibold transition-colors',
              day === w ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-line text-ink-2 hover:border-primary-200',
            )}
          >
            {w}
            {w === current && <span className="text-[11px] font-medium text-ink-3">Current</span>}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-3">Weekend days suit most students: there is time for a 3-hour combined test.</p>
        <Button variant="secondary" disabled={day === current} onClick={() => setConfirm(true)}>
          Change test day
        </Button>
      </div>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title={`Move your tests to ${WEEKDAY_LONG[day]}?`}
        description="The change starts next week. This week’s tests stay on the current day, and your next plan is built around the new day."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={apply} loading={busy}>
              Yes, change it
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          From <strong className="text-ink">{WEEKDAY_LONG[current]}</strong> to <strong className="text-ink">{WEEKDAY_LONG[day]}</strong>.
        </p>
      </Modal>
    </Section>
  )
}

/* ------------------------------------------------------------------ password */

function PasswordSection({ userId }: { userId: string }) {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState<{ cur?: string; next?: string; again?: string }>({})
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    const err: typeof errors = {}
    const u = db.get().users.find((x) => x.id === userId)
    if (!cur) err.cur = 'Enter your current password.'
    else if (u?.password && cur !== u.password) err.cur = 'That is not your current password.'
    const pe = passwordError(next)
    if (pe) err.next = pe
    else if (next === cur) err.next = 'Choose a password different from the current one.'
    if (!err.next && again !== next) err.again = 'The two passwords do not match.'
    setErrors(err)
    if (Object.keys(err).length) return
    setBusy(true)
    await sleep(700)
    db.update((d) => {
      const x = d.users.find((y) => y.id === userId)
      if (x) x.password = next
    })
    setBusy(false)
    setCur('')
    setNext('')
    setAgain('')
    toast.success('Password changed', { description: 'Use the new password next time you log in.' })
  }

  return (
    <Section id="password" title="Password" subtitle={`At least 8 characters. ${PASSWORD_RULES.length > 2 ? 'Mix letters, numbers and a symbol.' : ''}`} icon={<KeyRound />}>
      <form onSubmit={save} noValidate className="max-w-md space-y-5">
        <Field label="Current password" required error={errors.cur}>
          {(id, d, inv) => <PasswordInput id={id} aria-describedby={d} invalid={inv} value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />}
        </Field>
        <Field label="New password" required error={errors.next}>
          {(id, d, inv) => <PasswordInput id={id} aria-describedby={d} invalid={inv} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />}
        </Field>
        {next && <PasswordRules value={next} />}
        <Field label="Confirm new password" required error={errors.again}>
          {(id, d, inv) => <PasswordInput id={id} aria-describedby={d} invalid={inv} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />}
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={busy}>
            Change password
          </Button>
          <Link to="/forgot-password" className="text-sm font-semibold text-primary-700 hover:underline">
            Forgot current password?
          </Link>
        </div>
      </form>
    </Section>
  )
}

function OtpLoginNote() {
  return (
    <Section id="password" title="How you log in" icon={<ShieldCheck />}>
      <p className="flex items-start gap-3 rounded-2xl bg-gray-50 p-4 text-sm text-ink-2">
        <Smartphone className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden />
        Parents log in with their mobile number and a one-time password (OTP). There is no password to remember or change.
      </p>
    </Section>
  )
}

/* ------------------------------------------------------------------ notifications */

function NotificationSection({ s }: { s: S }) {
  const prefs = s.student?.notify ?? s.parent?.notify ?? { email: true, sms: false }
  const isAdmin = s.user.role === 'admin'
  function set(key: 'email' | 'sms', value: boolean) {
    db.update((d) => {
      const st = d.students.find((x) => x.userId === s.user.id)
      const pa = d.parents.find((x) => x.userId === s.user.id)
      const target = st?.notify ?? pa?.notify
      if (target) target[key] = value
    })
    toast.success(value ? `${key === 'email' ? 'Email' : 'SMS'} messages turned on` : `${key === 'email' ? 'Email' : 'SMS'} messages turned off`)
  }
  return (
    <Section id="notifications" title="Notifications" subtitle="In-app notifications are always on. Choose where else we reach you." icon={<Bell />}>
      {isAdmin ? (
        <p className="flex items-start gap-3 rounded-2xl bg-gray-50 p-4 text-sm text-ink-2">
          <Mail className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden />
          Plan review and problem report alerts go to {s.user.email} and the bell in the console.
        </p>
      ) : (
        <div className="divide-y divide-line rounded-2xl border border-line">
          <div className="flex items-center gap-3 px-4 py-4">
            <Mail className="size-5 shrink-0 text-ink-3" aria-hidden />
            <div className="min-w-0 flex-1">
              <Switch
                checked={prefs.email}
                onCheckedChange={(v) => set('email', v)}
                label="Email"
                description={s.user.role === 'parent' ? 'Weekly report, results and payment receipts.' : 'Plan updates, results and receipts.'}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-4">
            <MessageSquare className="size-5 shrink-0 text-ink-3" aria-hidden />
            <div className="min-w-0 flex-1">
              <Switch checked={prefs.sms} onCheckedChange={(v) => set('sms', v)} label="SMS" description={s.user.role === 'parent' ? 'Weekly report link and alerts.' : 'Test day reminders.'} />
            </div>
          </div>
          <p className="px-4 py-3 text-caption text-ink-3">OTPs and messages about your account or payments are always sent.</p>
        </div>
      )}
    </Section>
  )
}

/* ------------------------------------------------------------------ linked accounts */

function LinkedSection({ s }: { s: S }) {
  const [open, setOpen] = useState(false)
  if (s.user.role === 'parent') {
    return (
      <Section id="linked" title="Linked children" subtitle="Children who added your mobile number." icon={<Users />}>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {s.children.map((c) => (
            <li key={c.user.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar initials={initialsOf(c.user.name)} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{c.user.name}</p>
                <p className="text-caption text-ink-3">
                  Class {c.profile.classLevel} · {EXAM_META[c.profile.exam].name}
                </p>
              </div>
              <Badge tone="success" dot>
                Linked
              </Badge>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-caption text-ink-3">To link another child, ask them to add your mobile number in their Settings.</p>
      </Section>
    )
  }
  const inv = s.student?.parentInvite
  const invState = inv ? parentInviteState(inv) : null
  return (
    <Section id="linked" title="Parent account" subtitle="Your parent sees your progress, results and plan. Not your answers." icon={<Users />}>
      {s.parentUser ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
          <Avatar initials={initialsOf(s.parentUser.name)} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">{s.parentUser.name}</p>
            <p className="tabular text-caption text-ink-3">{s.parentUser.mobile ? maskMobile(s.parentUser.mobile) : ''}</p>
          </div>
          <Badge tone="success" dot>
            Linked
          </Badge>
        </div>
      ) : inv ? (
        <div className="rounded-2xl border border-line px-4 py-3">
          <div className="flex items-center gap-3">
            <Avatar initials={initialsOf(inv.name)} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{inv.name}</p>
              <p className="tabular text-caption text-ink-3">
                {maskMobile(inv.mobile)} · invited {formatDate(inv.sentAt)}
              </p>
            </div>
            <Badge tone={invState === 'expired' ? 'danger' : 'warning'} dot>
              {invState === 'expired' ? 'Invite expired' : 'Invite sent'}
            </Badge>
          </div>
          <p className="mt-2 text-caption text-ink-3">
            {invState === 'expired'
              ? `The link stopped working after ${PARENT_INVITE_DAYS} days. Send it again so ${inv.name.split(' ')[0]} can join.`
              : `${inv.name.split(' ')[0]} can open the SMS link, or log in on the Parent tab with ${maskMobile(inv.mobile)}.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Send />}
              onClick={() => {
                db.update((d) => {
                  const st = d.students.find((x) => x.userId === s.user.id)
                  if (st?.parentInvite) {
                    st.parentInvite.sentAt = new Date().toISOString()
                    st.parentInvite.status = 'pending'
                  }
                })
                toast.success('Invite sent again', { description: `${inv.name} will get an SMS with a link to join.` })
              }}
            >
              Send invite again
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
              Change parent details
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-4">
          <p className="text-sm text-ink-2">No parent linked yet.</p>
          <Button size="sm" leftIcon={<UserPlus />} onClick={() => setOpen(true)}>
            Add parent
          </Button>
        </div>
      )}
      <InviteParentModal open={open} onOpenChange={setOpen} studentId={s.user.id} initial={inv} />
    </Section>
  )
}

function InviteParentModal({ open, onOpenChange, studentId, initial }: { open: boolean; onOpenChange: (v: boolean) => void; studentId: string; initial?: { name: string; mobile: string; email?: string } }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [mobile, setMobile] = useState(initial?.mobile ?? '')
  const [errors, setErrors] = useState<{ name?: string; mobile?: string }>({})
  const [busy, setBusy] = useState(false)

  async function send() {
    const err: typeof errors = {}
    if (name.trim().length < 2) err.name = 'Enter your parent’s name.'
    const me = db.get().users.find((u) => u.id === studentId)
    const mm = mobileError(mobile, 'parent’s mobile number')
    if (mm) err.mobile = mm
    else if (me?.mobile === mobile) err.mobile = 'This is your own number. Enter your parent’s number.'
    setErrors(err)
    if (Object.keys(err).length) return
    setBusy(true)
    await sleep(700)
    db.update((d) => {
      const st = d.students.find((x) => x.userId === studentId)
      if (st) st.parentInvite = { name: name.trim(), mobile, status: 'pending', token: `inv_${Date.now().toString(36)}`, sentAt: new Date().toISOString() }
    })
    setBusy(false)
    onOpenChange(false)
    toast.success('Invite sent', { description: `${name.trim()} gets an SMS with a link. They can also log in on the Parent tab with this number.` })
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Invite your parent"
      description="They get an SMS with a link, confirm with an OTP, and can then see your progress."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={send} loading={busy} leftIcon={<Send />}>
            Send invite
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Parent’s name" required error={errors.name}>
          {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Parent’s mobile number" required error={errors.mobile}>
          {(id, d, inv) => <PhoneInput id={id} aria-describedby={d} invalid={inv} value={mobile} onChange={(e) => setMobile(e.target.value)} />}
        </Field>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ log out */

function LogoutSection({ admin }: { admin: boolean }) {
  const navigate = useNavigate()
  const [all, setAll] = useState(false)
  function out() {
    session.logout()
    navigate(admin ? '/admin/login' : '/login', { replace: true })
  }
  return (
    <Section id="logout" title="Log out" subtitle="You are logged in on this browser." icon={<LogOut />} className="border-danger/20">
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" leftIcon={<LogOut />} onClick={out}>
          Log out
        </Button>
        <Button variant="danger" onClick={() => setAll(true)}>
          Log out of all devices
        </Button>
      </div>
      <Modal
        open={all}
        onOpenChange={setAll}
        title="Log out everywhere?"
        description="You will be logged out on every phone and computer, including this one. Your data stays safe."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAll(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                toast.success('Logged out of all devices')
                out()
              }}
            >
              Log out everywhere
            </Button>
          </>
        }
      >
        <span />
      </Modal>
    </Section>
  )
}
