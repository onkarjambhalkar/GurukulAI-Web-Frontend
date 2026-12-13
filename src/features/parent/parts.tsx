import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, UserPlus } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Avatar } from '@/components/ui/misc'
import { cn, initialsOf } from '@/lib/utils'
import { formatMinutes } from '@/lib/format'
import type { ChildInfo } from './data'

/** Page heading with the child switcher. The switcher only shows when more than one child is linked (spec PA). */
export function ParentHeader({ title, subtitle, children: kids, child, onChild, action }: { title: ReactNode; subtitle?: ReactNode; children: ChildInfo[]; child: ChildInfo; onChild: (id: string) => void; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="t-h1 text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-3">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {kids.length > 1 && (
          <div role="radiogroup" aria-label="Choose child" className="flex gap-1 rounded-2xl border border-line bg-card p-1 shadow-card">
            {kids.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === child.id}
                onClick={() => onChild(c.id)}
                className={cn('flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors', c.id === child.id ? 'bg-primary-50 text-primary-700' : 'text-ink-2 hover:bg-gray-50')}
              >
                <Avatar initials={initialsOf(c.name)} size="sm" className="size-7 text-[11px]" />
                {c.first}
              </button>
            ))}
          </div>
        )}
        {action}
      </div>
    </div>
  )
}

export function NoChild() {
  return (
    <Card>
      <EmptyState
        icon={<UserPlus />}
        title="No child linked yet"
        body="Ask your child to add your mobile number in their GurukulAI Settings. You get an SMS, and their progress shows here."
      />
    </Card>
  )
}

/** "+9 marks" / "−3 marks" / "same" with an arrow; colour is never the only signal. */
export function Change({ value, unit = 'marks', className, onDark }: { value: number | null; unit?: string; className?: string; onDark?: boolean }) {
  if (value == null) return <span className={cn('text-caption font-semibold', onDark ? 'text-white/60' : 'text-ink-3', className)}>First test</span>
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  const tone = onDark ? (value > 0 ? 'text-success-subtle' : value < 0 ? 'text-gold-300' : 'text-white/70') : value > 0 ? 'text-success-text' : value < 0 ? 'text-danger-text' : 'text-ink-3'
  const words = value > 0 ? `up ${value}` : value < 0 ? `down ${-value}` : 'no change'
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-caption font-semibold', tone, className)}>
      <Icon className="size-3.5" aria-hidden />
      {words}
      {value !== 0 && ` ${Math.abs(value) === 1 ? unit.replace(/s$/, '') : unit}`}
    </span>
  )
}

export function MoreLink({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700">
      {children} <ArrowRight className="size-4" aria-hidden />
    </span>
  )
}

/** Study time against the week before: "↗ 40 min more", "↘ 30 min less". */
export function TimeChange({ minutes, className }: { minutes: number; className?: string }) {
  if (Math.abs(minutes) < 5) return <span className={cn('inline-flex items-center gap-0.5 text-caption font-semibold text-ink-3', className)}><Minus className="size-3.5" aria-hidden /> same as the week before</span>
  const up = minutes > 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-caption font-semibold', up ? 'text-success-text' : 'text-warning-text', className)}>
      <Icon className="size-3.5" aria-hidden />
      {formatMinutes(Math.abs(minutes))} {up ? 'more' : 'less'} than the week before
    </span>
  )
}
