import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowUp, CalendarDays, Check, ChevronDown, Clock, ListOrdered, Mail, MessageSquareText, Printer, ReceiptIndianRupee, ScrollText, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { buttonClasses } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Container, Eyebrow, HeroDecor } from './parts'
import { EFFECTIVE_FROM, LAST_UPDATED, type LegalDoc, type LegalDocId } from './legal/types'
import { privacyDoc } from './legal/privacy'
import { termsDoc } from './legal/terms'
import { refundsDoc } from './legal/refunds'

const DOCS: Record<LegalDocId, LegalDoc> = { privacy: privacyDoc, terms: termsDoc, refunds: refundsDoc }
const ORDER: LegalDocId[] = ['privacy', 'terms', 'refunds']
const ICON: Record<LegalDocId, LucideIcon> = { privacy: ShieldCheck, terms: ScrollText, refunds: ReceiptIndianRupee }
const PATH: Record<LegalDocId, string> = { privacy: '/privacy', terms: '/terms', refunds: '/refunds' }

/** Long-form reading styles for the policy text (plain HTML elements inside each section). */
const PROSE = cn(
  'text-base leading-7 text-ink-2 sm:text-[17px] sm:leading-8',
  '[&_p]:mt-4 [&>p:first-child]:mt-0',
  '[&_h3]:mt-8 [&_h3]:font-display [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink',
  '[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-primary-400',
  '[&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:space-y-2.5 [&_ol]:pl-5 [&_ol]:marker:font-semibold [&_ol]:marker:text-primary-600',
  '[&_li]:pl-1.5',
  '[&_strong]:font-semibold [&_strong]:text-ink',
  '[&_a]:font-semibold [&_a]:text-primary-700 [&_a]:underline [&_a]:decoration-primary-200 [&_a]:underline-offset-[3px] [&_a:hover]:decoration-primary-600',
  '[&_aside]:mt-6 [&_aside]:rounded-2xl [&_aside]:border [&_aside]:border-gold-100 [&_aside]:bg-gold-50 [&_aside]:px-5 [&_aside]:py-4 [&_aside]:text-[15px] [&_aside]:leading-7 [&_aside]:text-ink [&_aside_p]:mt-0',
  '[&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-sm [&_table]:leading-6',
  '[&_thead_th]:bg-gray-50 [&_thead_th]:text-caption [&_thead_th]:uppercase [&_thead_th]:tracking-wider [&_thead_th]:text-ink-3',
  '[&_th]:border-b [&_th]:border-line [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&_th]:font-semibold [&_th]:text-ink',
  '[&_tbody_th]:w-32 [&_tbody_th]:bg-gray-50/60',
  '[&_td]:border-b [&_td]:border-line [&_td]:px-4 [&_td]:py-3 [&_td]:align-top',
  '[&_td:first-child]:font-semibold [&_td:first-child]:text-ink',
  '[&_tbody_tr:last-child>*]:border-b-0',
)

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** /privacy, /terms and /refunds: long-form legal pages with a table of contents. */
export default function LegalPage({ doc }: { doc: LegalDocId }) {
  // A fresh view per document, so the table of contents and scroll position reset.
  return <LegalView key={doc} doc={DOCS[doc]} />
}

function LegalView({ doc }: { doc: LegalDoc }) {
  usePageMeta({ title: doc.title })
  const { hash } = useLocation()
  const [active, setActive] = useState(doc.sections[0].id)
  const [minutes, setMinutes] = useState<number | null>(null)
  const articleRef = useRef<HTMLElement>(null)
  const mobileTocRef = useRef<HTMLDetailsElement>(null)

  // Reading time from the words actually on the page (about 200 words a minute).
  useLayoutEffect(() => {
    const words = articleRef.current?.textContent?.trim().split(/\s+/).length ?? 0
    setMinutes(Math.max(1, Math.round(words / 200)))
  }, [])

  // Scrollspy: the first section crossing the band just under the sticky header is "current".
  useEffect(() => {
    const ids = doc.sections.map((s) => s.id)
    const visible = new Set<string>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id)
          else visible.delete(e.target.id)
        }
        const first = ids.find((id) => visible.has(id))
        if (first) setActive(first)
      },
      { rootMargin: '-104px 0px -55% 0px', threshold: 0 },
    )
    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    // Edges the band cannot see: above the first section, mark the first; at the very bottom, the last.
    const onScroll = () => {
      const firstTop = document.getElementById(ids[0])?.getBoundingClientRect().top ?? 0
      if (firstTop > 104) setActive(ids[0])
      else if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) setActive(ids[ids.length - 1])
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      io.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [doc])

  const goTo = (id: string, smooth = true) => {
    const el = document.getElementById(id)
    if (!el) return false
    el.scrollIntoView({ behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto', block: 'start' })
    window.history.replaceState(window.history.state, '', `#${id}`)
    setActive(id)
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    return true
  }

  // Opening /privacy#children from another page: the page loads lazily, so scroll once it is here.
  useEffect(() => {
    const id = hash.slice(1)
    if (id && doc.sections.some((s) => s.id === id)) requestAnimationFrame(() => goTo(id, false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onTocClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault()
    if (mobileTocRef.current) mobileTocRef.current.open = false
    goTo(id)
  }

  // In-text links to other sections on this page ("see Your rights") use the same smooth scroll.
  const onArticleClick = (e: MouseEvent<HTMLElement>) => {
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href')
    if (href?.startsWith('#') && goTo(href.slice(1))) e.preventDefault()
  }

  return (
    <>
      {/* ---------------------------------------------------------------- hero */}
      <section className="relative -mt-16 bg-brand-soft pt-16 lg:-mt-[72px] lg:pt-[72px]">
        <HeroDecor />
        <Container className="relative pb-10 pt-10 sm:pb-12 sm:pt-14 lg:pb-14 lg:pt-16">
          <div className="max-w-3xl animate-slide-up">
            <Eyebrow>Legal</Eyebrow>
            <h1 className="mt-5 font-display text-[34px] font-semibold leading-[42px] tracking-tight text-ink sm:text-[44px] sm:leading-[52px]">{doc.title}</h1>
            <p className="mt-4 text-body-l text-ink-2">{doc.summary}</p>
            <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary-600" aria-hidden />
                <dt>Last updated</dt>
                <dd className="font-semibold text-ink">{LAST_UPDATED}</dd>
              </div>
              <div className="flex items-center gap-2">
                <Check className="size-4 text-primary-600" aria-hidden />
                <dt>Effective from</dt>
                <dd className="font-semibold text-ink">{EFFECTIVE_FROM}</dd>
              </div>
              {minutes != null && (
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-primary-600" aria-hidden />
                  <dt className="sr-only">Reading time</dt>
                  <dd className="font-semibold text-ink">{minutes} min read</dd>
                </div>
              )}
            </dl>
          </div>

          <nav aria-label="Legal pages" className="mt-8">
            <ul className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {ORDER.map((id) => {
                const Icon = ICON[id]
                const current = id === doc.id
                return (
                  <li key={id} className="shrink-0">
                    <Link
                      to={PATH[id]}
                      aria-current={current ? 'page' : undefined}
                      className={cn(
                        'inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
                        current ? 'bg-navy-950 text-white shadow-card' : 'border border-line bg-card/80 text-ink-2 backdrop-blur hover:border-primary-200 hover:text-ink',
                      )}
                    >
                      <Icon className={cn('size-4', current ? 'text-gold-500' : 'text-primary-600')} aria-hidden />
                      <span className="sm:hidden">{DOCS[id].navLabel}</span>
                      <span className="hidden sm:inline">{DOCS[id].title}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- body */}
      <Container className="py-10 sm:py-12 lg:py-16">
        <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[272px_minmax(0,1fr)] xl:gap-20">
          {/* Desktop table of contents */}
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-24 max-h-[calc(100dvh-7.5rem)] overflow-y-auto pb-4 pr-1">
              <p className="flex items-center gap-2 text-caption font-semibold uppercase tracking-wider text-ink-3">
                <ListOrdered className="size-4" aria-hidden />
                On this page
              </p>
              <ol className="mt-4 space-y-0.5 border-l border-line">
                {doc.sections.map((s, i) => {
                  const on = s.id === active
                  return (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        onClick={(e) => onTocClick(e, s.id)}
                        aria-current={on ? 'location' : undefined}
                        className={cn(
                          '-ml-px flex gap-3 border-l-2 py-1.5 pl-4 pr-2 text-sm leading-5 transition-colors',
                          on ? 'border-primary-600 font-semibold text-primary-700' : 'border-transparent text-ink-3 hover:border-gray-300 hover:text-ink',
                        )}
                      >
                        <span className={cn('tabular w-5 shrink-0 text-caption leading-5', on ? 'text-primary-600' : 'text-ink-3/80')}>{String(i + 1).padStart(2, '0')}</span>
                        <span>{s.title}</span>
                      </a>
                    </li>
                  )
                })}
              </ol>
              <div className="mt-6 flex flex-col items-start gap-1 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
                  className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-2 hover:bg-gray-50 hover:text-ink"
                >
                  <ArrowUp className="size-4" aria-hidden /> Back to top
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-2 hover:bg-gray-50 hover:text-ink">
                  <Printer className="size-4" aria-hidden /> Print this page
                </button>
              </div>
            </nav>
          </aside>

          <div className="min-w-0">
            {/* Mobile table of contents */}
            <details ref={mobileTocRef} className="group mb-8 rounded-card border border-line bg-card shadow-card lg:hidden">
              <summary className="flex h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                  <ListOrdered className="size-4" aria-hidden />
                </span>
                On this page
                <span className="tabular text-sm font-medium text-ink-3">{doc.sections.length} sections</span>
                <ChevronDown className="ml-auto size-5 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ol className="border-t border-line px-2 py-2">
                {doc.sections.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} onClick={(e) => onTocClick(e, s.id)} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-[15px] text-ink-2 hover:bg-gray-50 hover:text-ink">
                      <span className="tabular w-6 shrink-0 text-caption font-semibold text-primary-600">{String(i + 1).padStart(2, '0')}</span>
                      {s.title}
                    </a>
                  </li>
                ))}
              </ol>
            </details>

            <article ref={articleRef} onClick={onArticleClick} className="max-w-[72ch]">
              {/* In short */}
              <div className="relative overflow-hidden rounded-3xl border border-primary-100 bg-brand-soft p-5 sm:p-7">
                <p className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary-600 text-white">
                    <Sparkles className="size-4" aria-hidden />
                  </span>
                  In short
                </p>
                <ul className="mt-4 space-y-3">
                  {doc.inShort.map((t) => (
                    <li key={t} className="flex gap-3 text-[15px] leading-6 text-ink-2 sm:text-base sm:leading-7">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success-text sm:mt-1">
                        <Check className="size-3.5" aria-hidden />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 border-t border-primary-100 pt-4 text-sm text-ink-3">This summary helps you find your way. The full text below is what applies.</p>
              </div>

              {doc.sections.map((s, i) => (
                <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="mt-12 scroll-mt-28 border-t border-line pt-10 first-of-type:mt-12">
                  <h2 id={`${s.id}-title`} tabIndex={-1} className="flex items-baseline gap-3 font-display text-[22px] font-semibold leading-8 text-ink outline-none sm:text-2xl">
                    <span className="tabular shrink-0 text-base font-semibold text-primary-600">{String(i + 1).padStart(2, '0')}</span>
                    {s.title}
                  </h2>
                  <div className={cn('mt-4', PROSE)}>{s.body}</div>
                </section>
              ))}

              {/* Questions */}
              <div className="relative mt-16 overflow-hidden rounded-3xl bg-navy-950 p-6 text-white shadow-raised sm:p-8">
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-primary-600/40 blur-3xl" />
                <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-gold-500/20 blur-3xl" />
                <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="max-w-md">
                    <h2 className="font-display text-xl font-semibold sm:text-2xl">Questions about this policy?</h2>
                    <p className="mt-2 text-white/75">Write to us in plain words. We reply within one working day.</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:items-end">
                    <Link to="/contact" className={buttonClasses('inverse', 'md')}>
                      <MessageSquareText aria-hidden /> Contact us
                    </Link>
                    <a href={`mailto:${doc.contactEmail}`} className="inline-flex h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-white/85 hover:text-white hover:underline">
                      <Mail className="size-4" aria-hidden />
                      {doc.contactEmail}
                    </a>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </Container>
    </>
  )
}
