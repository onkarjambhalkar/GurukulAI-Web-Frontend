import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ Logo */

export function Logo({ variant = 'full', className, onDark }: { variant?: 'full' | 'compact' | 'mark'; className?: string; onDark?: boolean }) {
  const src = `/brand/gurukulai-logo-${variant}.png`
  const img = (
    <img
      src={src}
      alt="GurukulAI"
      className={cn(variant === 'mark' ? 'size-10' : variant === 'compact' ? 'h-9 w-auto' : 'h-11 w-auto', className)}
      draggable={false}
    />
  )
  if (!onDark) return img
  // The logo artwork is dark navy; on dark surfaces it sits on a white plate.
  return <span className="inline-flex rounded-xl bg-white px-2.5 py-1.5 shadow-card">{img}</span>
}

/* ------------------------------------------------------------------ Avatar */

const avatarTones = ['bg-primary-100 text-primary-800', 'bg-gold-100 text-gold-700', 'bg-info-subtle text-info-text', 'bg-success-subtle text-success-text', 'bg-review-subtle text-review']

export function Avatar({ initials, size = 'md', className, tone }: { initials: string; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string; tone?: number }) {
  const t = tone ?? (initials.charCodeAt(0) + (initials.charCodeAt(1) || 0)) % avatarTones.length
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        avatarTones[t],
        size === 'sm' && 'size-8 text-caption',
        size === 'md' && 'size-10 text-sm',
        size === 'lg' && 'size-12 text-base',
        size === 'xl' && 'size-16 text-xl',
        className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  )
}

/* ------------------------------------------------------------------ Filter chip */

export function Chip({ selected, onClick, children, count, className }: { selected?: boolean; onClick?: () => void; children: ReactNode; count?: number; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors',
        selected ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-line-strong bg-card text-ink-2 hover:border-gray-400 hover:text-ink',
        className,
      )}
    >
      {selected && <Check className="size-4" aria-hidden />}
      {children}
      {count !== undefined && <span className={cn('tabular text-caption', selected ? 'text-primary-600' : 'text-ink-3')}>{count}</span>}
    </button>
  )
}

export function ChipGroup<T extends string>({ options, value, onChange, className, label }: { options: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string; label?: string }) {
  return (
    <div role="group" aria-label={label} className={cn('scrollbar-none flex gap-2 overflow-x-auto', className)}>
      {options.map((o) => (
        <Chip key={o.value} selected={o.value === value} onClick={() => onChange(o.value)} count={o.count}>
          {o.label}
        </Chip>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Stat tile */

export interface StatTileProps {
  label: ReactNode
  value: ReactNode
  delta?: ReactNode
  trend?: 'up' | 'down' | 'none'
  /** If a drop is good (e.g. fewer flagged items), invert the colour. */
  invert?: boolean
  icon?: ReactNode
  className?: string
  to?: string
}

export function StatTile({ label, value, delta, trend = 'none', invert, icon, className, to }: StatTileProps) {
  const good = trend === 'none' ? null : (trend === 'up') !== !!invert
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-ink-3">{label}</p>
        {icon && <span className="flex size-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600 [&_svg]:size-5">{icon}</span>}
      </div>
      <p className="tabular mt-1 font-display text-[28px] font-semibold leading-9 tracking-tight text-ink">{value}</p>
      {delta && (
        <p className={cn('mt-1 flex items-center gap-1 text-caption font-semibold', good === null ? 'text-ink-3' : good ? 'text-success-text' : 'text-danger-text')}>
          {trend === 'up' && <TrendingUp className="size-3.5" aria-hidden />}
          {trend === 'down' && <TrendingDown className="size-3.5" aria-hidden />}
          {delta}
        </p>
      )}
    </>
  )
  const cls = cn('block rounded-card border border-line bg-card p-4 shadow-card sm:p-5', to && 'transition-shadow hover:shadow-raised', className)
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/* ------------------------------------------------------------------ Breadcrumb */

export function Breadcrumb({ items, className }: { items: { label: ReactNode; to?: string }[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex min-w-0 items-center gap-1.5 text-sm', className)}>
      {items.map((it, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />}
          {it.to && i < items.length - 1 ? (
            <Link to={it.to} className="truncate text-ink-3 hover:text-primary-700 hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="truncate font-semibold text-ink" aria-current={i === items.length - 1 ? 'page' : undefined}>
              {it.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}

/* ------------------------------------------------------------------ Pagination */

export function Pagination({ page, pageCount, onPage, className }: { page: number; pageCount: number; onPage: (p: number) => void; className?: string }) {
  if (pageCount <= 1) return null
  const pages: (number | '…')[] = []
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }
  const btn = 'flex size-9 items-center justify-center rounded-[10px] text-sm font-semibold'
  return (
    <nav aria-label="Pagination" className={cn('flex items-center gap-1', className)}>
      <button className={cn(btn, 'text-ink-2 hover:bg-gray-100 disabled:opacity-40')} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="size-4" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-ink-3">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(btn, 'tabular', p === page ? 'bg-primary-600 text-white' : 'text-ink-2 hover:bg-gray-100')}
          >
            {p}
          </button>
        ),
      )}
      <button className={cn(btn, 'text-ink-2 hover:bg-gray-100 disabled:opacity-40')} disabled={page >= pageCount} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight className="size-4" />
      </button>
    </nav>
  )
}

/* ------------------------------------------------------------------ OTP boxes */

export function OtpInput({ value, onChange, length = 6, invalid, autoFocus, disabled }: { value: string; onChange: (v: string) => void; length?: number; invalid?: boolean; autoFocus?: boolean; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus()
  }, [autoFocus])
  const set = (i: number, ch: string) => {
    const arr = value.padEnd(length, ' ').split('')
    arr[i] = ch || ' '
    onChange(arr.join('').replace(/\s+$/, ''))
  }
  return (
    <div className="flex gap-2 sm:gap-3" role="group" aria-label="One-time password">
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={value[i]?.trim() ?? ''}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          maxLength={1}
          className={cn(
            'tabular size-12 rounded-input border bg-card text-center font-display text-2xl font-semibold text-ink outline-none transition-[border-color,box-shadow] focus:border-primary-600 focus:ring-4 focus:ring-primary-600/12 sm:size-14',
            invalid ? 'border-danger' : value[i]?.trim() ? 'border-primary-300' : 'border-line-strong',
          )}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '')
            if (!d) return set(i, '')
            if (d.length > 1) {
              const next = (value.slice(0, i) + d).slice(0, length)
              onChange(next)
              refs.current[Math.min(next.length, length - 1)]?.focus()
              return
            }
            set(i, d)
            if (i < length - 1) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i]?.trim() && i > 0) {
              set(i - 1, '')
              refs.current[i - 1]?.focus()
            }
            if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
            if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus()
          }}
          onPaste={(e) => {
            const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
            if (d) {
              e.preventDefault()
              onChange(d)
              refs.current[Math.min(d.length, length - 1)]?.focus()
            }
          }}
        />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Key-value row */

export function KeyValue({ label, value, className, strong }: { label: ReactNode; value: ReactNode; className?: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 py-1.5 text-sm', className)}>
      <span className="text-ink-3">{label}</span>
      <span className={cn('tabular text-right text-ink', strong ? 'text-base font-semibold' : 'font-medium')}>{value}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ Section heading inside a page */

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="t-h3 text-ink">{children}</h2>
      {action}
    </div>
  )
}

/* ------------------------------------------------------------------ Icon circle */

export function IconCircle({ children, tone = 'primary', size = 'md', className }: { children: ReactNode; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral' | 'review'; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const t = {
    primary: 'bg-primary-50 text-primary-700',
    success: 'bg-success-subtle text-success-text',
    warning: 'bg-warning-subtle text-warning-text',
    danger: 'bg-danger-subtle text-danger-text',
    info: 'bg-info-subtle text-info-text',
    accent: 'bg-gold-50 text-gold-700',
    neutral: 'bg-gray-100 text-ink-2',
    review: 'bg-review-subtle text-review',
  }[tone]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl',
        t,
        size === 'sm' && 'size-8 [&_svg]:size-4',
        size === 'md' && 'size-10 [&_svg]:size-5',
        size === 'lg' && 'size-12 rounded-2xl [&_svg]:size-6',
        className,
      )}
      aria-hidden
    >
      {children}
    </span>
  )
}
