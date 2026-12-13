import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Lock, WifiOff, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export type BannerTone = 'info' | 'warning' | 'danger' | 'success' | 'locked' | 'offline'

const bannerTone: Record<BannerTone, { box: string; icon: ReactNode }> = {
  info: { box: 'border-info/25 bg-info-subtle/70 text-info-text', icon: <Info /> },
  warning: { box: 'border-warning/30 bg-warning-subtle/80 text-warning-text', icon: <AlertTriangle /> },
  danger: { box: 'border-danger/25 bg-danger-subtle/70 text-danger-text', icon: <XCircle /> },
  success: { box: 'border-success/25 bg-success-subtle/70 text-success-text', icon: <CheckCircle2 /> },
  locked: { box: 'border-navy-900/10 bg-navy-950 text-white', icon: <Lock /> },
  offline: { box: 'border-gray-300 bg-gray-800 text-white', icon: <WifiOff /> },
}

export interface BannerProps {
  tone?: BannerTone
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
  icon?: ReactNode
}

export function Banner({ tone = 'info', title, children, action, className, icon }: BannerProps) {
  const t = bannerTone[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center', t.box, className)}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 shrink-0 [&_svg]:size-5" aria-hidden>
          {icon ?? t.icon}
        </span>
        <div className="min-w-0 text-sm">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={cn(title && 'mt-0.5', tone === 'locked' || tone === 'offline' ? 'text-white/85' : 'opacity-90')}>{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0 pl-8 sm:pl-0">{action}</div>}
    </div>
  )
}

export interface EmptyStateProps {
  icon?: ReactNode
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}

/** Illustration-free empty message with the one action that fills it (spec: UI states). */
export function EmptyState({ icon, title, body, action, className, compact }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center text-center', compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-14', className)}>
      {icon && (
        <span className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 ring-8 ring-primary-50/40 [&_svg]:size-7" aria-hidden>
          {icon}
        </span>
      )}
      <h3 className="t-h3 text-ink">{title}</h3>
      {body && <p className="max-w-sm text-ink-3">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-lg', className)} aria-hidden />
}

/** Card-shaped skeleton used while a section loads. */
export function SkeletonCard({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('rounded-card border border-line bg-card p-5 shadow-card', className)} aria-busy aria-label="Loading">
      <Skeleton className="h-5 w-2/5" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} className={cn('h-4', i === lines - 1 ? 'w-3/5' : 'w-full')} />
        ))}
      </div>
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', body = 'Please check your connection and try again.', onRetry }: { title?: string; body?: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={<AlertTriangle />}
      title={title}
      body={body}
      action={
        onRetry && (
          <button onClick={onRetry} className="h-11 rounded-button border border-line-strong bg-card px-4 font-semibold text-ink hover:bg-gray-50">
            Retry
          </button>
        )
      }
    />
  )
}

export interface ProgressBarProps {
  value: number
  max?: number
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'accent' | 'white'
  size?: 'xs' | 'sm' | 'md'
  className?: string
  label?: string
}

export function ProgressBar({ value, max = 100, tone = 'primary', size = 'sm', className, label }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  const fill = {
    primary: 'bg-primary-600',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    accent: 'bg-gold-500',
    white: 'bg-white',
  }[tone]
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
      className={cn('w-full overflow-hidden rounded-full', tone === 'white' ? 'bg-white/25' : 'bg-gray-100', size === 'xs' ? 'h-1' : size === 'sm' ? 'h-2' : 'h-3', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', fill)} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent', className)} role="status" aria-label="Loading" />
}
