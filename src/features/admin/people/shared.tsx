import { useState } from 'react'
import { toast } from 'sonner'
import { useDb } from '@/data/db'
import { subscriptionOf } from '@/data/services/students'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/field'
import { Modal } from '@/components/ui/overlay'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAdmin } from '../parts'
import { extendSubscription } from './actions'

const QUICK = [7, 15, 30]

/** Extend a student's access by hand (AD-14 subscription tab, AD-17 payments). */
export function ExtendModal({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const { user } = useAdmin()
  const info = useDb((d) => ({ name: d.users.find((u) => u.id === studentId)?.name ?? '', sub: subscriptionOf(d, studentId) }), [studentId])
  const [days, setDays] = useState(7)
  const [custom, setCustom] = useState(false)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const base = Math.max(Date.now(), info.sub.expiresAt ? new Date(info.sub.expiresAt).getTime() : Date.now())
  const until = new Date(base + (days || 0) * 86400000)
  const dayErr = !Number.isInteger(days) || days < 1 || days > 365 ? 'Enter 1 to 365 days.' : undefined
  const reasonErr = reason.trim().length < 5 ? 'Write why, so the team knows later (at least 5 characters).' : undefined
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Extend access for ${info.name}`}
      description={info.sub.expiresAt ? `Currently ${info.sub.status === 'expired' ? 'ended' : 'ends'} on ${formatDate(info.sub.expiresAt)}. No payment is taken.` : 'No payment is taken.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setTouched(true)
              if (dayErr || reasonErr) return
              extendSubscription(studentId, days, reason.trim(), user.id)
              toast.success('Access extended', { description: `${info.name} can study until ${formatDate(until)}.` })
              onClose()
            }}
          >
            Extend by {days || 0} days
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Extend by</legend>
        <div className="flex flex-wrap gap-2">
          {QUICK.map((n) => (
            <button key={n} type="button" onClick={() => (setDays(n), setCustom(false))} aria-pressed={!custom && days === n} className={cn('h-10 rounded-xl border-2 px-4 text-sm font-semibold', !custom && days === n ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-line text-ink-2 hover:border-primary-200')}>
              {n} days
            </button>
          ))}
          <button type="button" onClick={() => setCustom(true)} aria-pressed={custom} className={cn('h-10 rounded-xl border-2 px-4 text-sm font-semibold', custom ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-line text-ink-2 hover:border-primary-200')}>
            Other
          </button>
        </div>
      </fieldset>
      {custom && (
        <Field label="Number of days" className="mt-4 max-w-40" error={touched ? dayErr : undefined}>
          {(id, describedBy, invalid) => <Input id={id} aria-describedby={describedBy} invalid={invalid} type="number" min={1} max={365} value={Number.isFinite(days) ? days : ''} onChange={(e) => setDays(Number(e.target.value))} />}
        </Field>
      )}
      <p className="mt-4 rounded-xl bg-gray-50 p-3 text-sm ring-1 ring-line">
        New end date: <strong>{dayErr ? '—' : formatDate(until, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
      </p>
      <Field label="Reason" required className="mt-4" error={touched ? reasonErr : undefined} hint="For example: payment went through but access did not start.">
        {(id, describedBy, invalid) => <Textarea id={id} aria-describedby={describedBy} invalid={invalid} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </Modal>
  )
}
