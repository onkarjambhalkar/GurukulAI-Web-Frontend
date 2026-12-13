import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BookOpen,
  BookOpenCheck,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Database,
  Flag,
  GraduationCap,
  History,
  House,
  IndianRupee,
  Layers,
  LayoutDashboard,
  ListChecks,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  Users,
  CalendarCheck,
  Gauge,
} from 'lucide-react'
import type { AdminRole } from '@/data/types'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Match only the exact path (for index routes like /admin). */
  end?: boolean
  badgeKey?: 'plansWaiting' | 'flags'
}

export const STUDENT_NAV: NavItem[] = [
  { label: 'Home', to: '/home', icon: House },
  { label: 'Learn', to: '/learn', icon: BookOpen },
  { label: 'Tests', to: '/tests', icon: ClipboardCheck },
  { label: 'My plan', to: '/plan', icon: Target },
  { label: 'Progress', to: '/progress', icon: ChartColumn },
]

export const PARENT_NAV: NavItem[] = [
  { label: 'Overview', to: '/parent', icon: House, end: true },
  { label: 'Activity', to: '/parent/activity', icon: Activity },
  { label: 'Results', to: '/parent/results', icon: ChartColumn },
  { label: 'Plan', to: '/parent/plan', icon: Target },
  { label: 'Subscription', to: '/parent/subscription', icon: CreditCard },
]

export interface NavGroup {
  label: string
  items: (NavItem & { roles?: AdminRole[] })[]
}

const ALL: AdminRole[] = ['super_admin', 'content_manager', 'mentor']
const CONTENT: AdminRole[] = ['super_admin', 'content_manager']
const SUPER: AdminRole[] = ['super_admin']
/** Plan review and students: super admins see everyone, mentors see their assigned students (spec AD-20). */
const REVIEW: AdminRole[] = ['super_admin', 'mentor']

/** Admin sidebar groups (spec: Overview · Curriculum · Content · Learners · Business · Insights · System). */
export const ADMIN_NAV: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true, roles: ALL }] },
  {
    label: 'Curriculum',
    items: [
      { label: 'Syllabus', to: '/admin/syllabus', icon: Layers, roles: CONTENT },
      { label: 'Exam patterns', to: '/admin/exams', icon: ListChecks, roles: CONTENT },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Content library', to: '/admin/content', icon: BookOpenCheck, roles: CONTENT },
      { label: 'Question bank', to: '/admin/questions', icon: Database, roles: CONTENT },
      { label: 'AI studio', to: '/admin/ai', icon: Sparkles, roles: CONTENT },
      { label: 'Flagged items', to: '/admin/flags', icon: Flag, roles: CONTENT, badgeKey: 'flags' },
    ],
  },
  {
    label: 'Learners',
    items: [
      { label: 'Plan review', to: '/admin/plans', icon: ClipboardList, roles: REVIEW, badgeKey: 'plansWaiting' },
      { label: 'Weekly tests', to: '/admin/weekly-tests', icon: CalendarCheck, roles: SUPER },
      { label: 'Students', to: '/admin/students', icon: GraduationCap, roles: REVIEW },
      { label: 'Parents', to: '/admin/parents', icon: Users, roles: SUPER },
    ],
  },
  {
    label: 'Business',
    items: [
      { label: 'Subscription plans', to: '/admin/pricing', icon: IndianRupee, roles: SUPER },
      { label: 'Payments', to: '/admin/payments', icon: CreditCard, roles: SUPER },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Reports', to: '/admin/reports', icon: Gauge, roles: SUPER },
      { label: 'Activity log', to: '/admin/activity', icon: History, roles: SUPER },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Team and roles', to: '/admin/team', icon: ShieldCheck, roles: SUPER },
      { label: 'Settings', to: '/admin/settings', icon: Settings, roles: SUPER },
    ],
  },
]

/** Whether an admin with this role may open `pathname`. Each page is open to the roles its sidebar item lists (spec AD-20). */
export function adminCanOpen(role: AdminRole, pathname: string) {
  const page = ADMIN_NAV.flatMap((g) => g.items)
    .filter((i) => (i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(i.to + '/')))
    .sort((a, b) => b.to.length - a.to.length)[0]
  return !page?.roles || page.roles.includes(role)
}

export const ADMIN_ROLE_LABEL: Record<AdminRole, string> = { super_admin: 'Super admin', content_manager: 'Content manager', mentor: 'Mentor' }

export { UserCheck }
