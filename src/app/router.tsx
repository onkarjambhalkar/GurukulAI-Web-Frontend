import { useEffect, useRef } from 'react'
import { createBrowserRouter, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { RequireRole, RoleShell, GuestOnly } from './guards'
import { AppShell } from './layouts/AppShell'
import { AdminShell } from './layouts/AdminShell'
import { PublicLayout } from './layouts/PublicLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { OnboardingLayout } from './layouts/OnboardingLayout'
import { SessionExpiry } from './SessionExpiry'
import { ForbiddenPage, MaintenancePage, NotFoundPage, OfflineBanner, RouteErrorPage, ServerErrorPage } from '@/features/system/SystemPages'

import { publicRoutes } from '@/features/public/routes'
import { authRoutes, adminAuthRoutes } from '@/features/auth/routes'
import { onboardingRoutes } from '@/features/onboarding/routes'
import { sharedRoutes } from '@/features/shared/routes'
import { homeRoutes } from '@/features/student/home/routes'
import { learnRoutes } from '@/features/student/learn/routes'
import { testsRoutes, testsFullscreenRoutes } from '@/features/student/tests/routes'
import { journeyRoutes } from '@/features/student/journey/routes'
import { parentRoutes } from '@/features/parent/routes'
import { adminReviewRoutes } from '@/features/admin/review/routes'
import { adminContentRoutes } from '@/features/admin/content/routes'
import { adminPeopleRoutes } from '@/features/admin/people/routes'

/** Moves keyboard and screen-reader focus to the page after each navigation. */
function RouteFocus() {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const main = document.getElementById('main')
    if (main) {
      main.setAttribute('tabindex', '-1')
      main.focus({ preventScroll: true })
    }
  }, [pathname])
  return null
}

function Root() {
  return (
    <>
      <OfflineBanner />
      <RouteFocus />
      <ScrollRestoration />
      <Outlet />
      <SessionExpiry />
      <Toaster
        position="top-center"
        closeButton
        toastOptions={{
          classNames: {
            toast: '!rounded-2xl !border-line !shadow-dropdown !font-sans',
            title: '!font-semibold !text-ink',
            description: '!text-ink-2',
          },
        }}
      />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteErrorPage />,
    children: [
      { element: <PublicLayout />, children: publicRoutes },
      {
        element: (
          <GuestOnly>
            <AuthLayout />
          </GuestOnly>
        ),
        children: [...authRoutes, ...adminAuthRoutes],
      },
      {
        element: (
          <RequireRole role="student">
            <OnboardingLayout />
          </RequireRole>
        ),
        children: onboardingRoutes,
      },
      {
        element: (
          <RequireRole role="student">
            <AppShell role="student" />
          </RequireRole>
        ),
        children: [...homeRoutes, ...learnRoutes, ...testsRoutes, ...journeyRoutes],
      },
      {
        element: (
          <RequireRole role="student">
            <Outlet />
          </RequireRole>
        ),
        children: testsFullscreenRoutes,
      },
      {
        element: (
          <RequireRole role="parent">
            <AppShell role="parent" />
          </RequireRole>
        ),
        children: parentRoutes,
      },
      {
        element: (
          <RequireRole role="admin">
            <AdminShell />
          </RequireRole>
        ),
        children: [...adminReviewRoutes, ...adminContentRoutes, ...adminPeopleRoutes],
      },
      { element: <RoleShell />, children: sharedRoutes },
      { path: '/403', element: <ForbiddenPage /> },
      { path: '/500', element: <ServerErrorPage /> },
      { path: '/maintenance', element: <MaintenancePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
