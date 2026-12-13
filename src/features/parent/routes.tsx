import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const OverviewPage = lazy(() => import('./OverviewPage'))
const ActivityPage = lazy(() => import('./ActivityPage'))
const ResultsPage = lazy(() => import('./ResultsPage'))
const ResultSummaryPage = lazy(() => import('./ResultSummaryPage'))
const PlanPage = lazy(() => import('./PlanPage'))
const SubscriptionPage = lazy(() => import('./SubscriptionPage'))
const ParentInvoicePage = lazy(() => import('./SubscriptionPage').then((m) => ({ default: m.ParentInvoicePage })))
const WeeklyReportPage = lazy(() => import('./WeeklyReportPage'))

export const parentRoutes: RouteObject[] = [
  { path: '/parent', element: <OverviewPage /> },
  { path: '/parent/activity', element: <ActivityPage /> },
  { path: '/parent/results', element: <ResultsPage /> },
  { path: '/parent/results/:id', element: <ResultSummaryPage /> },
  { path: '/parent/plan', element: <PlanPage /> },
  { path: '/parent/subscription', element: <SubscriptionPage /> },
  { path: '/parent/subscription/invoice/:paymentId', element: <ParentInvoicePage /> },
  { path: '/parent/reports/:week', element: <WeeklyReportPage /> },
]
