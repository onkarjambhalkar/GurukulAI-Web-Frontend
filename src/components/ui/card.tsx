import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean
  interactive?: boolean
}

export function Card({ padded = true, interactive, className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-line bg-card shadow-card',
        padded && 'p-4 sm:p-5',
        interactive && 'transition-[box-shadow,border-color] hover:border-primary-200 hover:shadow-raised',
        className,
      )}
      {...rest}
    />
  )
}

export interface CardHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  className?: string
  as?: 'h2' | 'h3'
}

export function CardHeader({ title, subtitle, action, className, as: H = 'h2' }: CardHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <H className="t-h3 text-ink">{title}</H>
        {subtitle && <p className="mt-0.5 text-sm text-ink-3">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/** A list inside a card with dividers between rows (rows bring their own padding). */
export function CardList({ className, ...rest }: HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn('divide-y divide-line', className)} {...rest} />
}
