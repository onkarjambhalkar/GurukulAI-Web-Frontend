import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const LoginPage = lazy(() => import('./LoginPage'))
const RegisterPage = lazy(() => import('./RegisterPage'))
const VerifyPage = lazy(() => import('./VerifyPage'))
const ForgotPasswordPage = lazy(() => import('./ForgotPasswordPage'))
const InvitePage = lazy(() => import('./InvitePage'))
const AdminLoginPage = lazy(() => import('./AdminLoginPage'))

export const authRoutes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/verify', element: <VerifyPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/invite/:token', element: <InvitePage /> },
]

export const adminAuthRoutes: RouteObject[] = [{ path: '/admin/login', element: <AdminLoginPage /> }]
