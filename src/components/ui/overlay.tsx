import type { ReactNode } from 'react'
import { Dialog as D, DropdownMenu as DM, Popover as PO, Tabs as TB, Switch as SW, Tooltip as TT } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ Modal */

export interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** On phones the modal slides up as a bottom sheet. */
  sheetOnMobile?: boolean
  hideClose?: boolean
}

export function Modal({ open, onOpenChange, title, description, children, footer, size = 'md', sheetOnMobile = true, hideClose }: ModalProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy-950/50 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <D.Content
          className={cn(
            'fixed z-50 flex max-h-[92dvh] w-full flex-col bg-card shadow-modal outline-none data-[state=open]:animate-slide-up',
            sheetOnMobile
              ? 'inset-x-0 bottom-0 rounded-t-3xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl'
              : 'left-1/2 top-1/2 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl',
            size === 'sm' && 'sm:max-w-md',
            size === 'md' && 'sm:max-w-lg',
            size === 'lg' && 'sm:max-w-2xl',
          )}
        >
          {sheetOnMobile && <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-gray-200 sm:hidden" aria-hidden />}
          <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-4 sm:px-6 sm:pt-6">
            <div className="min-w-0">
              <D.Title className="t-h3 text-ink">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-ink-2">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</D.Description>
              )}
            </div>
            {!hideClose && (
              <D.Close className="-mr-2 -mt-1 flex size-10 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-gray-100 hover:text-ink" aria-label="Close">
                <X className="size-5" />
              </D.Close>
            )}
          </div>
          {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2 sm:px-6">{children}</div>}
          {footer && <div className="flex flex-col-reverse gap-2 px-5 pb-5 pt-4 sm:flex-row sm:justify-end sm:px-6 sm:pb-6">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/* ------------------------------------------------------------------ Drawer */

export interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  width?: 'md' | 'lg' | 'xl'
  side?: 'right' | 'left'
}

/** Side drawer: admin tables edit in a drawer so the list stays in view (spec: admin table patterns). */
export function Drawer({ open, onOpenChange, title, description, children, footer, width = 'md', side = 'right' }: DrawerProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy-950/40 data-[state=open]:animate-fade-in" />
        <D.Content
          className={cn(
            'fixed inset-y-0 z-50 flex w-full flex-col bg-card shadow-modal outline-none',
            side === 'right' ? 'right-0 data-[state=open]:animate-slide-in-right' : 'left-0',
            width === 'md' && 'max-w-md',
            width === 'lg' && 'max-w-xl',
            width === 'xl' && 'max-w-3xl',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <D.Title className="t-h3 text-ink">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-ink-3">{description}</D.Description> : <D.Description className="sr-only">Panel</D.Description>}
            </div>
            <D.Close className="-mr-2 flex size-10 items-center justify-center rounded-full text-ink-3 hover:bg-gray-100 hover:text-ink" aria-label="Close">
              <X className="size-5" />
            </D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/* ------------------------------------------------------------------ Menu */

export const Menu = DM.Root
export const MenuTrigger = DM.Trigger

export function MenuContent({ children, align = 'end', className }: { children: ReactNode; align?: 'start' | 'end' | 'center'; className?: string }) {
  return (
    <DM.Portal>
      <DM.Content
        align={align}
        sideOffset={6}
        className={cn('z-50 min-w-52 rounded-2xl border border-line bg-card p-1.5 shadow-dropdown data-[state=open]:animate-fade-in', className)}
      >
        {children}
      </DM.Content>
    </DM.Portal>
  )
}

export function MenuItem({ children, onSelect, danger, icon, disabled }: { children: ReactNode; onSelect?: () => void; danger?: boolean; icon?: ReactNode; disabled?: boolean }) {
  return (
    <DM.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        'flex h-10 cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 text-sm font-medium outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-gray-100 data-[disabled]:opacity-50 [&_svg]:size-[18px]',
        danger ? 'text-danger-text data-[highlighted]:bg-danger-subtle' : 'text-ink',
      )}
    >
      {icon && <span className={cn('shrink-0', danger ? 'text-danger' : 'text-ink-3')}>{icon}</span>}
      {children}
    </DM.Item>
  )
}

export function MenuSeparator() {
  return <DM.Separator className="my-1 h-px bg-line" />
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <DM.Label className="px-3 pb-1 pt-2 text-caption font-semibold uppercase tracking-wide text-ink-3">{children}</DM.Label>
}

/* ------------------------------------------------------------------ Popover */

export const Popover = PO.Root
export const PopoverTrigger = PO.Trigger

export function PopoverContent({ children, className, align = 'end' }: { children: ReactNode; className?: string; align?: 'start' | 'center' | 'end' }) {
  return (
    <PO.Portal>
      <PO.Content
        align={align}
        sideOffset={8}
        className={cn('z-50 rounded-2xl border border-line bg-card shadow-dropdown outline-none data-[state=open]:animate-fade-in', className)}
      >
        {children}
      </PO.Content>
    </PO.Portal>
  )
}

/* ------------------------------------------------------------------ Tabs */

export const Tabs = TB.Root

export function TabsList({ children, className, variant = 'underline' }: { children: ReactNode; className?: string; variant?: 'underline' | 'pill' }) {
  return (
    <TB.List
      className={cn(
        'scrollbar-none flex overflow-x-auto',
        variant === 'underline' ? 'gap-1 border-b border-line' : 'inline-flex gap-1 rounded-xl bg-gray-100 p-1',
        className,
      )}
    >
      {children}
    </TB.List>
  )
}

export function TabsTrigger({ value, children, variant = 'underline', count }: { value: string; children: ReactNode; variant?: 'underline' | 'pill'; count?: number }) {
  return (
    <TB.Trigger
      value={value}
      className={cn(
        'inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold transition-colors',
        variant === 'underline'
          ? '-mb-px h-11 border-b-2 border-transparent px-3 text-ink-3 hover:text-ink data-[state=active]:border-primary-600 data-[state=active]:text-primary-700'
          : 'h-9 rounded-lg px-3.5 text-ink-2 hover:text-ink data-[state=active]:bg-card data-[state=active]:text-ink data-[state=active]:shadow-card',
      )}
    >
      {children}
      {count !== undefined && <span className="rounded-full bg-gray-100 px-1.5 text-caption text-ink-2">{count}</span>}
    </TB.Trigger>
  )
}

export function TabsContent({ value, children, className }: { value: string; children: ReactNode; className?: string }) {
  return (
    <TB.Content value={value} className={cn('outline-none', className)}>
      {children}
    </TB.Content>
  )
}

/* ------------------------------------------------------------------ Switch */

export function Switch({ checked, onCheckedChange, label, description, disabled, id }: { checked: boolean; onCheckedChange: (v: boolean) => void; label?: ReactNode; description?: ReactNode; disabled?: boolean; id?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block font-medium text-ink">{label}</span>}
          {description && <span className="block text-sm text-ink-3">{description}</span>}
        </span>
      )}
      <SW.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="relative h-7 w-12 shrink-0 rounded-full bg-gray-300 transition-colors data-[state=checked]:bg-primary-600 disabled:opacity-50"
      >
        <SW.Thumb className="block size-6 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
      </SW.Root>
    </label>
  )
}

/* ------------------------------------------------------------------ Tooltip */

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <TT.Provider delayDuration={250}>
      <TT.Root>
        <TT.Trigger asChild>{children}</TT.Trigger>
        <TT.Portal>
          <TT.Content sideOffset={6} className="z-50 max-w-xs rounded-lg bg-navy-950 px-2.5 py-1.5 text-caption text-white shadow-dropdown">
            {content}
          </TT.Content>
        </TT.Portal>
      </TT.Root>
    </TT.Provider>
  )
}
