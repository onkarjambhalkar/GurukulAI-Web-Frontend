import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { bandOf, BANDS, type Band } from '@/lib/mastery'

const bandText: Record<Band, string> = {
  none: 'text-ink-3',
  weak: 'text-danger-text',
  developing: 'text-warning-text',
  good: 'text-[#4d7c0f]',
  mastered: 'text-success-text',
}
const bandFill: Record<Band, string> = {
  none: 'bg-band-none',
  weak: 'bg-band-weak',
  developing: 'bg-band-developing',
  good: 'bg-band-good',
  mastered: 'bg-band-mastered',
}
const bandSoft: Record<Band, string> = {
  none: 'bg-gray-100 text-ink-3',
  weak: 'bg-danger-subtle text-danger-text',
  developing: 'bg-warning-subtle text-warning-text',
  good: 'bg-[#ecfccb] text-[#3f6212]',
  mastered: 'bg-success-subtle text-success-text',
}

export { bandText, bandFill, bandSoft }

/** Band label pill: always text, never colour alone. */
export function MasteryBadge({ value, band, showPercent, className }: { value?: number | null; band?: Band; showPercent?: boolean; className?: string }) {
  const b = band ?? bandOf(value ?? null)
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-caption font-semibold', bandSoft[b], b === 'none' && 'border border-dashed border-gray-300 bg-transparent', className)}>
      {b === 'mastered' && <Check className="size-3.5" aria-hidden />}
      {BANDS[b].label}
      {showPercent && value != null && <span className="tabular opacity-80">{Math.round(value * 100)}%</span>}
    </span>
  )
}

/** Mastery bar with band colour; label beside it (spec: always shown with a label). */
export function MasteryBar({ value, showLabel = true, size = 'sm', className, hidePercent }: { value: number | null; showLabel?: boolean; size?: 'xs' | 'sm' | 'md'; className?: string; hidePercent?: boolean }) {
  const b = bandOf(value)
  const pct = value == null ? 0 : Math.round(value * 100)
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <div
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Mastery: ${BANDS[b].label}${value != null ? ` ${pct}%` : ''}`}
        className={cn(
          'relative min-w-12 flex-1 overflow-hidden rounded-full bg-gray-100',
          size === 'xs' ? 'h-1.5' : size === 'sm' ? 'h-2' : 'h-2.5',
          b === 'none' && 'border border-dashed border-gray-300 bg-transparent',
        )}
      >
        <div className={cn('h-full rounded-full', bandFill[b])} style={{ width: `${pct}%` }} />
        {/* the planner's 0.75 target */}
        <span className="absolute inset-y-0 w-px bg-navy-950/25" style={{ left: '75%' }} aria-hidden />
      </div>
      {showLabel && (
        <span className={cn('shrink-0 text-caption font-semibold', bandText[b])}>
          {BANDS[b].label}
          {!hidePercent && value != null && <span className="tabular ml-1 font-medium text-ink-3">{pct}%</span>}
        </span>
      )}
    </div>
  )
}

/** Circular mastery ring for chapter headers. */
export function MasteryRing({ value, size = 64, stroke = 6, className, label = true }: { value: number | null; size?: number; stroke?: number; className?: string; label?: boolean }) {
  const b = bandOf(value)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = value == null ? 0 : value
  const color = { none: '#9ca3af', weak: '#dc2626', developing: '#d97706', good: '#65a30d', mastered: '#15803d' }[b]
  return (
    <div className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }} role="img" aria-label={`Mastery ${BANDS[b].label}${value != null ? `, ${Math.round(pct * 100)}%` : ''}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f0f1f7" strokeWidth={stroke} strokeDasharray={b === 'none' ? '4 4' : undefined} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      {label && (
        <span className="tabular absolute font-display font-semibold text-ink" style={{ fontSize: size * 0.26 }}>
          {value == null ? '–' : `${Math.round(pct * 100)}%`}
        </span>
      )}
    </div>
  )
}

/** Legend for the five bands. */
export function MasteryLegend({ className }: { className?: string }) {
  const order: Band[] = ['mastered', 'good', 'developing', 'weak', 'none']
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-2', className)}>
      {order.map((b) => (
        <li key={b} className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded-[4px]', bandFill[b], b === 'none' && 'border border-dashed border-gray-400 bg-transparent')} aria-hidden />
          {BANDS[b].label}
        </li>
      ))}
    </ul>
  )
}
