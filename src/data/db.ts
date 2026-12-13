import { useMemo, useSyncExternalStore } from 'react'

/**
 * Mock data store for the website. Everything lives in the browser (localStorage),
 * so the demo keeps its changes after a refresh. There is no backend.
 *
 * Each area adds its own collections without editing this file:
 *
 *   declare module '@/data/db' { interface DB { flags: Flag[] } }
 *   registerSeed('flags', () => [...])
 *
 * Collections added later are seeded on first read, so an existing demo keeps its data.
 * db.reset() wipes everything and seeds again (or delete `gk.db` from local storage).
 *
 * Read in components:   const plans = useDb((d) => d.plans.filter(...), [studentId])
 * Change data:          db.update((d) => { d.plans.push(plan) })
 */

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DB {}

const KEY = 'gk.db'
const VERSION = 2

type Seeder = () => unknown
const seeders = new Map<string, { fn: Seeder; order: number }>()
let cache: (DB & { __v: number }) | null = null
let version = 0
const listeners = new Set<() => void>()

/** Register the seed for one collection. Lower `order` seeds first; later seeds can read earlier ones with `db.peek()`. */
export function registerSeed<K extends keyof DB>(key: K, fn: () => DB[K], order = 10) {
  seeders.set(key as string, { fn, order })
}

function seedMissing(target: Record<string, unknown>) {
  const pending = [...seeders.entries()].filter(([k]) => !(k in target)).sort((a, b) => a[1].order - b[1].order)
  for (const [k, s] of pending) {
    cache = target as unknown as DB & { __v: number }
    target[k] = s.fn()
  }
  return pending.length > 0
}

function load(): DB & { __v: number } {
  if (cache) {
    if (seedMissing(cache as unknown as Record<string, unknown>)) persist()
    return cache
  }
  let data: Record<string, unknown> | null = null
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) data = JSON.parse(raw)
  } catch {
    data = null
  }
  if (!data || data.__v !== VERSION) data = { __v: VERSION }
  cache = data as unknown as DB & { __v: number }
  if (seedMissing(data)) persist()
  return cache
}

function persist() {
  if (!cache) return
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch (e) {
    console.warn('[demo data] could not save', e)
  }
}

function emit() {
  version++
  listeners.forEach((l) => l())
}

export const db = {
  /** Read the whole store (seeding any missing collection). */
  get(): DB {
    return load()
  },
  /** Read during seeding, without triggering more seeding. */
  peek(): Partial<DB> {
    return (cache ?? {}) as Partial<DB>
  },
  /** Change data, save it and refresh every screen that reads it. */
  update<R>(fn: (d: DB) => R): R {
    const d = load()
    const r = fn(d)
    persist()
    emit()
    return r
  },
  reset() {
    localStorage.removeItem(KEY)
    cache = null
    load()
    emit()
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  version: () => version,
}

// Keep tabs in sync: a change in one tab (e.g. admin approves a plan) shows in the other.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      cache = null
      emit()
    }
  })
}

/**
 * Read from the store in a component. Re-runs `select` whenever data changes
 * or a value in `deps` changes.
 */
export function useDb<T>(select: (d: DB) => T, deps: unknown[] = []): T {
  const v = useSyncExternalStore(db.subscribe, db.version, db.version)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => select(db.get()), [v, ...deps])
}
