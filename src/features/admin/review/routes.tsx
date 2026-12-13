import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const DashboardPage = lazy(() => import('./DashboardPage'))
const ExamPatternsPage = lazy(() => import('./ExamPatternsPage'))
const FlagsPage = lazy(() => import('./FlagsPage'))
const PlansPage = lazy(() => import('./PlansPage'))
const PlanDetailPage = lazy(() => import('./PlanDetailPage'))

export const adminReviewRoutes: RouteObject[] = [
  { path: '/admin', element: <DashboardPage /> },
  { path: '/admin/exams', element: <ExamPatternsPage /> },
  { path: '/admin/flags', element: <FlagsPage /> },
  { path: '/admin/plans', element: <PlansPage /> },
  { path: '/admin/plans/:id', element: <PlanDetailPage /> },
]
