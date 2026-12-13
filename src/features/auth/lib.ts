import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { db, type DB } from '@/data/db'
import { session } from '@/data/session'
import { OTP, type DBUser, type OtpRow } from '@/data/seed/core'
import type { AdminRole, ClassLevel, ExamId, Role, StudyGroup } from '@/data/types'
import { adminCanOpen } from '@/app/nav'

/* ------------------------------------------------------------------ validation */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const digits = (v: string) => v.replace(/\D/g, '')

/** Last 10 digits of an Indian mobile number. */
export const mobile10 = (v: string) => digits(v).slice(-10)

export function isMobile(v: string) {
  return /^[6-9]\d{9}$/.test(mobile10(v)) && digits(v).length >= 10
}

export function isEmail(v: string) {
  return EMAIL_RE.test(v.trim())
}

export function mobileError(v: string, label = 'mobile number') {
  const d = digits(v)
  if (!d) return `Enter your ${label}.`
  if (d.length !== 10) return 'Enter a 10-digit mobile number.'
  if (!/^[6-9]/.test(d)) return 'Indian mobile numbers start with 6, 7, 8 or 9.'
  return undefined
}

export function emailError(v: string, label = 'email address') {
  if (!v.trim()) return `Enter your ${label}.`
  if (!isEmail(v)) return 'Enter an email address like name@example.com.'
  return undefined
}

export const PASSWORD_RULES: { id: string; label: string; test: (p: string) => boolean }[] = [
  { id: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'case', label: 'An uppercase and a lowercase letter', test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { id: 'num', label: 'A number', test: (p) => /\d/.test(p) },
  { id: 'sym', label: 'A symbol, like @ # or !', test: (p) => /[^A-Za-z0-9]/.test(p) },
]

export function passwordError(p: string) {
  if (!p) return 'Create a password.'
  const missing = PASSWORD_RULES.filter((r) => !r.test(p))
  if (missing.length) return `Your password needs ${missing.map((r) => r.label.toLowerCase()).join(', ')}.`
  return undefined
}

/** 0 = empty, 1 weak, 2 fair, 3 good, 4 strong. */
export function passwordStrength(p: string): 0 | 1 | 2 | 3 | 4 {
  if (!p) return 0
  const met = PASSWORD_RULES.filter((r) => r.test(p)).length
  if (met === 4) return p.length >= 12 ? 4 : 3
  if (met >= 2 && p.length >= 8) return 2
  return 1
}

/* ------------------------------------------------------------------ users */

/** Find a user by email or mobile number. */
export function findUser(d: DB, identifier: string): DBUser | undefined {
  const v = identifier.trim()
  if (!v) return undefined
  if (v.includes('@')) return d.users.find((u) => u.email?.toLowerCase() === v.toLowerCase())
  const m = mobile10(v)
  if (m.length !== 10) return undefined
  return d.users.find((u) => u.mobile && mobile10(u.mobile) === m)
}

/* ------------------------------------------------------------------ wrong-password counter */

const FAILS_KEY = 'gk.loginFails'
export const MAX_TRIES = 5

function readFails(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FAILS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Count one wrong password. Locks the account (status 'locked') on the fifth. Returns the tries left. */
export function recordFailure(userId: string): number {
  const f = readFails()
  const n = (f[userId] ?? 0) + 1
  if (n >= MAX_TRIES) {
    delete f[userId]
    localStorage.setItem(FAILS_KEY, JSON.stringify(f))
    db.update((d) => {
      const u = d.users.find((x) => x.id === userId)
      if (u) u.status = 'locked'
    })
    return 0
  }
  f[userId] = n
  localStorage.setItem(FAILS_KEY, JSON.stringify(f))
  return MAX_TRIES - n
}

export function clearFailures(userId: string) {
  const f = readFails()
  if (userId in f) {
    delete f[userId]
    localStorage.setItem(FAILS_KEY, JSON.stringify(f))
  }
}

/* ------------------------------------------------------------------ OTP */

export const OTP_TTL_MIN = 10
export const RESEND_SEC = 30
/** Typing this code shows the expired state (test aid; never shown on screen). */
export const EXPIRED_CODE = '000000'

/** Create (or replace) the OTP for `key`. The code is always the fixed test code. */
export function sendOtp(key: string, purpose: OtpRow['purpose']) {
  db.update((d) => {
    d.otps = d.otps.filter((o) => o.key !== key)
    d.otps.push({ key, code: OTP, purpose, tries: 0, expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000).toISOString() })
  })
}

export type OtpCheck = { ok: true } | { ok: false; reason: 'wrong' | 'expired' | 'too_many' | 'missing'; triesLeft?: number }

/** Check a typed code against the OTP for `key`; counts wrong tries (5 per code). */
export function checkOtp(key: string, code: string): OtpCheck {
  return db.update((d): OtpCheck => {
    const row = d.otps.find((o) => o.key === key)
    if (!row) return { ok: false, reason: 'missing' }
    if (row.tries >= MAX_TRIES) return { ok: false, reason: 'too_many' }
    if (code === EXPIRED_CODE || new Date(row.expiresAt).getTime() < Date.now()) return { ok: false, reason: 'expired' }
    if (code !== row.code) {
      row.tries++
      if (row.tries >= MAX_TRIES) return { ok: false, reason: 'too_many' }
      return { ok: false, reason: 'wrong', triesLeft: MAX_TRIES - row.tries }
    }
    d.otps = d.otps.filter((o) => o.key !== key)
    return { ok: true }
  })
}

export function otpMessage(r: Exclude<OtpCheck, { ok: true }>) {
  switch (r.reason) {
    case 'wrong':
      return `That code is not right. Check the SMS and try again${r.triesLeft != null && r.triesLeft <= 3 ? ` (${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left)` : ''}.`
    case 'expired':
      return 'This code has expired. Codes work for 10 minutes. Send a new code.'
    case 'too_many':
      return 'Too many wrong codes. For your safety, send a new code to try again.'
    case 'missing':
      return 'This code is no longer valid. Send a new code.'
  }
}

/** Seconds left on a resend timer that restarts whenever `restartKey` changes. */
export function useCountdown(seconds: number, restartKey: unknown) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    setLeft(seconds)
    const t = window.setInterval(() => setLeft((s) => (s <= 1 ? (window.clearInterval(t), 0) : s - 1)), 1000)
    return () => window.clearInterval(t)
  }, [seconds, restartKey])
  return left
}

/* ------------------------------------------------------------------ after login */

const SHARED = ['/notifications', '/settings', '/help']

/**
 * Where to send a user after login: the page they asked for if their role may see it, else their home.
 * For admins the page must also be open to their admin role, so a mentor who logs in where a
 * super admin logged out lands on their dashboard, not on a "not for your account" page.
 */
export function destinationFor(role: Role, from: unknown, adminRole?: AdminRole) {
  const home = role === 'student' ? '/home' : role === 'parent' ? '/parent' : '/admin'
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return home
  const path = from.split(/[?#]/)[0]
  if (['/login', '/register', '/verify', '/forgot-password', '/admin/login'].includes(path) || path.startsWith('/invite')) return home
  if (SHARED.some((s) => path.startsWith(s))) return from
  if (role === 'admin') return path.startsWith('/admin') && adminCanOpen(adminRole ?? 'mentor', path) ? from : home
  if (role === 'parent') return path.startsWith('/parent') ? from : home
  return path.startsWith('/admin') || path.startsWith('/parent') ? home : from
}

/**
 * Log in and open `to`. The auth pages sit inside GuestOnly, which sends a logged-in
 * user to their home as soon as the session changes; the deferred navigate runs after
 * that redirect, so a deep link (location.state.from) still wins.
 */
export function useFinishLogin() {
  const navigate = useNavigate()
  return (userId: string, to: string) => {
    session.login(userId)
    window.setTimeout(() => navigate(to, { replace: true }), 0)
  }
}

/* ------------------------------------------------------------------ registration draft */

export interface RegisterDraft {
  step: number
  name: string
  email: string
  mobile: string
  password: string
  classLevel?: ClassLevel
  exam?: ExamId
  group?: StudyGroup
  parentName: string
  parentMobile: string
  parentEmail: string
  consent: boolean
  /** Set when the OTP has been sent. */
  sentAt?: string
}

const DRAFT_KEY = 'gk.register'

export const emptyDraft = (): RegisterDraft => ({ step: 0, name: '', email: '', mobile: '', password: '', parentName: '', parentMobile: '', parentEmail: '', consent: false })

export function readDraft(): RegisterDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    return raw ? { ...emptyDraft(), ...JSON.parse(raw) } : null
  } catch {
    return null
  }
}

export function saveDraft(d: RegisterDraft) {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d))
}

export function clearDraft() {
  sessionStorage.removeItem(DRAFT_KEY)
}

export const registerOtpKey = (mobile: string) => `register:${mobile10(mobile)}`
