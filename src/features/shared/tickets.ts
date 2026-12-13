import { db } from '@/data/db'
import { notify } from '@/data/services/loop'
import { uid } from '@/lib/utils'
import type { Ticket } from '@/data/seed/shared'

export type { Ticket, TicketKind, TicketTopic, TicketStatus } from '@/data/seed/shared'
export { TICKET_TOPIC, TICKET_KIND } from '@/data/seed/shared'

export type NewTicket = Omit<Ticket, 'id' | 'number' | 'status' | 'createdAt' | 'updatedAt' | 'reply'>

/** Saves a ticket with the next ticket number. A logged-in sender also gets a notification. */
export function createTicket(input: NewTicket): Ticket {
  return db.update((d) => {
    const last = d.tickets.reduce((m, t) => Math.max(m, Number(t.number.replace(/\D/g, '')) || 0), 24800)
    const now = new Date().toISOString()
    const ticket: Ticket = { ...input, id: uid('tk'), number: `GK-${last + 1}`, status: 'open', createdAt: now, updatedAt: now }
    d.tickets.unshift(ticket)
    if (input.userId) {
      notify(d, input.userId, {
        type: 'system',
        title: `We got your request ${ticket.number}`,
        body: `"${ticket.subject}". We usually reply within one working day.`,
        to: '/help#requests',
      })
    }
    return ticket
  })
}

export const TICKET_STATUS: Record<Ticket['status'], { label: string; tone: 'info' | 'success' | 'neutral' }> = {
  open: { label: 'Open', tone: 'info' },
  answered: { label: 'Answered', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
}

/** A short subject from the first words of a message. */
export function subjectFrom(message: string, max = 60) {
  const line = message.trim().split(/\n/)[0].replace(/\s+/g, ' ')
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
