import { useId, useRef, useState } from 'react'
import { BadgePercent, X } from 'lucide-react'
import { checkCoupon } from '@/data/services/billing'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { KeyValue } from '@/components/ui/misc'
import { formatDate, formatINR } from '@/lib/format'
import { cn, sleep } from '@/lib/utils'

/** Coupon field (ST-02, ST-03): apply checks the code; an applied code shows with Remove. */
export function CouponField({ applied, label, onApply, onRemove, className }: { applied?: string; label?: string; onApply: (code: string) => void; onRemove: () => void; className?: string }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const id = useId()

  if (applied) {
    return (
      <div className={cn('flex items-center gap-3 rounded-2xl border border-success/30 bg-success-subtle/60 px-3.5 py-2.5', className)} role="status">
        <BadgePercent className="size-5 shrink-0 text-success-text" aria-hidden />
        <p className="min-w-0 flex-1 text-sm text-success-text">
          <span className="font-semibold tracking-wide">{applied}</span> applied{label ? ` · ${label}` : ''}
        </p>
        <button type="button" onClick={onRemove} className="flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-ink-2 hover:bg-white/70 hover:text-ink">
          <X className="size-4" aria-hidden /> Remove
        </button>
      </div>
    )
  }

  const apply = async () => {
    const v = code.trim()
    if (!v) {
      setError('Enter a coupon code.')
      return ref.current?.focus()
    }
    setLoading(true)
    await sleep(500)
    setLoading(false)
    const r = checkCoupon(v)
    if (!r.ok) {
      setError(r.error)
      return ref.current?.focus()
    }
    setError(undefined)
    setCode('')
    onApply(v.toUpperCase())
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        Coupon code <span className="font-normal text-ink-3">(optional)</span>
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input
          ref={ref}
          id={id}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase())
            if (error) setError(undefined)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              apply()
            }
          }}
          invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Enter code"
          className="flex-1 uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal"
        />
        <Button type="button" variant="secondary" size="lg" onClick={apply} loading={loading} className="h-12">
          Apply
        </Button>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}

export interface PriceQuote {
  price: number
  discount: number
  total: number
  gst: number
  coupon?: string
  expiresAt: string
}

/** Price breakdown: plan price, coupon, total with GST included, valid until. */
export function PriceSummary({ q, planName, className }: { q: PriceQuote; planName?: string; className?: string }) {
  return (
    <div className={className}>
      <KeyValue label={planName ?? 'Plan price'} value={formatINR(q.price)} />
      {q.discount > 0 && <KeyValue label={`Coupon ${q.coupon ?? ''}`.trim()} value={<span className="text-success-text">−{formatINR(q.discount)}</span>} />}
      <div className="my-2 border-t border-dashed border-line-strong" />
      <KeyValue label={<span className="font-semibold text-ink">Total to pay</span>} value={<span className="font-display text-xl">{formatINR(q.total)}</span>} strong />
      <p className="mt-0.5 text-right text-caption text-ink-3">Includes {formatINR(q.gst)} GST (18%)</p>
      <KeyValue className="mt-2" label="Valid until" value={formatDate(q.expiresAt)} />
    </div>
  )
}
