import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BellOff, CheckCheck, Circle, CircleDot } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import { useUser } from '@/data/session'
import type { AppNotification, NotificationType } from '@/data/types'
import { Button, IconButton } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { ChipGroup } from '@/components/ui/misc'
import { formatRelative, formatTime, formatWeekdayDate } from '@/lib/format'
import { cn, pluralize } from '@/lib/utils'
import { markAllRead } from '@/app/layouts/header-parts'
import { NOTIFICATION_ICON } from './notification-icons'

const TONE: Record<NotificationType, string> = {
  plan_ready: 'bg-primary-50 text-primary-700',
  plan_review: 'bg-review-subtle text-review',
  test_due: 'bg-info-subtle text-info-text',
  result_out: 'bg-success-subtle text-success-text',
  subscription_expiring: 'bg-warning-subtle text-warning-text',
  subscription_expired: 'bg-danger-subtle text-danger-text',
  parent_alert: 'bg-gold-50 text-gold-700',
  flag: 'bg-danger-subtle text-danger-text',
  payment: 'bg-success-subtle text-success-text',
  system: 'bg-gray-100 text-ink-2',
}

function groupOf(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.floor((today.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000)
  if (diff <= 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return 'Earlier this week'
  return 'Earlier'
}

function setRead(id: string, read: boolean) {
  db.update((d) => {
    const n = d.notifications.find((x) => x.id === id)
    if (n) n.read = read
  })
}

/** SH-09 Notifications: every notification, grouped by day, for any role. */
export default function NotificationsPage() {
  usePageMeta({ title: 'Notifications' })
  const user = useUser()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const all = useDb((d) => d.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.at.localeCompare(a.at)), [user.id])
  const unread = all.filter((n) => !n.read).length
  const list = filter === 'unread' ? all.filter((n) => !n.read) : all

  const groups: { label: string; items: AppNotification[] }[] = []
  for (const n of list) {
    const g = groupOf(n.at)
    const last = groups[groups.length - 1]
    if (last?.label === g) last.items.push(n)
    else groups.push({ label: g, items: [n] })
  }

  function open(n: AppNotification) {
    setRead(n.id, true)
    if (n.to) navigate(n.to)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="t-h1 text-ink">Notifications</h1>
          <p className="mt-1 text-ink-2" aria-live="polite">
            {unread ? `${pluralize(unread, 'unread notification')}` : 'You are all caught up.'}
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<CheckCheck />} disabled={!unread} onClick={() => markAllRead(user.id)}>
          Mark all read
        </Button>
      </div>

      <ChipGroup
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All', count: all.length },
          { value: 'unread', label: 'Unread', count: unread },
        ]}
      />

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BellOff />}
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            body={filter === 'unread' ? 'Everything here has been read.' : 'Plan updates, test reminders and results will show up here.'}
            action={
              filter === 'unread' && all.length ? (
                <Button variant="secondary" onClick={() => setFilter('all')}>
                  Show all
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-labelledby={`ng-${g.label}`}>
            <h2 id={`ng-${g.label}`} className="mb-2 text-caption font-semibold uppercase tracking-wide text-ink-3">
              {g.label}
            </h2>
            <Card padded={false}>
              <ul className="divide-y divide-line">
                {g.items.map((n) => {
                  const Icon = NOTIFICATION_ICON[n.type]
                  return (
                    <li key={n.id} className={cn('group relative flex gap-3 px-4 py-4 transition-colors hover:bg-gray-50 sm:px-5', !n.read && 'bg-primary-50/40')}>
                      <span className={cn('mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl', TONE[n.type])}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:content-['']">
                        <span className="flex items-start gap-2">
                          <span className={cn('text-ink', n.read ? 'font-medium' : 'font-semibold')}>{n.title}</span>
                          {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary-600" aria-label="Unread" />}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-2">{n.body}</span>
                        <span className="mt-1.5 block text-caption text-ink-3" title={`${formatWeekdayDate(n.at)}, ${formatTime(n.at)}`}>
                          {formatRelative(n.at)}
                        </span>
                      </button>
                      <IconButton
                        label={n.read ? 'Mark as unread' : 'Mark as read'}
                        variant="ghost"
                        className="relative z-10 shrink-0 self-start opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        onClick={() => setRead(n.id, !n.read)}
                      >
                        {n.read ? <Circle /> : <CircleDot />}
                      </IconButton>
                    </li>
                  )
                })}
              </ul>
            </Card>
          </section>
        ))
      )}
    </div>
  )
}
