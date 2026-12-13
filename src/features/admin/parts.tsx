import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { AlertTriangle, ChevronDown, Download, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, type Tone } from '@/components/ui/badge'
import { Modal, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/overlay'
import { Breadcrumb } from '@/components/ui/misc'
import { useUser } from '@/data/session'
import type { AdminRole, Difficulty, Question, Verification } from '@/data/types'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ who is signed in */

export function useAdmin() {
  const user = useUser()
  const role: AdminRole = user.adminRole ?? 'mentor'
  return {
    user,
    role,
    isSuper: role === 'super_admin',
    isMentor: role === 'mentor',
    canContent: role === 'super_admin' || role === 'content_manager',
  }
}

/* ------------------------------------------------------------------ page header */

export function AdminHeader({ title, subtitle, actions, crumbs, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { label: ReactNode; to?: string }[]; className?: string }) {
  return (
    <div className={cn('mb-6', className)}>
      {crumbs && <Breadcrumb items={crumbs} className="mb-2" />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="t-h1 text-ink">{title}</h1>
          {subtitle && <p className="mt-1 max-w-3xl text-ink-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ confirm */

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: ReactNode
  body?: ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  children?: ReactNode
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={body}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm()
              onOpenChange(false)
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  )
}

/* ------------------------------------------------------------------ leaving with unsaved changes */

/** Ask before leaving a page (in-app or closing the tab) while `dirty` is true. */
export function useUnsavedChanges(dirty: boolean) {
  const skip = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !skip.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])
  const prompt = (
    <Modal
      open={blocker.state === 'blocked'}
      onOpenChange={(o) => !o && blocker.state === 'blocked' && blocker.reset()}
      title="Leave without saving?"
      description="You have changes that are not saved. If you leave now they will be lost."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => blocker.state === 'blocked' && blocker.reset()}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={() => blocker.state === 'blocked' && blocker.proceed()}>
            Leave and discard
          </Button>
        </>
      }
    />
  )
  /** Call before navigating away on purpose (after saving). */
  const allowLeave = () => {
    skip.current = true
  }
  return { prompt, allowLeave }
}

/* ------------------------------------------------------------------ table helpers */

export function FilterSelect<T extends string>({ label, value, onChange, options, className }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  const active = value !== options[0]?.value
  return (
    <div className={cn('relative inline-flex', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn(
          'h-9 max-w-64 cursor-pointer appearance-none truncate rounded-[10px] border bg-card pl-3 pr-9 text-sm font-medium text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary-600/30',
          active ? 'border-primary-300 bg-primary-50 font-semibold text-primary-800' : 'border-line-strong hover:border-gray-400',
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className={cn('pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2', active ? 'text-primary-700' : 'text-ink-3')} aria-hidden />
    </div>
  )
}

export interface RowAction {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  separatorBefore?: boolean
}

export function RowMenu({ actions, label = 'Row actions' }: { actions: RowAction[]; label?: string }) {
  return (
    <span onClick={(e) => e.stopPropagation()} className="inline-flex">
      <Menu>
        <MenuTrigger className="flex size-9 items-center justify-center rounded-full text-ink-3 hover:bg-gray-100 hover:text-ink" aria-label={label}>
          <MoreHorizontal className="size-5" />
        </MenuTrigger>
        <MenuContent>
          {actions.map((a) => (
            <span key={a.label}>
              {a.separatorBefore && <MenuSeparator />}
              <MenuItem icon={a.icon} onSelect={a.onSelect} danger={a.danger} disabled={a.disabled}>
                {a.label}
              </MenuItem>
            </span>
          ))}
        </MenuContent>
      </Menu>
    </span>
  )
}

/** Download rows as a CSV file. */
export function exportCsv(filename: string, rows: Record<string, string | number | null | undefined>[]) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ExportButton({ onClick, label = 'Export CSV', disabled }: { onClick: () => void; label?: string; disabled?: boolean }) {
  return (
    <Button variant="secondary" size="sm" leftIcon={<Download />} onClick={onClick} disabled={disabled}>
      {label}
    </Button>
  )
}

/* ------------------------------------------------------------------ badges */

export const DIFFICULTY: Record<Difficulty, { label: string; tone: Tone }> = {
  easy: { label: 'Easy', tone: 'success' },
  medium: { label: 'Medium', tone: 'warning' },
  hard: { label: 'Hard', tone: 'danger' },
}

export function DifficultyBadge({ value }: { value: Difficulty }) {
  return <Badge tone={DIFFICULTY[value].tone}>{DIFFICULTY[value].label}</Badge>
}

export const VERIFICATION: Record<Verification, { label: string; short: string; tone: Tone }> = {
  sympy: { label: 'SymPy verified', short: 'SymPy', tone: 'success' },
  agreement: { label: '3-sample agreement', short: 'Agreement', tone: 'info' },
  unverified: { label: 'Unverified', short: 'Unverified', tone: 'warning' },
  failed: { label: 'Check failed', short: 'Failed', tone: 'danger' },
}

export function VerificationBadge({ value, short }: { value: Verification; short?: boolean }) {
  const v = VERIFICATION[value]
  return (
    <Badge tone={v.tone} icon={value === 'unverified' || value === 'failed' ? <AlertTriangle aria-hidden /> : undefined} title={value === 'unverified' ? 'Unverified questions never reach students' : undefined}>
      {short ? v.short : v.label}
    </Badge>
  )
}

export const SOURCE_LABEL: Record<Question['source'], string> = { template: 'Template', llm: 'LLM', manual: 'Manual' }

/** "3 h", "2 d": how long something has been waiting. */
export function waited(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (min < 60) return `${min} min`
  const h = Math.round(min / 60)
  if (h < 48) return `${h} h`
  return `${Math.floor(h / 24)} d`
}

/** Small key/value fact block used across admin detail panes. */
export function Fact({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-caption font-semibold uppercase tracking-wide text-ink-3">{label}</dt>
      <dd className="mt-1 text-ink">{value}</dd>
    </div>
  )
}

/** Simple local "dirty" tracker for a form object. */
export function useDraft<T>(initial: T) {
  const [base, setBase] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const dirty = JSON.stringify(base) !== JSON.stringify(draft)
  return { draft, setDraft, dirty, reset: (v: T = base) => (setBase(v), setDraft(v)), markSaved: () => setBase(draft) }
}
