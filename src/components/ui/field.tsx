import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { AlertCircle, Eye, EyeOff, Search as SearchIcon, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

const control =
  'w-full rounded-input border bg-card px-3.5 text-base text-ink placeholder:text-gray-400 transition-[border-color,box-shadow] outline-none focus:border-primary-600 focus:ring-4 focus:ring-primary-600/12 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-ink-3'

const stateBorder = (invalid?: boolean) => (invalid ? 'border-danger focus:border-danger focus:ring-danger/12' : 'border-line-strong')

export interface FieldProps {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode
  className?: string
  labelAside?: ReactNode
}

/** Label above the control, error under it in plain words (spec: rules for every form). */
export function Field({ label, hint, error, required, children, className, labelAside }: FieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-err` : undefined
  const describedBy = [errId, hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className="text-sm font-semibold text-ink">
            {label}
            {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
          </label>
          {labelAside}
        </div>
      )}
      {children(id, describedBy, !!error)}
      {error && (
        <p id={errId} role="alert" className="flex items-start gap-1.5 text-sm text-danger-text">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-sm text-ink-3">
          {hint}
        </p>
      )}
    </div>
  )
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean
  leading?: ReactNode
  trailing?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid, leading, trailing, className, ...rest },
  ref,
) {
  if (!leading && !trailing) {
    return <input ref={ref} aria-invalid={invalid || undefined} className={cn(control, 'h-12', stateBorder(invalid), className)} {...rest} />
  }
  return (
    <div className={cn('relative flex items-center', className)}>
      {leading && <span className="pointer-events-none absolute left-3.5 flex items-center text-ink-3 [&_svg]:size-5">{leading}</span>}
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(control, 'h-12', stateBorder(invalid), leading && 'pl-11', trailing && 'pr-12')}
        {...rest}
      />
      {trailing && <span className="absolute right-1.5 flex items-center">{trailing}</span>}
    </div>
  )
})

export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false)
  return (
    <Input
      ref={ref}
      type={show ? 'text' : 'password'}
      autoComplete={props.autoComplete ?? 'current-password'}
      trailing={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="flex size-9 items-center justify-center rounded-lg text-ink-3 hover:bg-gray-100 hover:text-ink"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      }
      {...props}
    />
  )
})

/** Indian mobile number: fixed +91 prefix, 10 digits. */
export const PhoneInput = forwardRef<HTMLInputElement, InputProps>(function PhoneInput({ invalid, className, onChange, ...rest }, ref) {
  return (
    <div className={cn('flex', className)}>
      <span className="inline-flex h-12 items-center rounded-l-input border border-r-0 border-line-strong bg-gray-50 px-3 text-base font-medium text-ink-2">
        +91
      </span>
      <input
        ref={ref}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        maxLength={10}
        aria-invalid={invalid || undefined}
        className={cn(control, 'h-12 rounded-l-none tabular', stateBorder(invalid))}
        onChange={(e) => {
          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10)
          onChange?.(e)
        }}
        {...rest}
      />
    </div>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ invalid, className, ...rest }, ref) {
    return <textarea ref={ref} aria-invalid={invalid || undefined} className={cn(control, 'min-h-28 py-3', stateBorder(invalid), className)} {...rest} />
  },
)

export const Select = forwardRef<HTMLSelectElement, Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { invalid?: boolean; size?: 'sm' | 'md' }>(
  function Select({ invalid, className, children, size = 'md', ...rest }, ref) {
    return (
      <div className={cn('relative', className)}>
        <select
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(control, 'appearance-none pr-10', size === 'md' ? 'h-12' : 'h-9 rounded-[10px] text-sm', stateBorder(invalid))}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      </div>
    )
  },
)

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: 'sm' | 'md'
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput({ className, size = 'md', ...rest }, ref) {
  return (
    <div className={cn('relative', className)}>
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        ref={ref}
        type="search"
        className={cn(control, 'border-line-strong pl-10', size === 'md' ? 'h-11' : 'h-9 rounded-[10px] text-sm')}
        {...rest}
      />
    </div>
  )
})

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode
  description?: ReactNode
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, className, id, ...rest }, ref) {
  const auto = useId()
  const cid = id ?? auto
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <input
        ref={ref}
        id={cid}
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md border-line-strong accent-primary-600"
        {...rest}
      />
      {(label || description) && (
        <label htmlFor={cid} className="min-w-0 text-sm text-ink">
          {label}
          {description && <span className="mt-0.5 block text-ink-3">{description}</span>}
        </label>
      )}
    </div>
  )
})

export interface RadioCardProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'title'> {
  title: ReactNode
  description?: ReactNode
  aside?: ReactNode
  icon?: ReactNode
}

/** A selectable card that works as a radio button (exam choice, plan choice, test day). */
export const RadioCard = forwardRef<HTMLInputElement, RadioCardProps>(function RadioCard(
  { title, description, aside, icon, className, id, ...rest },
  ref,
) {
  const auto = useId()
  const rid = id ?? auto
  return (
    <label
      htmlFor={rid}
      className={cn(
        'group relative flex cursor-pointer items-start gap-3 rounded-card border-2 border-line bg-card p-4 transition-colors hover:border-primary-200',
        'has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50/50 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-600/15',
        className,
      )}
    >
      <input ref={ref} id={rid} type="radio" className="peer sr-only" {...rest} />
      {icon && <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 [&_svg]:size-6">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        {description && <span className="mt-0.5 block text-sm text-ink-3">{description}</span>}
      </span>
      {aside}
      <span
        aria-hidden
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-line-strong transition-colors peer-checked:border-primary-600 peer-checked:[&>span]:scale-100"
      >
        <span className="size-2.5 scale-0 rounded-full bg-primary-600 transition-transform" />
      </span>
    </label>
  )
})
