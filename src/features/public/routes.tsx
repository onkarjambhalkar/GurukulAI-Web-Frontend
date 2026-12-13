import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const LandingPage = lazy(() => import('./LandingPage'))
const PricingPage = lazy(() => import('./PricingPage'))
const ExamPage = lazy(() => import('./ExamPage'))
const ParentsPage = lazy(() => import('./ParentsPage'))
const AboutPage = lazy(() => import('./AboutPage'))
const ContactPage = lazy(() => import('./ContactPage'))
const LegalPage = lazy(() => import('./LegalPage'))

/** Public marketing pages, rendered inside PublicLayout. */
export const publicRoutes: RouteObject[] = [
  { path: '/', element: <LandingPage /> },
  { path: '/pricing', element: <PricingPage /> },
  { path: '/exams/:exam', element: <ExamPage /> },
  { path: '/parents', element: <ParentsPage /> },
  { path: '/about', element: <AboutPage /> },
  { path: '/contact', element: <ContactPage /> },
  { path: '/privacy', element: <LegalPage doc="privacy" /> },
  { path: '/terms', element: <LegalPage doc="terms" /> },
  { path: '/refunds', element: <LegalPage doc="refunds" /> },
]
