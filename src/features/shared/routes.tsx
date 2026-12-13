import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const NotificationsPage = lazy(() => import('./NotificationsPage'))
const SettingsPage = lazy(() => import('./SettingsPage'))
const HelpPage = lazy(() => import('./HelpPage'))

/** Pages every logged-in role uses; RoleShell picks AppShell or AdminShell. */
export const sharedRoutes: RouteObject[] = [
  { path: '/notifications', element: <NotificationsPage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '/help', element: <HelpPage /> },
]
