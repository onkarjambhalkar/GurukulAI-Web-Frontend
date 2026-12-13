import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const TestsPage = lazy(() => import('./TestsPage'))
const TestStartPage = lazy(() => import('./TestStartPage'))
const TestPlayerPage = lazy(() => import('./TestPlayerPage'))
const TestResultPage = lazy(() => import('./TestResultPage'))
const TestReviewPage = lazy(() => import('./TestReviewPage'))
const MilestonePage = lazy(() => import('./MilestonePage'))

export const testsRoutes: RouteObject[] = [
  { path: '/tests', element: <TestsPage /> },
  { path: '/tests/:id/start', element: <TestStartPage /> },
  { path: '/tests/:id/result', element: <TestResultPage /> },
  { path: '/tests/:id/review', element: <TestReviewPage /> },
]

/** Full-screen routes without the app shell. */
export const testsFullscreenRoutes: RouteObject[] = [
  { path: '/tests/:id/attempt', element: <TestPlayerPage /> },
  { path: '/milestone/:planId', element: <MilestonePage /> },
]
