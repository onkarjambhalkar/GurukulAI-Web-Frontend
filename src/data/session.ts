import { useSyncExternalStore } from 'react'
import { db, useDb } from './db'
import type { Role } from './types'
import type { DBUser } from './seed/core'

/** Who is logged in on this browser. Stored apart from the demo data so "Reset" keeps you logged in. */
const KEY = 'gk.session'
let current: string | null = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
const listeners = new Set<() => void>()

export const session = {
  userId: () => current,
  login(userId: string) {
    current = userId
    localStorage.setItem(KEY, userId)
    db.update((d) => {
      const u = d.users.find((x) => x.id === userId)
      if (u) u.lastActiveAt = new Date().toISOString()
    })
    listeners.forEach((l) => l())
  },
  logout() {
    current = null
    localStorage.removeItem(KEY)
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export function useSessionUserId() {
  return useSyncExternalStore(session.subscribe, session.userId, session.userId)
}

/** The logged-in user, or null. */
export function useCurrentUser(): DBUser | null {
  const id = useSessionUserId()
  return useDb((d) => (id ? (d.users.find((u) => u.id === id) ?? null) : null), [id])
}

/** Use inside role layouts, where a user is guaranteed. */
export function useUser(): DBUser {
  const u = useCurrentUser()
  if (!u) throw new Error('useUser() used outside a logged-in layout')
  return u
}

export function homePathFor(role: Role) {
  return role === 'student' ? '/home' : role === 'parent' ? '/parent' : '/admin'
}
