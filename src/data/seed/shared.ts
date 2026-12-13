/**
 * Demo collections for the shared screens (SH-11 Help, the public Contact page).
 *
 * tickets: questions, problem reports and contact messages sent to the GurukulAI team.
 * Students, parents and admins send them from Help; anyone can send one from /contact.
 */
import { db, registerSeed } from '../db'
import { daysAgo } from '../time'
import { U } from './core'

export type TicketKind = 'question' | 'problem' | 'contact'
export type TicketTopic = 'account' | 'plans_tests' | 'payments' | 'parents' | 'content' | 'other'
export type TicketStatus = 'open' | 'answered' | 'closed'

export const TICKET_TOPIC: Record<TicketTopic, string> = {
  account: 'Account and login',
  plans_tests: 'Plans and tests',
  payments: 'Payments and invoices',
  parents: 'Parents',
  content: 'Notes, videos and questions',
  other: 'Something else',
}

export const TICKET_KIND: Record<TicketKind, string> = {
  question: 'Question',
  problem: 'Problem report',
  contact: 'Message',
}

export interface Ticket {
  id: string
  /** Shown to the person, e.g. "GK-24816". */
  number: string
  kind: TicketKind
  /** Empty for messages sent from the public contact page while logged out. */
  userId?: string
  name: string
  email?: string
  mobile?: string
  topic: TicketTopic
  /** Problem reports: the part of the app where it happened. */
  area?: string
  subject: string
  message: string
  /** File name only; the demo does not upload files. */
  attachment?: string
  status: TicketStatus
  createdAt: string
  updatedAt: string
  reply?: { by: string; text: string; at: string }
}

declare module '../db' {
  interface DB {
    tickets: Ticket[]
  }
}

function seedTickets(): Ticket[] {
  const users = db.peek().users ?? []
  const who = (id: string) => {
    const u = users.find((x) => x.id === id)
    return { userId: id, name: u?.name ?? 'GurukulAI user', email: u?.email, mobile: u?.mobile }
  }
  const t = (n: number, id: string, rest: Omit<Ticket, 'id' | 'number' | 'userId' | 'name' | 'email' | 'mobile'>): Ticket => ({
    id: `tk_${n}`,
    number: `GK-${n}`,
    ...who(id),
    ...rest,
  })

  return [
    t(24796, U.riya, {
      kind: 'problem',
      topic: 'plans_tests',
      area: 'Weekly tests',
      subject: 'Timer kept running after I submitted',
      message: 'I submitted the Chemistry weekly test but the timer on the results page kept counting for a few seconds. My score looks right. Just letting you know.',
      status: 'closed',
      createdAt: daysAgo(31, 19, 42),
      updatedAt: daysAgo(30, 11, 5),
      reply: { by: 'GurukulAI support', text: 'Thank you, Riya. The timer was only on screen; your answers were saved the moment you pressed Submit. We fixed the display in the next update.', at: daysAgo(30, 11, 5) },
    }),
    t(24811, U.riya, {
      kind: 'question',
      topic: 'payments',
      subject: 'GST invoice for my subscription',
      message: 'My father needs a GST invoice for the JEE plan I bought. Where can I download it?',
      attachment: 'payment-screenshot.png',
      status: 'answered',
      createdAt: daysAgo(12, 20, 15),
      updatedAt: daysAgo(11, 10, 30),
      reply: { by: 'GurukulAI support', text: 'You can download it any time from Subscription, under Invoices. Each invoice shows the CGST and SGST split and can be printed or saved as a PDF.', at: daysAgo(11, 10, 30) },
    }),
    t(24833, U.sneha, {
      kind: 'question',
      topic: 'parents',
      subject: 'My mother did not get the invite SMS',
      message: 'I added my mother as parent two days ago but she says no SMS came. Her number is correct. Can you send it again?',
      status: 'open',
      createdAt: daysAgo(1, 18, 5),
      updatedAt: daysAgo(1, 18, 5),
    }),
    t(24819, U.omkar, {
      kind: 'question',
      topic: 'payments',
      subject: 'Renewing before the CET exam',
      message: 'My plan ends soon but my CET exam is in May. If I renew now, will the new plan start after the old one ends?',
      status: 'answered',
      createdAt: daysAgo(6, 21, 10),
      updatedAt: daysAgo(5, 12, 0),
      reply: { by: 'GurukulAI support', text: 'Yes. When you renew early, the new period starts the day after your current plan ends, so you do not lose any days.', at: daysAgo(5, 12, 0) },
    }),
    t(24802, U.sunil, {
      kind: 'question',
      topic: 'parents',
      subject: "Can I see Riya's answers in the tests?",
      message: "I can see her scores and topics. Is there a way to see the questions she got wrong?",
      status: 'answered',
      createdAt: daysAgo(20, 21, 30),
      updatedAt: daysAgo(19, 10, 45),
      reply: { by: 'GurukulAI support', text: "Parents see scores, topics that improved or dropped, and the study plan, but not individual answers. This keeps your child's practice private and stress-free. Riya can show you any test review from the student account.", at: daysAgo(19, 10, 45) },
    }),
    t(24826, U.pranay, {
      kind: 'problem',
      topic: 'other',
      area: 'Admin console',
      subject: 'Payments export takes long for a full year',
      message: 'Exporting payments as CSV for the last 12 months takes almost a minute. Smaller ranges are fine.',
      status: 'open',
      createdAt: daysAgo(3, 16, 20),
      updatedAt: daysAgo(3, 16, 20),
    }),
    t(24829, U.shivam, {
      kind: 'problem',
      topic: 'content',
      area: 'Content library',
      subject: 'Video stuck at "Processing"',
      message: 'The Chemical Kinetics lecture I uploaded yesterday still shows Processing. Other uploads from the same day are ready.',
      attachment: 'processing-status.png',
      status: 'answered',
      createdAt: daysAgo(2, 12, 40),
      updatedAt: daysAgo(1, 9, 15),
      reply: { by: 'GurukulAI tech team', text: 'The file had an unusual audio track and the conversion stopped. Please upload it again; it now goes through in a few minutes.', at: daysAgo(1, 9, 15) },
    }),
    t(24822, U.kajal, {
      kind: 'question',
      topic: 'plans_tests',
      subject: 'Plans from students I do not mentor',
      message: 'Two plans in my queue belong to students assigned to Rahul. Should I approve them or leave them?',
      status: 'answered',
      createdAt: daysAgo(4, 9, 50),
      updatedAt: daysAgo(4, 13, 20),
      reply: { by: 'Pranay Mhaske', text: 'Rahul is on leave this week, so please review them. I have assigned them to you for now.', at: daysAgo(4, 13, 20) },
    }),
  ]
}

registerSeed('tickets', seedTickets, 20)
