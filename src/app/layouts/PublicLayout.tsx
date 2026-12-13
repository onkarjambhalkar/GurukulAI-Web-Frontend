import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Menu as MenuIcon } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { buttonClasses } from '@/components/ui/button'
import { Drawer } from '@/components/ui/overlay'
import { Spinner } from '@/components/ui/feedback'
import { useCurrentUser, homePathFor } from '@/data/session'
import { cn } from '@/lib/utils'

const LINKS = [
  { label: 'How it works', to: '/#how' },
  { label: 'Exams', to: '/#exams' },
  { label: 'For parents', to: '/parents' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'About', to: '/about' },
]

/** Marketing pages (SH-01 Landing, SH-02 Pricing): top nav, mobile drawer, footer. */
export function PublicLayout() {
  const user = useCurrentUser()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { pathname, hash } = useLocation()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // In-page anchors (/#faq) scroll to their section after navigation.
  useEffect(() => {
    setOpen(false)
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [pathname, hash])

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:shadow-dropdown">
        Skip to content
      </a>
      <header className={cn('sticky top-0 z-40 transition-[background-color,box-shadow] duration-200', scrolled ? 'bg-card/90 shadow-[0_1px_0_var(--color-line)] backdrop-blur' : 'bg-transparent')}>
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 sm:px-6 lg:h-[72px] lg:px-8">
          <Link to="/" aria-label="GurukulAI home" className="shrink-0">
            <Logo variant="compact" className="h-10 lg:h-11" />
          </Link>
          <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex" aria-label="Main">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn('rounded-lg px-3 py-2 text-[15px] font-semibold transition-colors', isActive && !l.to.includes('#') ? 'text-primary-700' : 'text-ink-2 hover:text-ink')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            {user ? (
              <Link to={homePathFor(user.role)} className={buttonClasses('primary', 'md')}>
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className={cn(buttonClasses('ghost', 'md'), 'hidden sm:inline-flex')}>
                  Log in
                </Link>
                <Link to="/register" className={buttonClasses('primary', 'md')}>
                  Start learning
                </Link>
              </>
            )}
            <button onClick={() => setOpen(true)} className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-gray-100 lg:hidden" aria-label="Open menu">
              <MenuIcon className="size-6" />
            </button>
          </div>
        </div>
      </header>

      <Drawer open={open} onOpenChange={setOpen} title="Menu" width="md">
        <nav className="flex flex-col gap-1" aria-label="Mobile">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="rounded-xl px-3 py-3 text-base font-semibold text-ink hover:bg-gray-50">
              {l.label}
            </Link>
          ))}
          <div className="mt-4 grid gap-2 border-t border-line pt-4">
            {!user && (
              <Link to="/login" className={buttonClasses('secondary', 'lg', 'w-full')}>
                Log in
              </Link>
            )}
            <Link to={user ? homePathFor(user.role) : '/register'} className={buttonClasses('primary', 'lg', 'w-full')}>
              {user ? 'Go to dashboard' : 'Start learning'}
            </Link>
          </div>
        </nav>
      </Drawer>

      <main id="main" className="flex-1">
        <Suspense
          fallback={
            <div className="flex min-h-[60vh] items-center justify-center">
              <Spinner className="size-8 text-primary-600" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <PublicFooter />
    </div>
  )
}

function PublicFooter() {
  const cols = [
    { title: 'Product', links: [['How it works', '/#how'], ['Pricing', '/pricing'], ['For parents', '/parents'], ['FAQ', '/#faq']] },
    { title: 'Exams', links: [['JEE Main', '/exams/jee'], ['NEET-UG', '/exams/neet'], ['MHT-CET', '/exams/cet']] },
    { title: 'Company', links: [['About us', '/about'], ['Contact', '/contact'], ['Log in', '/login'], ['Create account', '/register'], ['Team login', '/admin/login']] },
    { title: 'Legal', links: [['Privacy policy', '/privacy'], ['Terms of use', '/terms'], ['Refund policy', '/refunds']] },
  ]
  return (
    <footer className="border-t border-line bg-navy-950 text-white">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:px-8">
        <div className="space-y-4">
          <Logo variant="compact" onDark className="h-9" />
          <p className="max-w-xs text-sm leading-relaxed text-white/70">
            A personal mentor for JEE, NEET and MHT-CET. Learn, practise, take a weekly test and get a new plan every week.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-caption font-semibold uppercase tracking-wider text-white/50">{c.title}</p>
            <ul className="mt-3 space-y-2">
              {c.links.map(([label, to]) => (
                <li key={label}>
                  <Link to={to} className="text-sm text-white/80 hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-5 text-caption text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} GurukulAI. All rights reserved.</p>
          <p>Made in Maharashtra for Class 11 and 12 students.</p>
        </div>
      </div>
    </footer>
  )
}
