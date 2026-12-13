import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlertTriangle, CalendarPlus, CheckCircle2, Clock3, Copy, ExternalLink, Hourglass, IndianRupee, ReceiptIndianRupee, RefreshCw, Undo2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { Payment, SubscriptionInfo } from '@/data/types'
import { subscriptionOf } from '@/data/services/students'
import { SubscriptionBadge } from '@/components/common/status'
import { Badge, type Tone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { Avatar, ChipGroup, StatTile } from '@/components/ui/misc'
import { Drawer } from '@/components/ui/overlay'
import { formatDate, formatINR, formatTime } from '@/lib/format'
import { cn, initialsOf, sleep } from '@/lib/utils'
import { addDays, startOfDay } from '../data'
import { AdminHeader, ExportButton, Fact, FilterSelect, RowMenu, exportCsv, useAdmin } from '../parts'
import { ExtendModal } from './shared'
import { confirmPending } from './business'

const STATUS: Record<Payment['status'], { label: string; tone: Tone; icon: ReactNode }> = {
  success: { label: 'Success', tone: 'success', icon: <CheckCircle2 aria-hidden /> },
  failed: { label: 'Failed', tone: 'danger', icon: <XCircle aria-hidden /> },
  pending: { label: 'Pending', tone: 'warning', icon: <Hourglass aria-hidden /> },
  refunded: { label: 'Refunded', tone: 'neutral', icon: <Undo2 aria-hidden /> },
}

type StatusView = 'all' | Payment['status']
type Range = 'all' | '7' | '30' | '90' | 'year'

interface Row extends Payment {
  studentName: string
  planName: string
  sub: SubscriptionInfo
}

const copy = (text: string, what: string) => {
  void navigator.clipboard?.writeText(text)
  toast.success(`${what} copied`)
}

/** AD-17 Payments: every Razorpay payment, subscriptions ending in the next 7 days, manual extension. */
export default function PaymentsPage() {
  usePageMeta({ title: 'Payments', hideDesktopTitle: true })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const openId = params.get('id')
  const [status, setStatus] = useState<StatusView>('all')
  const [plan, setPlan] = useState('all')
  const [method, setMethod] = useState<'all' | Payment['method']>('all')
  const [range, setRange] = useState<Range>('all')
  const [q, setQ] = useState('')
  const [extend, setExtend] = useState<string | null>(null)

  const data = useDb((d) => {
    const plans = new Map(d.pricingPlans.map((p) => [p.id, p.name]))
    const rows: Row[] = d.payments.map((p) => ({ ...p, studentName: d.users.find((u) => u.id === p.studentId)?.name ?? '', planName: plans.get(p.planId) ?? p.planId, sub: subscriptionOf(d, p.studentId) }))
    const now = Date.now()
    const expiring = d.subscriptions
      .map((s) => ({ s, info: subscriptionOf(d, s.studentId), name: d.users.find((u) => u.id === s.studentId)?.name ?? '', active: d.users.find((u) => u.id === s.studentId)?.status === 'active' }))
      .filter((x) => x.active && new Date(x.s.expiresAt).getTime() > now - 3 * 86400000 && new Date(x.s.expiresAt).getTime() < now + 7 * 86400000)
      .sort((a, b) => a.s.expiresAt.localeCompare(b.s.expiresAt))
    return { rows, plans: [...d.pricingPlans].map((p) => ({ id: p.id, name: p.name })), expiring }
  })

  const since = useMemo(() => {
    const t = startOfDay()
    if (range === '7') return addDays(t, -6)
    if (range === '30') return addDays(t, -29)
    if (range === '90') return addDays(t, -89)
    if (range === 'year') return new Date(t.getFullYear(), t.getMonth() >= 3 ? 3 : -9, 1)
    return null
  }, [range])

  const s = q.trim().toLowerCase()
  const base = data.rows
    .filter((r) => !since || new Date(r.at) >= since)
    .filter((r) => plan === 'all' || r.planId === plan)
    .filter((r) => method === 'all' || r.method === method)
    .filter((r) => !s || r.studentName.toLowerCase().includes(s) || r.payerName.toLowerCase().includes(s) || r.razorpayId.toLowerCase().includes(s) || r.invoiceNo?.toLowerCase().includes(s))
  const rows = base.filter((r) => status === 'all' || r.status === status)
  const count = (v: StatusView) => base.filter((r) => v === 'all' || r.status === v).length

  // KPIs: this month and the last 30 days, independent of the filters
  const monthStart = new Date(startOfDay().getFullYear(), startOfDay().getMonth(), 1)
  const d30 = addDays(startOfDay(), -29)
  const month = data.rows.filter((r) => r.status === 'success' && new Date(r.at) >= monthStart)
  const failed30 = data.rows.filter((r) => r.status === 'failed' && new Date(r.at) >= d30)
  const recovered = failed30.filter((f) => data.rows.some((r) => r.studentId === f.studentId && r.status === 'success' && r.at > f.at))
  const pending = data.rows.filter((r) => r.status === 'pending')
  const refunded = data.rows.filter((r) => r.status === 'refunded')
  const open = data.rows.find((r) => r.id === openId) ?? null
  const setOpen = (id: string | null) => {
    const p = new URLSearchParams(params)
    if (id) p.set('id', id)
    else p.delete('id')
    setParams(p, { replace: true })
  }

  const columns: Column<Row>[] = [
    {
      key: 'at',
      header: 'Date',
      sortValue: (r) => r.at,
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className="font-medium text-ink">{formatDate(r.at)}</p>
          <p className="text-caption text-ink-3">{formatTime(r.at)}</p>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      sortValue: (r) => r.studentName,
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.studentName}</p>
          <p className="truncate text-caption text-ink-3">{r.payer === 'parent' ? `Paid by parent · ${r.payerName}` : 'Paid by student'}</p>
        </div>
      ),
    },
    { key: 'plan', header: 'Plan', sortValue: (r) => r.planName, cell: (r) => <span className="whitespace-nowrap text-sm">{r.planName}</span> },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (r) => r.amount,
      cell: (r) => (
        <div className="whitespace-nowrap">
          <p className={cn('tabular font-semibold', r.status === 'success' ? 'text-ink' : 'text-ink-3', r.status === 'refunded' && 'line-through')}>{formatINR(r.amount)}</p>
          {r.coupon && <p className="text-caption text-ink-3">{r.coupon}</p>}
        </div>
      ),
    },
    { key: 'method', header: 'Method', sortValue: (r) => r.method, cell: (r) => <span className="text-sm">{r.method}</span> },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      cell: (r) => (
        <Badge tone={STATUS[r.status].tone} icon={STATUS[r.status].icon}>
          {STATUS[r.status].label}
        </Badge>
      ),
    },
    {
      key: 'rzp',
      header: 'Razorpay ID',
      cell: (r) => <span className="font-mono text-caption text-ink-2">{r.razorpayId}</span>,
    },
    { key: 'invoice', header: 'Invoice', optional: true, cell: (r) => <span className="font-mono text-caption text-ink-2">{r.invoiceNo ?? '—'}</span> },
    {
      key: 'menu',
      header: <span className="sr-only">Actions</span>,
      className: 'w-12',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'View details', icon: <ReceiptIndianRupee />, onSelect: () => setOpen(r.id) },
            { label: 'Copy payment ID', icon: <Copy />, onSelect: () => copy(r.razorpayId, 'Payment ID') },
            { label: 'Extend subscription', icon: <CalendarPlus />, onSelect: () => setExtend(r.studentId), separatorBefore: true },
            { label: 'Open student', icon: <ExternalLink />, onSelect: () => navigate(`/admin/students/${r.studentId}?tab=subscription`) },
          ]}
        />
      ),
    },
  ]

  const exportRows = () =>
    exportCsv(
      `payments${range === 'all' ? '' : `-${range}`}`,
      rows.map((r) => ({
        Date: new Date(r.at).toLocaleString('en-IN'),
        Student: r.studentName,
        'Paid by': r.payer === 'parent' ? `Parent (${r.payerName})` : 'Student',
        Plan: r.planName,
        Amount: r.amount,
        Coupon: r.coupon ?? '',
        Discount: r.discount ?? 0,
        Method: r.method,
        Status: STATUS[r.status].label,
        'Razorpay ID': r.razorpayId,
        Invoice: r.invoiceNo ?? '',
      })),
    )

  return (
    <div className="space-y-6">
      <AdminHeader title="Payments" subtitle="Every Razorpay payment from students and parents. Extend access by hand when a payment went through but access did not, or as a goodwill gesture." actions={<ExportButton onClick={exportRows} disabled={!rows.length} />} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label={`Collected in ${monthStart.toLocaleDateString('en-IN', { month: 'long' })}`} value={formatINR(month.reduce((t, r) => t + r.amount, 0))} icon={<IndianRupee />} delta={`${month.length} successful ${month.length === 1 ? 'payment' : 'payments'}`} />
        <StatTile label="Failed, last 30 days" value={failed30.length} icon={<XCircle />} delta={failed30.length ? `${recovered.length} paid later` : 'None'} />
        <StatTile label="Pending" value={pending.length} icon={<Clock3 />} delta={pending.length ? 'Waiting for the bank' : 'Nothing waiting'} />
        <StatTile label="Refunded" value={formatINR(refunded.reduce((t, r) => t + r.amount, 0))} icon={<Undo2 />} delta={`${refunded.length} ${refunded.length === 1 ? 'refund' : 'refunds'} in all`} />
      </div>

      <Card>
        <CardHeader title="Ending in the next 7 days" subtitle="Students get reminders 7 days and 1 day before. Extend access by hand if needed." />
        {data.expiring.length ? (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {data.expiring.map((x) => {
              const ended = new Date(x.s.expiresAt) < new Date()
              const soon = !ended && (x.info.daysLeft ?? 99) <= 3
              return (
                <li key={x.s.studentId} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  <Avatar initials={initialsOf(x.name)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/admin/students/${x.s.studentId}?tab=subscription`} className="block truncate text-sm font-semibold text-ink hover:text-primary-700 hover:underline">
                      {x.name}
                    </Link>
                    <p className={cn('truncate text-caption', ended ? 'text-danger-text' : soon ? 'text-warning-text' : 'text-ink-3')}>
                      {ended ? `Ended ${formatDate(x.s.expiresAt, { day: 'numeric', month: 'short' })}` : `Ends ${formatDate(x.s.expiresAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${x.info.daysLeft === 1 ? 'tomorrow' : `in ${x.info.daysLeft} days`}`}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" leftIcon={<CalendarPlus />} onClick={() => setExtend(x.s.studentId)}>
                    Extend
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyState compact icon={<CheckCircle2 />} title="Nothing ends this week" body="No subscription ends in the next 7 days." />
        )}
      </Card>

      <DataTable
        caption="Payments"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setOpen(r.id)}
        toolbar={
          <div className="flex flex-col gap-3">
            <ChipGroup
              label="Payment status"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All', count: count('all') },
                { value: 'success', label: 'Success', count: count('success') },
                { value: 'failed', label: 'Failed', count: count('failed') },
                { value: 'pending', label: 'Pending', count: count('pending') },
                { value: 'refunded', label: 'Refunded', count: count('refunded') },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput size="sm" className="w-72" placeholder="Search student, payer, payment ID or invoice" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search payments" />
              <FilterSelect
                label="Date"
                value={range}
                onChange={setRange}
                options={[
                  { value: 'all', label: 'All time' },
                  { value: '7', label: 'Last 7 days' },
                  { value: '30', label: 'Last 30 days' },
                  { value: '90', label: 'Last 90 days' },
                  { value: 'year', label: 'This financial year' },
                ]}
              />
              <FilterSelect label="Plan" value={plan} onChange={setPlan} options={[{ value: 'all', label: 'All plans' }, ...data.plans.map((p) => ({ value: p.id, label: p.name }))]} />
              <FilterSelect
                label="Method"
                value={method}
                onChange={setMethod}
                options={[
                  { value: 'all', label: 'Any method' },
                  { value: 'UPI', label: 'UPI' },
                  { value: 'Card', label: 'Card' },
                  { value: 'Netbanking', label: 'Netbanking' },
                ]}
              />
            </div>
          </div>
        }
        empty={<EmptyState compact icon={<ReceiptIndianRupee />} title="No payments match" body="Try another date range, status or search." />}
      />

      <PaymentDrawer payment={open} onClose={() => setOpen(null)} onExtend={(id) => setExtend(id)} />
      {extend && <ExtendModal studentId={extend} onClose={() => setExtend(null)} />}
    </div>
  )
}

function PaymentDrawer({ payment: p, onClose, onExtend }: { payment: Row | null; onClose: () => void; onExtend: (studentId: string) => void }) {
  const { user } = useAdmin()
  const [checking, setChecking] = useState(false)
  const check = async () => {
    if (!p) return
    setChecking(true)
    await sleep(1300)
    const until = confirmPending(p.id, user.id)
    setChecking(false)
    if (until) toast.success('Razorpay confirmed the payment', { description: `${p.studentName.split(' ')[0]}'s access runs until ${formatDate(until)}. Invoice sent.` })
  }
  const gst = p ? Math.round((p.amount * 18) / 118) : 0
  return (
    <Drawer
      open={!!p}
      onOpenChange={(o) => !o && onClose()}
      title="Payment details"
      description={p ? `${formatDate(p.at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} at ${formatTime(p.at)}` : undefined}
      width="lg"
      footer={
        p && (
          <>
            <Button variant="secondary" leftIcon={<CalendarPlus />} onClick={() => onExtend(p.studentId)}>
              Extend subscription
            </Button>
            {p.status === 'pending' && (
              <Button leftIcon={<RefreshCw />} loading={checking} onClick={check}>
                Check with Razorpay
              </Button>
            )}
          </>
        )
      }
    >
      {p && (
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className={cn('tabular font-display text-[32px] font-semibold leading-none tracking-tight', p.status === 'success' ? 'text-ink' : 'text-ink-3')}>{formatINR(p.amount)}</p>
              <p className="mt-1.5 text-sm text-ink-3">{p.planName}</p>
            </div>
            <Badge tone={STATUS[p.status].tone} icon={STATUS[p.status].icon}>
              {STATUS[p.status].label}
            </Badge>
          </div>

          {p.status === 'failed' && (
            <Banner tone="danger" title="The payment did not go through" icon={<AlertTriangle />}>
              {p.methodDetail ?? 'The bank declined it.'} No money was taken. {p.payer === 'parent' ? 'The parent' : 'The student'} can try again from the app.
            </Banner>
          )}
          {p.status === 'pending' && (
            <Banner tone="warning" title="Waiting for the bank to confirm">
              Razorpay usually confirms within 30 minutes. If money left the account but nothing changed, check the status now. Access starts as soon as it is confirmed.
            </Banner>
          )}
          {p.status === 'refunded' && (
            <Banner tone="info" title="This payment was refunded">
              The money went back to the original {p.method === 'UPI' ? 'UPI account' : p.method === 'Card' ? 'card' : 'bank account'}. Access for this payment was removed.
            </Banner>
          )}

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <Fact
              label="Student"
              value={
                <Link to={`/admin/students/${p.studentId}?tab=subscription`} className="font-semibold text-primary-700 hover:underline">
                  {p.studentName}
                </Link>
              }
            />
            <Fact label="Paid by" value={p.payer === 'parent' ? `Parent · ${p.payerName}` : 'Student'} />
            <Fact label="Method" value={`${p.method}${p.methodDetail && p.status !== 'failed' ? ` · ${p.methodDetail}` : ''}`} />
            <Fact label="Coupon" value={p.coupon ? `${p.coupon} · ${formatINR(p.discount ?? 0)} off` : 'None'} />
            {p.status === 'success' && <Fact label="GST included (18%)" value={formatINR(gst)} />}
            {p.status === 'success' && <Fact label="Invoice" value={<span className="font-mono">{p.invoiceNo ?? '—'}</span>} />}
            <Fact
              label="Razorpay payment ID"
              className="col-span-2"
              value={
                <span className="inline-flex items-center gap-2">
                  <span className="font-mono">{p.razorpayId}</span>
                  <button type="button" onClick={() => copy(p.razorpayId, 'Payment ID')} className="rounded-md p-1 text-ink-3 hover:bg-gray-100 hover:text-ink" aria-label="Copy payment ID">
                    <Copy className="size-4" />
                  </button>
                </span>
              }
            />
          </dl>

          <section aria-labelledby="pd-sub" className="rounded-xl border border-line p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 id="pd-sub" className="text-sm font-semibold text-ink">
                {p.studentName.split(' ')[0]}'s subscription now
              </h3>
              <SubscriptionBadge status={p.sub.status} daysLeft={p.sub.daysLeft} />
            </div>
            <p className="mt-1.5 text-sm text-ink-2">
              {p.sub.expiresAt ? `${new Date(p.sub.expiresAt) < new Date() ? 'Ended' : 'Runs until'} ${formatDate(p.sub.expiresAt, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'No plan yet'}
              {p.sub.planName ? ` · ${p.sub.planName}` : ''}
            </p>
          </section>
        </div>
      )}
    </Drawer>
  )
}
