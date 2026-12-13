import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, CircleDashed, Clock3, Hourglass, Lock, RotateCcw, TrendingUp, XCircle } from 'lucide-react'
import { Badge, type Tone } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import type { PlanStatus, SubscriptionStatus, TestStatus } from '@/data/types'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ Plan status */

export const PLAN_STATUS: Record<PlanStatus, { label: string; tone: Tone; icon: ReactNode }> = {
  under_review: { label: 'Under review', tone: 'review', icon: <Hourglass aria-hidden /> },
  active: { label: 'Active', tone: 'primary', icon: <CircleDashed aria-hidden /> },
  reinforcing: { label: 'Reinforcing', tone: 'warning', icon: <RotateCcw aria-hidden /> },
  advanced: { label: 'Advanced', tone: 'success', icon: <TrendingUp aria-hidden /> },
  completed: { label: 'Completed', tone: 'success', icon: <CheckCircle2 aria-hidden /> },
  sent_back: { label: 'Sent back', tone: 'danger', icon: <RotateCcw aria-hidden /> },
  superseded: { label: 'Replaced', tone: 'neutral', icon: <CircleDashed aria-hidden /> },
}

export function PlanStatusBadge({ status, className }: { status: PlanStatus; className?: string }) {
  const s = PLAN_STATUS[status]
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Badge>
  )
}

/* ------------------------------------------------------------------ Subscription status */

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  expiring: { label: 'Expiring soon', tone: 'warning' },
  expired: { label: 'Expired', tone: 'danger' },
  none: { label: 'No plan', tone: 'neutral' },
}

export function SubscriptionBadge({ status, daysLeft, className }: { status: SubscriptionStatus; daysLeft?: number; className?: string }) {
  const s = SUBSCRIPTION_STATUS[status]
  return (
    <Badge tone={s.tone} dot className={className}>
      {status === 'expiring' && daysLeft != null ? `Ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : s.label}
    </Badge>
  )
}

/* ------------------------------------------------------------------ Test status */

export const TEST_STATUS: Record<TestStatus, { label: string; tone: Tone; icon: ReactNode }> = {
  upcoming: { label: 'Upcoming', tone: 'neutral', icon: <Clock3 aria-hidden /> },
  available: { label: 'Open now', tone: 'primary', icon: <CircleDashed aria-hidden /> },
  in_progress: { label: 'In progress', tone: 'info', icon: <Hourglass aria-hidden /> },
  done: { label: 'Done', tone: 'success', icon: <CheckCircle2 aria-hidden /> },
  missed: { label: 'Missed', tone: 'danger', icon: <XCircle aria-hidden /> },
}

export function TestStatusBadge({ status, className }: { status: TestStatus; className?: string }) {
  const s = TEST_STATUS[status]
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Badge>
  )
}

/* ------------------------------------------------------------------ ST-23 Locked pattern */

/**
 * Locked pattern (ST-23): the content stays visible but dimmed and inert, with one Renew action.
 * Wrap any study or test area:  <Locked locked={isLocked}> … </Locked>
 */
export function Locked({ locked, children, className, compact, title = 'Renew to unlock', body = 'Your plan has ended. Your scores and progress are saved.' }: { locked: boolean; children: ReactNode; className?: string; compact?: boolean; title?: string; body?: string }) {
  if (!locked) return <>{children}</>
  return (
    <div className={cn('relative', className)}>
      <div className="pointer-events-none select-none opacity-45 blur-[1.5px] saturate-50" aria-hidden inert>
        {children}
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className={cn('flex max-w-sm flex-col items-center rounded-2xl border border-line bg-card/95 text-center shadow-raised backdrop-blur', compact ? 'gap-2 px-4 py-3' : 'gap-3 px-6 py-5')}>
          <span className="flex size-11 items-center justify-center rounded-full bg-navy-950 text-gold-500">
            <Lock className="size-5" aria-hidden />
          </span>
          <p className="font-display text-base font-semibold text-ink">{title}</p>
          {!compact && <p className="text-sm text-ink-3">{body}</p>}
          <Link to="/billing" className={buttonClasses('primary', 'sm')}>
            Renew plan
          </Link>
        </div>
      </div>
    </div>
  )
}
