import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'inverse'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-white shadow-[0_1px_2px_rgb(109_29_249/0.25),0_4px_12px_rgb(109_29_249/0.18)] hover:bg-primary-700',
  secondary: 'border border-line-strong bg-card text-ink hover:border-gray-400 hover:bg-gray-50',
  ghost: 'text-primary-700 hover:bg-primary-50',
  subtle: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  danger: 'bg-danger text-white hover:bg-danger-text',
  inverse: 'bg-white text-navy-950 hover:bg-gray-100',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-[10px] px-3 text-sm [&_svg]:size-4',
  md: 'h-11 rounded-button px-4 text-[15px] [&_svg]:size-[18px]',
  lg: 'h-12 rounded-button px-5 text-base [&_svg]:size-5',
}

/** Class names for a button look, for use on <Link> or <a>. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className)
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  block?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, leftIcon, rightIcon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses(variant, size), block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  )
})

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  variant?: 'ghost' | 'secondary' | 'subtle' | 'inverse'
  size?: 'sm' | 'md'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors disabled:opacity-50',
        size === 'md' ? 'size-11 [&_svg]:size-[22px]' : 'size-9 [&_svg]:size-[18px]',
        variant === 'ghost' && 'hover:bg-gray-100 hover:text-ink',
        variant === 'secondary' && 'border border-line bg-card hover:bg-gray-50',
        variant === 'subtle' && 'bg-primary-50 text-primary-700 hover:bg-primary-100',
        variant === 'inverse' && 'text-white hover:bg-white/10',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})
