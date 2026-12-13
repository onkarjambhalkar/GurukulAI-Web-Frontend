import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Monitor, PanelLeftClose, PanelLeftOpen, Wrench } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { NotificationBell, ProfileMenu } from './header-parts'
import { PageMetaProvider, useShellMeta } from '../page-meta'
import { ADMIN_NAV, adminCanOpen } from '../nav'
import { useUser } from '@/data/session'
import { useDb } from '@/data/db'
import { cn } from '@/lib/utils'
import { PageSkeleton } from './PageSkeleton'
import { Tooltip } from '@/components/ui/overlay'

/** Admin console shell: collapsible grouped sidebar, desktop only (spec: admin minimum 1280 px). */
export function AdminShell() {
  return (
    <PageMetaProvider>
      <AdminInner />
    </PageMetaProvider>
  )
}

function AdminInner() {
  const meta = useShellMeta()
  const user = useUser()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('gk.adminNav') === 'collapsed')
  const role = user.adminRole ?? 'mentor'
  const { pathname } = useLocation()
  // Each admin page is open only to the roles its sidebar item lists (spec AD-20).
  const allowed = adminCanOpen(role, pathname)
  const badges = useDb(
    (d) => ({
      plansWaiting: d.plans.filter((p) => p.status === 'under_review' && (role !== 'mentor' || p.assignedTo === user.id || (!p.assignedTo && d.students.find((s) => s.userId === p.studentId)?.mentorId === user.id))).length,
      flags: d.flags.filter((f) => f.status === 'open').length,
      maintenance: !!d.settings?.maintenance.on,
    }),
    [role, user.id],
  )
  const navRef = useRef<HTMLElement>(null)
  // Keep the current page's item in view when the sidebar is taller than the window
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [pathname, collapsed])
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem('gk.adminNav', c ? 'open' : 'collapsed')
      return !c
    })
  }

  if (!allowed) return <Navigate to="/403" replace />

  return (
    <>
      {/* Below 1024 px the console asks for a larger screen */}
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-page p-8 text-center lg:hidden">
        <Logo variant="compact" />
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
          <Monitor className="size-7" aria-hidden />
        </span>
        <h1 className="t-h2">Use a larger screen</h1>
        <p className="max-w-sm text-ink-2">The admin console is built for desktops and laptops, 1280 px and wider. Open it on a computer to continue.</p>
      </div>

      <div className="hidden min-h-dvh bg-page lg:flex">
        <aside className={cn('sticky top-0 flex h-dvh shrink-0 flex-col border-r border-line bg-card transition-[width] duration-200', collapsed ? 'w-[76px]' : 'w-64')}>
          <div className={cn('flex items-center pb-3 pt-4', collapsed ? 'flex-col gap-2 px-2' : 'justify-between pl-5 pr-3')}>
            <Link to="/admin" aria-label="GurukulAI admin home">
              {collapsed ? <Logo variant="mark" /> : <Logo variant="compact" className="h-10" />}
            </Link>
            <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
              <button onClick={toggle} className="flex size-9 items-center justify-center rounded-xl text-ink-3 hover:bg-gray-100 hover:text-ink" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
              </button>
            </Tooltip>
          </div>
          {!collapsed && (
            <p className="mx-5 mb-2 inline-flex w-fit rounded-md bg-navy-950 px-2 py-0.5 text-caption font-semibold uppercase tracking-wider text-white">Admin console</p>
          )}
          <nav ref={navRef} className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin">
            {ADMIN_NAV.map((g) => {
              const items = g.items.filter((i) => !i.roles || i.roles.includes(role))
              if (!items.length) return null
              return (
                <div key={g.label} className="mt-2.5 first:mt-1">
                  {!collapsed ? (
                    <p className="px-3 pb-1 text-caption font-semibold uppercase tracking-wider text-ink-3">{g.label}</p>
                  ) : (
                    <div className="mx-3 mb-2 h-px bg-line" aria-hidden />
                  )}
                  <ul className="space-y-0.5">
                    {items.map((it) => {
                      const count = it.badgeKey ? badges[it.badgeKey] : 0
                      const link = (
                        <NavLink
                          to={it.to}
                          end={it.end}
                          className={({ isActive }) =>
                            cn(
                              'relative flex h-9 items-center gap-3 rounded-xl text-sm font-semibold transition-colors',
                              collapsed ? 'justify-center px-0' : 'px-3',
                              isActive ? 'bg-primary-50 text-primary-700' : 'text-ink-2 hover:bg-gray-50 hover:text-ink',
                            )
                          }
                        >
                          <it.icon className="size-[19px] shrink-0" aria-hidden />
                          {!collapsed && <span className="flex-1 truncate">{it.label}</span>}
                          {count > 0 &&
                            (collapsed ? (
                              <span className="absolute right-2.5 top-2 size-2 rounded-full bg-danger" aria-label={`${count} waiting`} />
                            ) : (
                              <span className="tabular rounded-full bg-primary-600 px-1.5 text-caption text-white">{count}</span>
                            ))}
                        </NavLink>
                      )
                      return <li key={it.to}>{collapsed ? <Tooltip content={it.label}>{link}</Tooltip> : link}</li>
                    })}
                  </ul>
                </div>
              )
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-card/90 px-8 backdrop-blur">
            {meta.back && (
              <button onClick={() => navigate(meta.back!)} className="-ml-2 flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-gray-100" aria-label="Back">
                <ArrowLeft className="size-5" />
              </button>
            )}
            <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{meta.hideDesktopTitle ? '' : meta.title}</p>
            {badges.maintenance && (
              <Link
                to={role === 'super_admin' ? '/admin/settings' : pathname}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning-subtle px-3 text-caption font-semibold text-warning-text hover:border-warning/60"
                title="Students and parents see the maintenance screen"
              >
                <Wrench className="size-3.5" aria-hidden />
                Maintenance mode is on
              </Link>
            )}
            <NotificationBell />
            <ProfileMenu />
          </header>
          <main id="main" className="mx-auto w-full max-w-[1480px] flex-1 px-8 py-7">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </>
  )
}
