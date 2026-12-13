import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useCurrentUser, homePathFor } from '@/data/session'
import { useDb } from '@/data/db'
import type { Role } from '@/data/types'
import type { AdminRole } from '@/data/types'
import { AppShell } from './layouts/AppShell'
import { AdminShell } from './layouts/AdminShell'

const ONBOARDING_PATH: Record<string, string> = {
  exam: '/onboarding/exam',
  plan: '/onboarding/plan',
  checkout: '/checkout',
  syllabus: '/onboarding/syllabus',
}

/** Logged-in users of `role` only. Others go to login; the wrong role sees 403 (SH-12). */
export function RequireRole({ role, children, adminRoles }: { role: Role; children: ReactNode; adminRoles?: AdminRole[] }) {
  const user = useCurrentUser()
  const { pathname, search } = useLocation()
  const onboarding = useDb((d) => (user?.role === 'student' ? d.students.find((s) => s.userId === user.id)?.onboarding : undefined), [user?.id])
  if (!user) return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace state={{ from: pathname + search }} />
  if (user.role !== role) return <Navigate to="/403" replace />
  if (role === 'admin' && adminRoles && (!user.adminRole || !adminRoles.includes(user.adminRole))) return <Navigate to="/403" replace />
  if (role === 'student' && onboarding && onboarding !== 'done' && !pathname.startsWith('/onboarding') && pathname !== '/checkout') {
    return <Navigate to={ONBOARDING_PATH[onboarding]} replace />
  }
  return <>{children}</>
}

/** Any logged-in user; picks the shell for their role (notifications, settings, help). */
export function RoleShell() {
  const user = useCurrentUser()
  const { pathname } = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />
  if (user.role === 'admin') return <AdminShell />
  return <AppShell role={user.role} />
}

/** Login and register pages: a logged-in user goes straight home. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const user = useCurrentUser()
  if (user) return <Navigate to={homePathFor(user.role)} replace />
  return <>{children}</>
}
