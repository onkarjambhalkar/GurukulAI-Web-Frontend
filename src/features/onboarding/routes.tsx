import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const ExamPage = lazy(() => import('./ExamPage'))
const PlanPage = lazy(() => import('./PlanPage'))
const CheckoutPage = lazy(() => import('./CheckoutPage'))
const SyllabusPage = lazy(() => import('./SyllabusPage'))

export const onboardingRoutes: RouteObject[] = [
  { path: '/onboarding/exam', element: <ExamPage /> },
  { path: '/onboarding/plan', element: <PlanPage /> },
  { path: '/checkout', element: <CheckoutPage /> },
  { path: '/onboarding/syllabus', element: <SyllabusPage /> },
]
