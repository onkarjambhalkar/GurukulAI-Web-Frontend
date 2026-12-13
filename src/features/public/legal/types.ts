import type { ReactNode } from 'react'

export type LegalDocId = 'privacy' | 'terms' | 'refunds'

export interface LegalSection {
  /** Anchor id, e.g. "data-we-collect". */
  id: string
  title: string
  body: ReactNode
}

export interface LegalDoc {
  id: LegalDocId
  title: string
  /** Short name for the switcher between legal pages. */
  navLabel: string
  /** One line under the title. */
  summary: string
  /** Plain-English points shown in the "In short" box. */
  inShort: string[]
  sections: LegalSection[]
  /** Where questions about this document go. */
  contactEmail: string
}

/** The date these documents were last changed. Update it with every change to the text. */
export const LAST_UPDATED = '13 December 2026'
export const EFFECTIVE_FROM = '13 December 2026'

export const SUPPORT_EMAIL = 'support@gurukulai.in'
export const GRIEVANCE_EMAIL = 'grievance@gurukulai.in'
export const POSTAL_ADDRESS = 'GurukulAI, Pune, Maharashtra, India'
