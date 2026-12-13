import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const PlanPage = lazy(() => import('./PlanPage'))
const ProgressPage = lazy(() => import('./ProgressPage'))
const BillingPage = lazy(() => import('./BillingPage'))
const InvoicePage = lazy(() => import('./InvoicePage'))

export const journeyRoutes: RouteObject[] = [
  { path: '/plan', element: <PlanPage /> },
  { path: '/progress', element: <ProgressPage /> },
  { path: '/billing', element: <BillingPage /> },
  { path: '/billing/invoice/:paymentId', element: <InvoicePage /> },
]
