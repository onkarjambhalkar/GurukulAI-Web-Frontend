import { Receipt, AlertTriangle, BadgeCheck, Bell, CalendarClock, ChartColumn, ClipboardList, CreditCard, Flag, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { NotificationType } from '@/data/types'

export const NOTIFICATION_ICON: Record<NotificationType, LucideIcon> = {
  plan_ready: Target,
  plan_review: ClipboardList,
  test_due: CalendarClock,
  result_out: ChartColumn,
  subscription_expiring: CreditCard,
  subscription_expired: AlertTriangle,
  parent_alert: BadgeCheck,
  flag: Flag,
  payment: Receipt,
  system: Bell,
}
