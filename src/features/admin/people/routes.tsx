import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const StudentsPage = lazy(() => import('./StudentsPage'))
const StudentDetailPage = lazy(() => import('./StudentDetailPage'))
const WeeklyTestsPage = lazy(() => import('./WeeklyTestsPage'))
const ParentsPage = lazy(() => import('./ParentsPage'))
const PricingPage = lazy(() => import('./PricingPage'))
const PaymentsPage = lazy(() => import('./PaymentsPage'))
const ReportsPage = lazy(() => import('./ReportsPage'))
const ActivityLogPage = lazy(() => import('./ActivityLogPage'))
const TeamPage = lazy(() => import('./TeamPage'))
const SystemSettingsPage = lazy(() => import('./SystemSettingsPage'))

export const adminPeopleRoutes: RouteObject[] = [
  { path: '/admin/weekly-tests', element: <WeeklyTestsPage /> },
  { path: '/admin/students', element: <StudentsPage /> },
  { path: '/admin/students/:id', element: <StudentDetailPage /> },
  { path: '/admin/parents', element: <ParentsPage /> },
  { path: '/admin/pricing', element: <PricingPage /> },
  { path: '/admin/payments', element: <PaymentsPage /> },
  { path: '/admin/reports', element: <ReportsPage /> },
  { path: '/admin/activity', element: <ActivityLogPage /> },
  { path: '/admin/team', element: <TeamPage /> },
  { path: '/admin/settings', element: <SystemSettingsPage /> },
]
