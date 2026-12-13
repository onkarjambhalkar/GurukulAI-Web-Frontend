import type { HTMLAttributes, ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Tone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'accent' | 'review'

export const toneClasses: Record<Tone, string> = {
  neutral: 'bg-gray-100 text-ink-2',
  primary: 'bg-primary-50 text-primary-700',
  info: 'bg-info-subtle text-info-text',
  success: 'bg-success-subtle text-success-text',
  warning: 'bg-warning-subtle text-warning-text',
  danger: 'bg-danger-subtle text-danger-text',
  accent: 'bg-gold-50 text-gold-700',
  review: 'bg-review-subtle text-review',
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone
  icon?: ReactNode
  dot?: boolean
}

export function Badge({ tone = 'neutral', icon, dot, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-caption font-semibold [&_svg]:size-3.5',
        toneClasses[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {icon}
      {children}
    </span>
  )
}

/** Small "AI" label shown on AI-written notes and questions. */
export function AiBadge({ className }: { className?: string }) {
  return (
    <Badge tone="primary" className={cn('gap-1', className)} title="Written with AI and checked before publishing" icon={<Sparkles aria-hidden />}>
      AI
    </Badge>
  )
}
