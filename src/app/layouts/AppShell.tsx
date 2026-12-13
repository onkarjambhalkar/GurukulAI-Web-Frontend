import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, LogOut, Search } from 'lucide-react'
import { Avatar, Logo } from '@/components/ui/misc'
import { NotificationBell, ProfileMenu } from './header-parts'
import { PageMetaProvider, useShellMeta } from '../page-meta'
import { PARENT_NAV, STUDENT_NAV, type NavItem } from '../nav'
import { session, useUser } from '@/data/session'
import { useDb } from '@/data/db'
import { EXAM_META } from '@/data/types'
import { cn, initialsOf } from '@/lib/utils'
import { PageSkeleton } from './PageSkeleton'
import { SubscriptionBanner } from '@/features/shared/SubscriptionBanner'
import { MaintenancePage } from '@/features/system/SystemPages'

/**
 * Student and parent shell (spec: left sidebar from 1024 px, bottom tab bar below it,
 * profile menu in the header).
 */
export function AppShell({ role }: { role: 'student' | 'parent' }) {
  return (
    <PageMetaProvider>
      <ShellInner nav={role === 'student' ? STUDENT_NAV : PARENT_NAV} role={role} />
    </PageMetaProvider>
  )
}

function ShellInner({ nav, role }: { nav: NavItem[]; role: 'student' | 'parent' }) {
  const meta = useShellMeta()
  const user = useUser()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isHome = pathname === nav[0].to
  const subtitle = useDb((d) => {
    if (role === 'student') {
      const s = d.students.find((x) => x.userId === user.id)
      return s ? `Class ${s.classLevel} · ${EXAM_META[s.exam].name}` : ''
    }
    const p = d.parents.find((x) => x.userId === user.id)
    const child = d.users.find((u) => u.id === p?.childIds[0])
    return child ? `Parent of ${child.name.split(' ')[0]}` : 'Parent'
  }, [user.id])
  const maintenance = useDb((d) => !!d.settings?.maintenance.on)

  // Maintenance mode (AD-21): students and parents wait; admins keep working in the console.
  if (maintenance) return <MaintenancePage />

  return (
    <div className="min-h-dvh bg-page lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:shadow-dropdown">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-card lg:flex">
        <Link to={nav[0].to} className="px-6 pb-6 pt-5" aria-label="GurukulAI home">
          <Logo variant="compact" className="h-11" />
        </Link>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {nav.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn(
                  'flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors',
                  isActive ? 'bg-primary-50 text-primary-700' : 'text-ink-2 hover:bg-gray-50 hover:text-ink',
                )
              }
            >
              <it.icon className="size-5" aria-hidden />
              {it.label}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 flex items-center gap-3 rounded-2xl border border-line p-3">
          <Avatar initials={initialsOf(user.name)} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-caption text-ink-3">{subtitle}</p>
          </div>
          <button
            className="flex size-9 items-center justify-center rounded-lg text-ink-3 hover:bg-gray-100 hover:text-ink"
            aria-label="Log out"
            title="Log out"
            onClick={() => {
              session.logout()
              navigate('/login')
            }}
          >
            <LogOut className="size-5" />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop header */}
        <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b border-line bg-card/90 px-8 backdrop-blur lg:flex">
          {meta.back && (
            <button onClick={() => navigate(meta.back!)} className="-ml-2 flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-gray-100" aria-label="Back">
              <ArrowLeft className="size-5" />
            </button>
          )}
          <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-ink">{meta.hideDesktopTitle ? '' : meta.title}</p>
          {role === 'student' && (
            <Link to="/learn?search=1" className="flex h-11 w-72 items-center gap-2 rounded-input border border-line-strong px-3 text-ink-3 hover:border-gray-400 xl:w-80">
              <Search className="size-[18px]" aria-hidden />
              <span>Search chapters</span>
            </Link>
          )}
          <NotificationBell />
          <ProfileMenu />
        </header>

        {/* Mobile app bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-card/95 px-2 backdrop-blur lg:hidden">
          {meta.back ? (
            <button onClick={() => navigate(meta.back!)} className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-gray-100" aria-label="Back">
              <ArrowLeft className="size-[22px]" />
            </button>
          ) : null}
          {isHome && !meta.back ? (
            <Link to={nav[0].to} className="pl-2" aria-label="GurukulAI home">
              <Logo variant="compact" className="h-9" />
            </Link>
          ) : (
            <p className={cn('min-w-0 flex-1 truncate font-display text-lg font-semibold text-ink', !meta.back && 'pl-3')}>{meta.title}</p>
          )}
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <div className="pr-1">
              <ProfileMenu />
            </div>
          </div>
        </header>

        {role === 'student' && <SubscriptionBanner />}

        <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {nav.map((it) => (
              <li key={it.to}>
                <NavLink to={it.to} end={it.end} className="group flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-3 aria-[current=page]:text-primary-700">
                  <span className="flex h-8 w-14 items-center justify-center rounded-full transition-colors group-aria-[current=page]:bg-primary-100">
                    <it.icon className="size-[22px]" aria-hidden />
                  </span>
                  <span className="max-w-full truncate px-0.5">{it.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
