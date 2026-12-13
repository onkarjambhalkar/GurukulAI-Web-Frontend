import { db, type DB } from '../db'
import { uid } from '../time'
import type { AuditArea, AuditEntry, Flag, FlagKind, FlagReason } from '../seed/flags-audit'
import { notify } from './loop'

export type { Flag, FlagKind, FlagReason, AuditEntry, AuditArea }
export { FLAG_REASON } from '../seed/flags-audit'

/**
 * Student "Report a problem" (ST-10, ST-11, ST-12, ST-18): adds to the admin flagged queue (AD-09).
 * A second report on the same item joins the open flag instead of making a new one.
 */
export function reportProblem(opts: { studentId: string; kind: FlagKind; itemId: string; chapterId: string; topicId?: string; preview: string; reason: FlagReason; text?: string }) {
  db.update((d) => {
    const now = new Date().toISOString()
    let f = d.flags.find((x) => x.itemId === opts.itemId && x.kind === opts.kind && x.status === 'open')
    if (!f) {
      f = { id: uid('flag'), kind: opts.kind, itemId: opts.itemId, chapterId: opts.chapterId, topicId: opts.topicId, preview: opts.preview, reason: opts.reason, comments: [], reportedBy: [], status: 'open', createdAt: now, updatedAt: now }
      d.flags.unshift(f)
    }
    if (!f.reportedBy.includes(opts.studentId)) f.reportedBy.push(opts.studentId)
    if (opts.text?.trim()) f.comments.push({ studentId: opts.studentId, text: opts.text.trim(), at: now })
    f.updatedAt = now
    for (const u of d.users) if (u.role === 'admin' && u.adminRole !== 'mentor') notify(d, u.id, { type: 'flag', title: 'New problem report', body: opts.preview.slice(0, 80), to: '/admin/flags' })
  })
}

/** Admin closes a report (AD-09): fixed, retired (question taken out) or dismissed. */
export function resolveFlag(flagId: string, adminId: string, status: 'fixed' | 'retired' | 'dismissed', resolution?: string) {
  db.update((d) => {
    const f = d.flags.find((x) => x.id === flagId)
    if (!f) return
    f.status = status
    f.resolvedBy = adminId
    f.resolution = resolution
    f.updatedAt = new Date().toISOString()
    if (status === 'retired' && f.kind === 'question') {
      const q = d.questions.find((x) => x.id === f.itemId)
      if (q) q.status = 'retired'
    }
    audit(d, adminId, 'flags', status === 'fixed' ? 'Fixed reported item' : status === 'retired' ? 'Retired reported question' : 'Dismissed report', f.preview.slice(0, 80), '/admin/flags', resolution)
  })
}

/**
 * Record an admin change in the activity log (AD-19). Call inside db.update:
 *   db.update((d) => { ...change...; audit(d, user.id, 'pricing', 'Changed price', 'JEE plan · ₹4,999') })
 */
export function audit(d: DB, actorId: string, area: AuditArea, action: string, target: string, to?: string, detail?: string) {
  const actorName = d.users.find((u) => u.id === actorId)?.name ?? 'Admin'
  d.auditLog.unshift({ id: uid('audit'), at: new Date().toISOString(), actorId, actorName, area, action, target, to, detail })
}
