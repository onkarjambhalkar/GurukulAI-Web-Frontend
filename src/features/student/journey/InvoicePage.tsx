import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Download, FileX2, Printer } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { EXAM_META } from '@/data/types'
import { studentOf } from '@/data/services/students'
import { Button, buttonClasses } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Logo } from '@/components/ui/misc'
import { formatDate, formatINR, formatTime } from '@/lib/format'
import { gstBreakup, methodLabel, PaymentStatusBadge, rupeesInWords } from './shared'
import { POSTAL_ADDRESS, SUPPORT_EMAIL } from '@/features/public/legal/types'

/* ------------------------------------------------------------------ data */

/** Everything an invoice shows. Used by the student (ST-22) and the parent (PA-06). */
export function invoiceData(d: DB, paymentId: string) {
  const p = d.payments.find((x) => x.id === paymentId)
  if (!p) return null
  const student = d.users.find((u) => u.id === p.studentId)
  const profile = studentOf(d, p.studentId)
  const plan = d.pricingPlans.find((x) => x.id === p.planId)
  const sub = d.subscriptions.find((s) => s.studentId === p.studentId)
  return { p, student, profile, plan, exam: EXAM_META[profile.exam], validTill: sub?.expiresAt }
}

export type InvoiceData = NonNullable<ReturnType<typeof invoiceData>>

const money = (n: number) => formatINR(n).replace('.00', '')
const exact = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)

/* ------------------------------------------------------------------ page */

/** Invoice for one payment: printable, with GST split and amount in words. */
export default function InvoicePage() {
  const { paymentId = '' } = useParams()
  const user = useUser()
  const inv = useDb((d) => {
    const x = invoiceData(d, paymentId)
    return x && x.p.studentId === user.id ? x : null
  }, [paymentId, user.id])
  usePageMeta({ title: inv?.p.invoiceNo ? `Invoice ${inv.p.invoiceNo}` : 'Invoice', back: '/billing' })
  return <InvoiceScreen inv={inv} back="/billing" />
}

export function InvoiceScreen({ inv, back }: { inv: InvoiceData | null; back: string }) {
  if (!inv) {
    return (
      <Card>
        <EmptyState
          icon={<FileX2 />}
          title="We could not find this invoice"
          body="The link may be old, or the payment belongs to another account."
          action={
            <Link to={back} className={buttonClasses('primary', 'md')}>
              Back to subscription
            </Link>
          }
        />
      </Card>
    )
  }
  const hasInvoice = inv.p.status === 'success' || inv.p.status === 'refunded'
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to={back} className={buttonClasses('ghost', 'sm')}>
          <ArrowLeft className="size-4" aria-hidden /> Back to subscription
        </Link>
        {hasInvoice && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" leftIcon={<Printer />} onClick={() => window.print()}>
              Print
            </Button>
            <Button size="sm" leftIcon={<Download />} onClick={() => window.print()}>
              Download PDF
            </Button>
          </div>
        )}
      </div>
      {hasInvoice ? (
        <InvoiceDocument inv={inv} />
      ) : (
        <Card>
          <EmptyState
            icon={<FileX2 />}
            title={inv.p.status === 'pending' ? 'Invoice not ready yet' : 'No invoice for this payment'}
            body={
              inv.p.status === 'pending'
                ? 'Razorpay has not confirmed this payment yet. The invoice appears here as soon as it does, usually within a few minutes.'
                : 'This payment did not go through, so no money was taken and there is no invoice. If money left your account, it returns within 5 to 7 working days.'
            }
          />
        </Card>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the document */

function InvoiceDocument({ inv }: { inv: InvoiceData }) {
  const { p, student, plan, exam, profile } = inv
  const g = gstBreakup(p.amount, p.discount ?? 0)
  return (
    <article className="print-area overflow-hidden rounded-3xl border border-line bg-card shadow-card" aria-label={`Tax invoice ${p.invoiceNo ?? ''}`}>
      <header className="flex flex-col gap-6 bg-brand-soft p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div>
          <Logo variant="full" className="h-9" />
          <p className="mt-3 max-w-xs text-sm text-ink-2">{POSTAL_ADDRESS}</p>
          <p className="text-sm text-ink-2">{SUPPORT_EMAIL}</p>
        </div>
        <div className="sm:text-right">
          <p className="font-display text-2xl font-bold tracking-tight text-ink">Tax invoice</p>
          <dl className="mt-2 space-y-0.5 text-sm">
            <Row label="Invoice no." value={<span className="tabular font-semibold">{p.invoiceNo ?? '—'}</span>} />
            <Row label="Date" value={formatDate(p.at)} />
            <Row label="Place of supply" value="Maharashtra (27)" />
          </dl>
          <div className="mt-3 sm:flex sm:justify-end">
            <PaymentStatusBadge status={p.status} />
          </div>
        </div>
      </header>

      <div className="grid gap-6 border-b border-line p-6 sm:grid-cols-2 sm:p-8">
        <div>
          <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Billed to</p>
          <p className="mt-1.5 font-semibold text-ink">{student?.name}</p>
          {student?.email && <p className="text-sm text-ink-2">{student.email}</p>}
          {student?.mobile && <p className="tabular text-sm text-ink-2">+91 {student.mobile}</p>}
          <p className="text-sm text-ink-2">
            Class {profile.classLevel} · {exam.name}
          </p>
        </div>
        <div>
          <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Paid by</p>
          <p className="mt-1.5 font-semibold text-ink">
            {p.payerName} <span className="font-normal text-ink-3">({p.payer === 'parent' ? 'parent' : 'student'})</span>
          </p>
          <p className="text-sm text-ink-2">{methodLabel(p)}</p>
          <p className="tabular text-sm text-ink-2">
            {formatDate(p.at)}, {formatTime(p.at)}
          </p>
          <p className="break-all text-caption text-ink-3">Razorpay ID: {p.razorpayId}</p>
        </div>
      </div>

      <div className="p-6 sm:p-8">
        <table className="w-full text-sm">
          <caption className="sr-only">Invoice lines</caption>
          <thead>
            <tr className="border-b border-line text-left text-caption font-semibold text-ink-3">
              <th scope="col" className="pb-2">
                Description
              </th>
              <th scope="col" className="pb-2 text-center">
                SAC
              </th>
              <th scope="col" className="pb-2 text-right">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line align-top">
              <td className="py-3 pr-3">
                <p className="font-semibold text-ink">{plan?.name ?? 'GurukulAI subscription'}</p>
                <p className="text-caption text-ink-3">
                  Personal study plan, weekly tests and progress reports for {exam.name}
                  {inv.validTill ? `, valid till ${formatDate(inv.validTill)}` : ''}
                </p>
              </td>
              <td className="tabular py-3 text-center text-ink-2">999293</td>
              <td className="tabular py-3 text-right text-ink">{exact(g.listPrice / 1.18)}</td>
            </tr>
          </tbody>
        </table>

        <dl className="ml-auto mt-4 max-w-sm space-y-1.5 text-sm">
          {g.discount > 0 && <Row wide label={`Coupon ${p.coupon ?? ''}`.trim()} value={<span className="text-success-text">− {exact(g.discount / 1.18)}</span>} />}
          <Row wide label="Taxable value" value={exact(g.taxable)} />
          <Row wide label="CGST 9%" value={exact(g.cgst)} />
          <Row wide label="SGST 9%" value={exact(g.sgst)} />
          <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2.5">
            <dt className="font-semibold text-ink">Total paid</dt>
            <dd className="tabular font-display text-xl font-bold text-ink">{money(g.total)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-right text-caption text-ink-3">{rupeesInWords(g.total)}</p>
        {p.status === 'refunded' && <p className="mt-3 rounded-xl bg-info-subtle px-3 py-2 text-sm text-info-text">This payment was refunded in full to the original payment method.</p>}
      </div>

      <footer className="border-t border-line bg-gray-50 px-6 py-4 text-caption text-ink-3 sm:px-8">
        This is a computer-generated invoice and does not need a signature. Prices include GST. For questions, write to {SUPPORT_EMAIL} with the invoice number.
      </footer>
    </article>
  )
}

function Row({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'flex items-baseline justify-between gap-4' : 'flex items-baseline gap-2 sm:justify-end'}>
      <dt className="text-ink-3">{label}</dt>
      <dd className="tabular text-ink">{value}</dd>
    </div>
  )
}

