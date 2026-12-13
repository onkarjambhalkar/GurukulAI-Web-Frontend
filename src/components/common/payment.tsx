import { useEffect, useState } from 'react'
import { Dialog as D } from 'radix-ui'
import { ArrowLeft, Building2, CheckCircle2, ChevronRight, CreditCard, Landmark, ShieldCheck, Smartphone, X, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Spinner } from '@/components/ui/feedback'
import { Logo } from '@/components/ui/misc'
import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PayMethod, PayOutcome } from '@/data/services/billing'

/**
 * Payment window in the style of a Razorpay test-mode checkout (ST-03, ST-22, PA-06).
 * Nothing is charged (test mode). Test inputs:
 *   UPI: any id works; an id starting with "fail" (e.g. failure@razorpay) fails, "wait…"/"pending…" stays pending.
 *   Card: 4111 1111 1111 1111 works; 4000 0000 0000 0002 fails.
 *   Netbanking: the bank page offers Success and Failure.
 * The caller records the result (see `pay()` in data/services/billing).
 */
export interface PaymentWindowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  amount: number
  description: string
  /** Prefilled contact line shown at the top, e.g. "Riya Patil · 90000 00011". */
  contact?: string
  onResult: (r: { outcome: PayOutcome; method: PayMethod; methodDetail?: string }) => void
}

type Step = 'method' | 'upi' | 'card' | 'netbanking' | 'bank' | 'processing'

const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Bank of Maharashtra', 'Kotak Mahindra Bank']

export function PaymentWindow({ open, onOpenChange, amount, description, contact, onResult }: PaymentWindowProps) {
  const [step, setStep] = useState<Step>('method')
  const [vpa, setVpa] = useState('')
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' })
  const [bank, setBank] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setStep('method')
      setError('')
    }
  }, [open])

  const finish = (outcome: PayOutcome, method: PayMethod, methodDetail?: string) => {
    setStep('processing')
    window.setTimeout(() => {
      onResult({ outcome, method, methodDetail })
      onOpenChange(false)
    }, 1600)
  }

  const payUpi = () => {
    if (!/^[\w.-]{2,}@[a-z]{2,}$/i.test(vpa.trim())) return setError('Enter a valid UPI ID, for example name@okaxis.')
    const v = vpa.trim().toLowerCase()
    finish(v.startsWith('fail') ? 'failed' : v.startsWith('wait') || v.startsWith('pending') ? 'pending' : 'success', 'UPI', v)
  }
  const payCard = () => {
    const n = card.number.replace(/\s/g, '')
    if (n.length < 16) return setError('Enter the 16-digit card number.')
    if (!/^\d{2}\/\d{2}$/.test(card.expiry)) return setError('Enter the expiry as MM/YY.')
    if (card.cvv.length < 3) return setError('Enter the 3-digit CVV.')
    finish(n === '4000000000000002' ? 'failed' : 'success', 'Card', `•••• ${n.slice(-4)}`)
  }

  const back = step === 'upi' || step === 'card' || step === 'netbanking' ? () => (setError(''), setStep('method')) : step === 'bank' ? () => setStep('netbanking') : undefined

  return (
    <D.Root open={open} onOpenChange={(o) => step !== 'processing' && onOpenChange(o)}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <D.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-3xl bg-card shadow-modal outline-none data-[state=open]:animate-slide-up sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[420px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          {/* merchant header */}
          <div className="relative bg-navy-950 px-5 pb-5 pt-4 text-white">
            <div className="flex items-center gap-2">
              {back ? (
                <button onClick={back} className="-ml-1.5 flex size-9 items-center justify-center rounded-full hover:bg-white/10" aria-label="Back">
                  <ArrowLeft className="size-5" />
                </button>
              ) : (
                <Logo variant="mark" className="size-9 rounded-lg bg-white p-1" />
              )}
              <div className="min-w-0 flex-1">
                <D.Title className="truncate font-display text-base font-semibold">GurukulAI</D.Title>
                <D.Description className="truncate text-caption text-white/65">{description}</D.Description>
              </div>
              {step !== 'processing' && (
                <D.Close className="flex size-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Close payment">
                  <X className="size-5" />
                </D.Close>
              )}
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <p className="text-caption text-white/60">Amount to pay</p>
                <p className="tabular font-display text-[28px] font-semibold leading-9">{formatINR(amount)}</p>
              </div>
              {contact && <p className="max-w-[50%] truncate text-right text-caption text-white/65">{contact}</p>}
            </div>
            <span className="absolute right-4 top-[70px] rounded-md bg-gold-500 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-navy-950">Test mode</span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {step === 'method' && (
              <div className="space-y-2">
                <p className="pb-1 text-sm font-semibold text-ink-2">Choose a payment method</p>
                {[
                  { k: 'upi' as const, icon: Smartphone, label: 'UPI', sub: 'Google Pay, PhonePe, Paytm and more' },
                  { k: 'card' as const, icon: CreditCard, label: 'Card', sub: 'Visa, Mastercard, RuPay' },
                  { k: 'netbanking' as const, icon: Landmark, label: 'Netbanking', sub: 'All major Indian banks' },
                ].map((m) => (
                  <button key={m.k} onClick={() => setStep(m.k)} className="flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3.5 text-left hover:border-primary-300 hover:bg-primary-50/40">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                      <m.icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{m.label}</span>
                      <span className="block truncate text-caption text-ink-3">{m.sub}</span>
                    </span>
                    <ChevronRight className="size-5 text-ink-3" aria-hidden />
                  </button>
                ))}
              </div>
            )}

            {step === 'upi' && (
              <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), payUpi())}>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-ink">UPI ID</span>
                  <Input value={vpa} onChange={(e) => (setVpa(e.target.value), setError(''))} placeholder="name@okaxis" autoFocus autoComplete="off" invalid={!!error} aria-describedby="pay-hint" />
                </label>
                <p id="pay-hint" className={cn('text-caption', error ? 'text-danger-text' : 'text-ink-3')} role={error ? 'alert' : undefined}>
                  {error || 'Enter the UPI ID linked to your bank account. You will approve the payment in your UPI app.'}
                </p>
                <Button type="submit" block size="lg">
                  Pay {formatINR(amount)}
                </Button>
              </form>
            )}

            {step === 'card' && (
              <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), payCard())}>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-ink">Card number</span>
                  <Input
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="4111 1111 1111 1111"
                    value={card.number}
                    onChange={(e) => (setCard({ ...card, number: e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ') }), setError(''))}
                    autoFocus
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-ink">Expiry</span>
                    <Input
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      placeholder="MM/YY"
                      value={card.expiry}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                        setCard({ ...card, expiry: v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v })
                        setError('')
                      }}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-ink">CVV</span>
                    <Input inputMode="numeric" autoComplete="cc-csc" type="password" placeholder="123" value={card.cvv} onChange={(e) => (setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 3) }), setError(''))} />
                  </label>
                </div>
                <p className={cn('text-caption', error ? 'text-danger-text' : 'text-ink-3')} role={error ? 'alert' : undefined}>
                  {error || 'Visa, Mastercard and RuPay cards are accepted. Your card details are not stored.'}
                </p>
                <Button type="submit" block size="lg">
                  Pay {formatINR(amount)}
                </Button>
              </form>
            )}

            {step === 'netbanking' && (
              <ul className="space-y-2">
                {BANKS.map((b) => (
                  <li key={b}>
                    <button onClick={() => (setBank(b), setStep('bank'))} className="flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left hover:border-primary-300 hover:bg-primary-50/40">
                      <Building2 className="size-5 text-ink-3" aria-hidden />
                      <span className="flex-1 font-semibold text-ink">{b}</span>
                      <ChevronRight className="size-5 text-ink-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {step === 'bank' && (
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink-2">
                  This is the <strong className="text-ink">{bank}</strong> test page. Choose what the bank should answer.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="secondary" leftIcon={<XCircle />} onClick={() => finish('failed', 'Netbanking', bank)}>
                    Failure
                  </Button>
                  <Button leftIcon={<CheckCircle2 />} onClick={() => finish('success', 'Netbanking', bank)}>
                    Success
                  </Button>
                </div>
              </div>
            )}

            {step === 'processing' && (
              <div className="flex flex-col items-center gap-4 py-8 text-center" role="status" aria-live="polite">
                <Spinner className="size-10 border-[3px] text-primary-600" />
                <p className="font-semibold text-ink">Processing your payment…</p>
                <p className="text-sm text-ink-3">Please do not close this window or press back.</p>
              </div>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 border-t border-line py-3 text-caption text-ink-3">
            <ShieldCheck className="size-4 text-success" aria-hidden /> Secured by Razorpay · 256-bit encryption
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
