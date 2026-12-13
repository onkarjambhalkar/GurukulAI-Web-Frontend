import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, BadgePercent, Check, IndianRupee, Pencil, Plus, ReceiptIndianRupee, Tag, Trash2, TrendingUp, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { useDb } from '@/data/db'
import type { ExamId, PricingPlan } from '@/data/types'
import { EXAM_META } from '@/data/types'
import type { Coupon } from '@/data/seed/admin-people'
import { Badge, type Tone } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { Field, Input, RadioCard } from '@/components/ui/field'
import { StatTile } from '@/components/ui/misc'
import { Drawer, Modal, Switch } from '@/components/ui/overlay'
import { formatDate, formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminHeader, ConfirmDialog, RowMenu, useAdmin } from '../parts'
import { addDays, startOfDay } from '../data'
import { activePlanFor, archivePlan, couponState, createPlan, deleteCoupon, editPlan, planStats, saveCoupon, setCouponActive, setPlanActive, validityText, type CouponState } from './business'

const EXAMS: ExamId[] = ['JEE', 'NEET', 'CET']
const COUPON_STATE: Record<CouponState, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  scheduled_off: { label: 'Off', tone: 'neutral' },
  ended: { label: 'Ended', tone: 'neutral' },
  used_up: { label: 'Used up', tone: 'warning' },
}

type PlanAction = { kind: 'on' | 'off' | 'archive' | 'restore'; plan: PricingPlan } | null

/** AD-16 Subscription plans: one plan per exam, its price and validity, and checkout coupons. */
export default function PricingPage() {
  usePageMeta({ title: 'Subscription plans', hideDesktopTitle: true })
  const { user } = useAdmin()
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<PricingPlan | 'new' | null>(null)
  const [action, setAction] = useState<PlanAction>(null)
  const [coupon, setCoupon] = useState<Coupon | 'new' | null>(null)
  const [removeCoupon, setRemoveCoupon] = useState<Coupon | null>(null)

  const data = useDb((d) => {
    const monthAgo = addDays(startOfDay(), -30)
    const paid = d.payments.filter((p) => p.status === 'success')
    const last30 = paid.filter((p) => new Date(p.at) >= monthAgo)
    return {
      plans: d.pricingPlans.map((p) => ({ plan: p, stats: planStats(d, p.id), replaces: p.active ? undefined : activePlanFor(d, p.exam)?.name })),
      coupons: d.coupons.map((c) => ({ coupon: c, ...couponState(d, c), saved: d.payments.filter((p) => p.coupon === c.code && p.status === 'success').reduce((t, p) => t + (p.discount ?? 0), 0) })),
      active: d.subscriptions.filter((s) => new Date(s.expiresAt) > new Date()).length,
      revenue30: last30.reduce((t, p) => t + p.amount, 0),
      sales30: last30.length,
      revenueAll: paid.reduce((t, p) => t + p.amount, 0),
      discounts: paid.reduce((t, p) => t + (p.discount ?? 0), 0),
      couponSales: paid.filter((p) => p.coupon).length,
      paidCount: paid.length,
    }
  })

  const visible = data.plans.filter((x) => showArchived || !x.plan.archived).sort((a, b) => EXAMS.indexOf(a.plan.exam) - EXAMS.indexOf(b.plan.exam) || Number(b.plan.active) - Number(a.plan.active) || Number(!!a.plan.archived) - Number(!!b.plan.archived))
  const archivedCount = data.plans.filter((x) => x.plan.archived).length
  const missing = EXAMS.filter((e) => !data.plans.some((x) => x.plan.exam === e && x.plan.active && !x.plan.archived))

  const confirmAction = () => {
    if (!action) return
    const { kind, plan } = action
    if (kind === 'on' || kind === 'off') setPlanActive(plan.id, kind === 'on', user.id)
    else archivePlan(plan.id, kind === 'archive', user.id)
    toast.success(
      kind === 'on' ? `${plan.name} is now shown at checkout` : kind === 'off' ? `${plan.name} is hidden from checkout` : kind === 'archive' ? `${plan.name} archived` : `${plan.name} restored`,
      kind === 'restore' ? { description: 'It is off. Turn it on to show it at checkout.' } : undefined,
    )
    setAction(null)
  }

  const couponColumns: Column<(typeof data.coupons)[number]>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (r) => r.coupon.code,
      cell: (r) => (
        <div>
          <p className="font-mono text-sm font-semibold tracking-wide text-ink">{r.coupon.code}</p>
          <p className="text-caption text-ink-3">{r.coupon.label}</p>
        </div>
      ),
    },
    { key: 'pct', header: 'Discount', align: 'right', sortValue: (r) => r.coupon.pct, cell: (r) => <span className="tabular font-semibold">{r.coupon.pct}%</span> },
    {
      key: 'uses',
      header: 'Used',
      align: 'right',
      sortValue: (r) => r.uses,
      cell: (r) => (
        <span className="tabular whitespace-nowrap text-sm">
          {r.uses}
          {r.coupon.maxUses != null && <span className="text-ink-3"> / {r.coupon.maxUses}</span>}
        </span>
      ),
    },
    { key: 'saved', header: 'Given away', align: 'right', sortValue: (r) => r.saved, cell: (r) => <span className="tabular text-sm text-ink-2">{formatINR(r.saved)}</span> },
    {
      key: 'until',
      header: 'Valid until',
      sortValue: (r) => r.coupon.validUntil ?? '9999',
      cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{r.coupon.validUntil ? formatDate(r.coupon.validUntil) : 'No end date'}</span>,
    },
    {
      key: 'state',
      header: 'Status',
      sortValue: (r) => r.state,
      cell: (r) => (
        <Badge tone={COUPON_STATE[r.state].tone} dot>
          {COUPON_STATE[r.state].label}
        </Badge>
      ),
    },
    {
      key: 'on',
      header: 'At checkout',
      cell: (r) =>
        r.state === 'ended' || r.state === 'used_up' ? (
          <span className="text-sm text-ink-3">—</span>
        ) : (
        <span onClick={(e) => e.stopPropagation()} className="inline-flex">
          <Switch
            checked={r.coupon.active}
            onCheckedChange={(v) => {
              setCouponActive(r.coupon.code, v, user.id)
              toast.success(v ? `${r.coupon.code} works at checkout again` : `${r.coupon.code} is turned off`)
            }}
            label={<span className="sr-only">{r.coupon.code} accepted at checkout</span>}
          />
        </span>
      ),
    },
    {
      key: 'menu',
      header: <span className="sr-only">Actions</span>,
      className: 'w-12',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'Edit coupon', icon: <Pencil />, onSelect: () => setCoupon(r.coupon) },
            { label: 'Delete coupon', icon: <Trash2 />, danger: true, disabled: r.uses > 0, onSelect: () => setRemoveCoupon(r.coupon), separatorBefore: true },
          ]}
        />
      ),
    },
  ]

  return (
    <div className="space-y-8">
      <AdminHeader
        title="Subscription plans"
        subtitle="One plan per exam is shown at checkout. Prices include 18% GST. Changing a price affects new purchases and renewals only; students keep what they paid for."
        actions={
          <Button leftIcon={<Plus />} onClick={() => setEditing('new')}>
            Create plan
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Active subscriptions" value={data.active} icon={<Users />} delta="Across all plans" />
        <StatTile label="Revenue, last 30 days" value={formatINR(data.revenue30)} icon={<TrendingUp />} delta={`${data.sales30} payments`} />
        <StatTile label="Revenue, all time" value={formatINR(data.revenueAll)} icon={<IndianRupee />} delta={`${data.paidCount} successful payments`} to="/admin/payments" />
        <StatTile label="Coupon discounts" value={formatINR(data.discounts)} icon={<BadgePercent />} delta={`${data.couponSales} of ${data.paidCount} sales used a coupon`} />
      </div>

      <section aria-labelledby="plans-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="plans-title" className="t-h3 text-ink">
              Plans
            </h2>
            <p className="text-sm text-ink-3">Students see the plan for their exam on the pricing page and at checkout.</p>
          </div>
          {archivedCount > 0 && <Switch checked={showArchived} onCheckedChange={setShowArchived} label={`Show archived (${archivedCount})`} />}
        </div>
        {missing.length > 0 && (
          <Banner tone="danger" title={`No plan on sale for ${missing.map((e) => EXAM_META[e].name).join(', ')}`} className="mb-4">
            Students preparing for {missing.length === 1 ? 'this exam' : 'these exams'} cannot buy or renew. Turn a plan on or create one.
          </Banner>
        )}
        <div className="grid gap-4 lg:grid-cols-3">
          {visible.map(({ plan, stats, replaces }) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              stats={stats}
              onEdit={() => setEditing(plan)}
              onToggle={(on) => (on && !replaces ? (setPlanActive(plan.id, true, user.id), toast.success(`${plan.name} is now shown at checkout`)) : setAction({ kind: on ? 'on' : 'off', plan }))}
              onArchive={() => setAction({ kind: plan.archived ? 'restore' : 'archive', plan })}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="coupons-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="coupons-title" className="t-h3 text-ink">
              Coupons
            </h2>
            <p className="text-sm text-ink-3">Codes students and parents can enter at checkout. A coupon that has been used cannot be deleted; turn it off instead.</p>
          </div>
          <Button variant="secondary" leftIcon={<Tag />} onClick={() => setCoupon('new')}>
            New coupon
          </Button>
        </div>
        <DataTable
          caption="Coupons"
          columns={couponColumns}
          rows={data.coupons}
          rowKey={(r) => r.coupon.code}
          onRowClick={(r) => setCoupon(r.coupon)}
          empty={<EmptyState compact icon={<Tag />} title="No coupons yet" body="Create one to offer a discount at checkout." />}
        />
      </section>

      <PlanDrawer value={editing} onClose={() => setEditing(null)} adminId={user.id} />
      <CouponModal value={coupon} existing={data.coupons.map((c) => c.coupon.code)} onClose={() => setCoupon(null)} adminId={user.id} />

      <ConfirmDialog
        open={!!action}
        onOpenChange={(o) => !o && setAction(null)}
        title={
          !action
            ? ''
            : action.kind === 'on'
              ? `Show ${action.plan.name} at checkout?`
              : action.kind === 'off'
                ? `Hide ${action.plan.name} from checkout?`
                : action.kind === 'archive'
                  ? `Archive ${action.plan.name}?`
                  : `Restore ${action.plan.name}?`
        }
        body={
          !action
            ? ''
            : action.kind === 'on'
              ? `It replaces ${data.plans.find((x) => x.plan.id === action.plan.id)?.replaces} for ${EXAM_META[action.plan.exam].name}. Students who already paid keep their access.`
              : action.kind === 'off'
                ? `${EXAM_META[action.plan.exam].name} students will not be able to buy or renew until another plan is on. Current subscribers keep their access.`
                : action.kind === 'archive'
                  ? `It moves out of this list${action.plan.active ? ' and stops being sold' : ''}. ${data.plans.find((x) => x.plan.id === action.plan.id)?.stats.subscribers ?? 0} current subscribers keep their access until it ends.`
                  : 'It comes back to this list, turned off.'
        }
        confirmLabel={!action ? '' : action.kind === 'on' ? 'Show at checkout' : action.kind === 'off' ? 'Hide from checkout' : action.kind === 'archive' ? 'Archive plan' : 'Restore plan'}
        danger={action?.kind === 'off' || action?.kind === 'archive'}
        onConfirm={confirmAction}
      />
      <ConfirmDialog
        open={!!removeCoupon}
        onOpenChange={(o) => !o && setRemoveCoupon(null)}
        title={removeCoupon ? `Delete ${removeCoupon.code}?` : ''}
        body="Nobody has used it yet. The code stops working right away."
        confirmLabel="Delete coupon"
        danger
        onConfirm={() => {
          if (!removeCoupon) return
          deleteCoupon(removeCoupon.code, user.id)
          toast.success(`${removeCoupon.code} deleted`)
          setRemoveCoupon(null)
        }}
      />
    </div>
  )
}

function PlanCard({ plan, stats, onEdit, onToggle, onArchive }: { plan: PricingPlan; stats: ReturnType<typeof planStats>; onEdit: () => void; onToggle: (on: boolean) => void; onArchive: () => void }) {
  return (
    <Card className={cn('flex flex-col', plan.active && 'border-primary-200 ring-1 ring-primary-600/10', plan.archived && 'bg-gray-50/70')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary">{plan.exam}</Badge>
            {plan.archived ? (
              <Badge tone="neutral" icon={<Archive aria-hidden />}>
                Archived
              </Badge>
            ) : plan.active ? (
              <Badge tone="success" icon={<Check aria-hidden />}>
                On sale
              </Badge>
            ) : (
              <Badge tone="neutral">Off</Badge>
            )}
          </div>
          <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-ink">{plan.name}</h3>
        </div>
        <RowMenu
          label={`Actions for ${plan.name}`}
          actions={[
            { label: 'Edit plan', icon: <Pencil />, onSelect: onEdit, disabled: plan.archived },
            plan.archived ? { label: 'Restore plan', icon: <ArchiveRestore />, onSelect: onArchive } : { label: 'Archive plan', icon: <Archive />, onSelect: onArchive, danger: true, separatorBefore: true },
          ]}
        />
      </div>

      <p className="mt-4 flex items-baseline gap-1.5">
        <span className="tabular font-display text-[32px] font-semibold leading-none tracking-tight text-ink">{formatINR(plan.price)}</span>
        <span className="text-sm text-ink-3">incl. GST</span>
      </p>
      <p className="mt-1 text-sm text-ink-2">{validityText(plan)}</p>

      <ul className="mt-4 flex-1 space-y-2 text-sm text-ink-2">
        {plan.includes.map((x) => (
          <li key={x} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>{x}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-3 text-center">
        <div>
          <dt className="text-caption text-ink-3">Subscribers</dt>
          <dd className="tabular mt-0.5 font-semibold text-ink">{stats.subscribers}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-3">End in 30 days</dt>
          <dd className="tabular mt-0.5 font-semibold text-ink">{stats.endingSoon}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-3">Revenue</dt>
          <dd className="tabular mt-0.5 font-semibold text-ink">{formatINR(stats.revenue)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
        {plan.archived ? (
          <p className="text-caption text-ink-3">Archived {plan.updatedAt ? formatDate(plan.updatedAt) : ''}</p>
        ) : (
          <Switch checked={plan.active} onCheckedChange={onToggle} label="Shown at checkout" />
        )}
        {!plan.archived && (
          <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ plan editor */

interface PlanDraft {
  exam: ExamId
  name: string
  price: string
  validity: PricingPlan['validity']
  examDate: string
  includes: string[]
  active: boolean
}

const toDraft = (p: PricingPlan | 'new'): PlanDraft =>
  p === 'new'
    ? { exam: 'JEE', name: '', price: '', validity: 'one_year', examDate: '', includes: [''], active: false }
    : { exam: p.exam, name: p.name, price: String(p.price), validity: p.validity, examDate: p.examDate ? p.examDate.slice(0, 10) : '', includes: [...p.includes], active: p.active }

function PlanDrawer({ value, onClose, adminId }: { value: PricingPlan | 'new' | null; onClose: () => void; adminId: string }) {
  const [draft, setDraft] = useState<PlanDraft | null>(null)
  const [tried, setTried] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [priceCheck, setPriceCheck] = useState(false)
  const current = useDb((d) => (draft ? activePlanFor(d, draft.exam) : undefined), [draft?.exam])

  useEffect(() => {
    setDraft(value ? toDraft(value) : null)
    setTried(false)
  }, [value])

  if (!value) return <Drawer open={false} onOpenChange={() => {}} title="" />
  const isNew = value === 'new'
  const base = toDraft(value)
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(base)
  const set = <K extends keyof PlanDraft>(k: K, v: PlanDraft[K]) => setDraft((x) => (x ? { ...x, [k]: v } : x))
  const price = Number(draft?.price)
  const items = draft?.includes.map((x) => x.trim()).filter(Boolean) ?? []
  const errors = {
    name: !draft?.name.trim() ? 'Enter a plan name students will see.' : undefined,
    price: !draft?.price ? 'Enter the price.' : !Number.isInteger(price) || price < 99 || price > 99999 ? 'Enter a whole number of rupees from 99 to 99,999.' : undefined,
    examDate: draft?.validity === 'exam_date' && (!draft.examDate || new Date(draft.examDate) <= new Date()) ? 'Pick the exam date. It must be in the future.' : undefined,
    includes: !items.length ? 'Add at least one thing the plan unlocks.' : undefined,
  }
  const invalid = Object.values(errors).some(Boolean)
  const replaces = draft?.active && current && (isNew || current.id !== (value as PricingPlan).id) ? current : undefined

  const build = (): PricingPlan => ({
    id: isNew ? '' : (value as PricingPlan).id,
    exam: draft!.exam,
    name: draft!.name.trim(),
    price,
    validity: draft!.validity,
    examDate: draft!.validity === 'exam_date' ? new Date(`${draft!.examDate}T23:59:00`).toISOString() : undefined,
    includes: items,
    active: draft!.active,
  })

  const submit = () => {
    setTried(true)
    if (invalid || !draft) return
    if (!isNew && price !== (value as PricingPlan).price) return setPriceCheck(true)
    finish()
  }
  const finish = () => {
    const plan = build()
    if (isNew) createPlan(plan, adminId)
    else editPlan(value as PricingPlan, { ...(value as PricingPlan), ...plan, id: (value as PricingPlan).id }, adminId)
    toast.success(isNew ? `${plan.name} created` : `${plan.name} saved`, { description: plan.active ? 'It is shown at checkout.' : 'It is off. Turn it on when you are ready to sell it.' })
    setPriceCheck(false)
    onClose()
  }
  const tryClose = () => (dirty ? setDiscard(true) : onClose())

  return (
    <>
      <Drawer
        open={!!value}
        onOpenChange={(o) => !o && tryClose()}
        title={isNew ? 'Create plan' : 'Edit plan'}
        description={isNew ? 'A plan unlocks the full course for one exam.' : `Last changed ${(value as PricingPlan).updatedAt ? formatDate((value as PricingPlan).updatedAt!) : ''}`}
        width="lg"
        footer={
          <>
            <Button variant="secondary" onClick={tryClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={!isNew && !dirty}>
              {isNew ? 'Create plan' : 'Save changes'}
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-5">
            {tried && invalid && (
              <Banner tone="danger" title="Fix the fields marked below">
                The plan was not saved.
              </Banner>
            )}
            <Field label="Exam" hint={isNew ? undefined : 'A plan stays with its exam. Create a new plan for another exam.'}>
              {(id, desc) => (
                <div role="radiogroup" aria-describedby={desc} id={id} className="grid grid-cols-3 gap-2">
                  {EXAMS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      role="radio"
                      aria-checked={draft.exam === e}
                      disabled={!isNew}
                      onClick={() => set('exam', e)}
                      className={cn(
                        'h-11 rounded-button border text-sm font-semibold transition-colors disabled:cursor-not-allowed',
                        draft.exam === e ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-line-strong text-ink-2 hover:border-gray-400 disabled:opacity-50',
                      )}
                    >
                      {EXAM_META[e].name}
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <Field label="Plan name" required error={tried ? errors.name : undefined} hint="Shown on the pricing page, at checkout and on invoices.">
              {(id, desc, inv) => <Input id={id} aria-describedby={desc} invalid={inv} value={draft.name} maxLength={60} placeholder="JEE Main · Full year" onChange={(e) => set('name', e.target.value)} />}
            </Field>
            <Field label="Price" required error={tried ? errors.price : undefined} hint="In rupees, including 18% GST.">
              {(id, desc, inv) => (
                <Input
                  id={id}
                  aria-describedby={desc}
                  invalid={inv}
                  inputMode="numeric"
                  leading={<IndianRupee className="size-4" aria-hidden />}
                  value={draft.price}
                  onChange={(e) => set('price', e.target.value.replace(/[^\d]/g, ''))}
                  className="max-w-[220px]"
                />
              )}
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-ink">Access lasts</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <RadioCard name="validity" title="1 year" description="From the day of payment. A renewal adds a year." checked={draft.validity === 'one_year'} onChange={() => set('validity', 'one_year')} />
                <RadioCard name="validity" title="Until the exam" description="Ends on the exam date, whenever they buy." checked={draft.validity === 'exam_date'} onChange={() => set('validity', 'exam_date')} />
              </div>
              {draft.validity === 'exam_date' && (
                <Field label="Exam date" required error={tried ? errors.examDate : undefined} className="mt-3">
                  {(id, desc, inv) => <Input id={id} type="date" aria-describedby={desc} invalid={inv} value={draft.examDate} onChange={(e) => set('examDate', e.target.value)} className="max-w-[220px]" />}
                </Field>
              )}
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-ink">What it unlocks</legend>
              <ul className="space-y-2">
                {draft.includes.map((x, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Input aria-label={`Item ${i + 1}`} value={x} onChange={(e) => set('includes', draft.includes.map((y, j) => (j === i ? e.target.value : y)))} placeholder="Weekly tests in the real exam pattern" />
                    <IconButton label={`Remove item ${i + 1}`} size="sm" onClick={() => set('includes', draft.includes.filter((_, j) => j !== i))} disabled={draft.includes.length === 1}>
                      <X />
                    </IconButton>
                  </li>
                ))}
              </ul>
              {tried && errors.includes && <p className="mt-1.5 text-sm text-danger-text">{errors.includes}</p>}
              <Button size="sm" variant="ghost" leftIcon={<Plus />} className="mt-2" onClick={() => set('includes', [...draft.includes, ''])} disabled={draft.includes.length >= 8}>
                Add item
              </Button>
            </fieldset>
            <div className="border-t border-line pt-5">
              <Switch checked={draft.active} onCheckedChange={(v) => set('active', v)} label="Show at checkout" description="Only one plan per exam can be on sale." />
              {replaces && (
                <Banner tone="warning" className="mt-3" title={`This replaces ${replaces.name}`}>
                  {replaces.name} will be turned off when you save. Its subscribers keep their access.
                </Banner>
              )}
            </div>
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard your changes?"
        body="The plan changes you made are not saved."
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          setDiscard(false)
          onClose()
        }}
      />
      <ConfirmDialog
        open={priceCheck}
        onOpenChange={setPriceCheck}
        title={`Change the price to ${formatINR(price || 0)}?`}
        body={`It was ${formatINR((value as PricingPlan).price ?? 0)}. New purchases and renewals use the new price from now on. Students who already paid keep their access and are not charged again.`}
        confirmLabel="Change price"
        onConfirm={finish}
      />
    </>
  )
}

/* ------------------------------------------------------------------ coupon editor */

function CouponModal({ value, existing, onClose, adminId }: { value: Coupon | 'new' | null; existing: string[]; onClose: () => void; adminId: string }) {
  const { user } = useAdmin()
  const isNew = value === 'new'
  const [code, setCode] = useState('')
  const [pct, setPct] = useState('')
  const [label, setLabel] = useState('')
  const [until, setUntil] = useState('')
  const [max, setMax] = useState('')
  const [active, setActive] = useState(true)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!value) return
    const c = value === 'new' ? null : value
    setCode(c?.code ?? '')
    setPct(c ? String(c.pct) : '')
    setLabel(c?.label ?? '')
    setUntil(c?.validUntil ? c.validUntil.slice(0, 10) : '')
    setMax(c?.maxUses != null ? String(c.maxUses) : '')
    setActive(c?.active ?? true)
    setTried(false)
  }, [value])

  const n = Number(pct)
  const errors = {
    code: !/^[A-Z0-9]{4,16}$/.test(code) ? 'Use 4 to 16 capital letters or numbers, no spaces.' : isNew && existing.includes(code) ? 'This code already exists.' : undefined,
    pct: !Number.isInteger(n) || n < 1 || n > 90 ? 'Enter a whole number from 1 to 90.' : undefined,
    until: until && new Date(`${until}T23:59:00`) < new Date() ? 'Pick today or a later date.' : undefined,
    max: max && (!Number.isInteger(Number(max)) || Number(max) < 1) ? 'Enter a whole number, or leave it empty for no limit.' : undefined,
  }
  const invalid = Object.values(errors).some(Boolean)

  const save = () => {
    setTried(true)
    if (invalid) return
    const prev = value && value !== 'new' ? value : null
    saveCoupon(
      {
        code,
        pct: n,
        label: label.trim() || `${n}% off`,
        active,
        validUntil: until ? new Date(`${until}T23:59:00`).toISOString() : undefined,
        maxUses: max ? Number(max) : undefined,
        createdAt: prev?.createdAt ?? new Date().toISOString(),
        createdBy: prev?.createdBy ?? user.name,
      },
      adminId,
      isNew,
    )
    toast.success(isNew ? `${code} created` : `${code} saved`, { description: active ? 'It works at checkout now.' : 'It is off until you turn it on.' })
    onClose()
  }

  return (
    <Modal
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? 'New coupon' : `Edit ${code}`}
      description="Buyers enter the code at checkout. The discount comes off the plan price."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} leftIcon={<ReceiptIndianRupee />}>
            {isNew ? 'Create coupon' : 'Save coupon'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required error={tried ? errors.code : undefined} hint={isNew ? 'Capital letters and numbers.' : 'The code cannot change.'}>
          {(id, desc, inv) => <Input id={id} aria-describedby={desc} invalid={inv} value={code} disabled={!isNew} maxLength={16} className="font-mono uppercase" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="SUMMER20" />}
        </Field>
        <Field label="Discount" required error={tried ? errors.pct : undefined} hint="Percent off the price.">
          {(id, desc, inv) => <Input id={id} aria-describedby={desc} invalid={inv} inputMode="numeric" value={pct} trailing={<span className="text-sm text-ink-3">%</span>} onChange={(e) => setPct(e.target.value.replace(/[^\d]/g, ''))} />}
        </Field>
        <Field label="Label at checkout" hint={`Shown next to the price. Default: "${pct || 'x'}% off".`} className="sm:col-span-2">
          {(id, desc) => <Input id={id} aria-describedby={desc} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder={`${pct || 'x'}% off`} />}
        </Field>
        <Field label="Valid until" error={tried ? errors.until : undefined} hint="Leave empty for no end date.">
          {(id, desc, inv) => <Input id={id} type="date" aria-describedby={desc} invalid={inv} value={until} onChange={(e) => setUntil(e.target.value)} />}
        </Field>
        <Field label="Most uses" error={tried ? errors.max : undefined} hint="Leave empty for no limit.">
          {(id, desc, inv) => <Input id={id} aria-describedby={desc} invalid={inv} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d]/g, ''))} />}
        </Field>
        <div className="sm:col-span-2">
          <Switch checked={active} onCheckedChange={setActive} label="Works at checkout" />
        </div>
      </div>
    </Modal>
  )
}
