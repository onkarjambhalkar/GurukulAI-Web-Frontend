import { useEffect, useState, type ReactNode } from 'react'
import { Link, isRouteErrorResponse, useNavigate, useRouteError } from 'react-router'
import { Construction, Lock, SearchX, ServerCrash, WifiOff, Wrench } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { Button, buttonClasses } from '@/components/ui/button'
import { useCurrentUser, homePathFor, session } from '@/data/session'
import { useDb } from '@/data/db'
import { cn } from '@/lib/utils'

/** SH-12 frame: a full page with the logo, a code, a message and one way out. */
function SystemFrame({ code, icon, title, body, actions }: { code?: string; icon: ReactNode; title: string; body: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="px-6 py-5">
        <Link to="/" aria-label="GurukulAI home">
          <Logo variant="compact" className="h-9" />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="flex max-w-md flex-col items-center text-center">
          <span className="relative mb-6 flex size-20 items-center justify-center rounded-3xl bg-primary-50 text-primary-600 ring-[12px] ring-primary-50/50 [&_svg]:size-9" aria-hidden>
            {icon}
          </span>
          {code && <p className="tabular text-sm font-bold uppercase tracking-[0.2em] text-primary-600">{code}</p>}
          <h1 className="t-h1 mt-2 text-ink">{title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-ink-2">{body}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>
        </div>
      </main>
    </div>
  )
}

function HomeButton() {
  const user = useCurrentUser()
  return (
    <Link to={user ? homePathFor(user.role) : '/'} className={buttonClasses('primary', 'lg')}>
      Go home
    </Link>
  )
}

export function NotFoundPage() {
  useEffect(() => void (document.title = 'Page not found · GurukulAI'), [])
  return (
    <SystemFrame
      code="404"
      icon={<SearchX />}
      title="We could not find that page"
      body="The link may be old or typed wrongly. Your data is safe."
      actions={<HomeButton />}
    />
  )
}

export function ForbiddenPage() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  useEffect(() => void (document.title = 'No access · GurukulAI'), [])
  return (
    <SystemFrame
      code="403"
      icon={<Lock />}
      title="This page is not for your account"
      body={
        user ? (
          <>
            You are logged in as <strong className="text-ink">{user.name}</strong>. Open your own home, or log in with a different account.
          </>
        ) : (
          'Log in with an account that can open this page.'
        )
      }
      actions={
        <>
          <HomeButton />
          {user && (
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                session.logout()
                navigate('/login')
              }}
            >
              Switch account
            </Button>
          )}
        </>
      }
    />
  )
}

export function ServerErrorPage({ detail }: { detail?: string }) {
  useEffect(() => void (document.title = 'Something went wrong · GurukulAI'), [])
  return (
    <SystemFrame
      code="500"
      icon={<ServerCrash />}
      title="Something went wrong on our side"
      body={
        <>
          Please try again in a moment. If it keeps happening, tell us from the Help page.
          {detail && <span className="mt-3 block break-words rounded-xl bg-gray-100 px-3 py-2 text-left font-mono text-caption text-ink-3">{detail}</span>}
        </>
      }
      actions={
        <>
          <Button size="lg" onClick={() => window.location.reload()}>
            Try again
          </Button>
          <HomeButton />
        </>
      }
    />
  )
}

/** Maintenance screen. Shown at /maintenance and, while an admin has maintenance mode on (AD-21), in place of the student and parent app. */
export function MaintenancePage() {
  useEffect(() => void (document.title = 'Under maintenance · GurukulAI'), [])
  const m = useDb((d) => ({ ...d.settings?.maintenance, support: d.settings?.supportEmail }))
  const user = useCurrentUser()
  const navigate = useNavigate()
  const until = m.until ? new Date(m.until) : null
  const back = until && until > new Date() ? `We expect to be back by ${until.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : null
  return (
    <SystemFrame
      icon={<Wrench />}
      title="We are making GurukulAI better"
      body={
        <>
          {m.message || 'GurukulAI is being updated. Your plan, scores and progress are saved.'}
          {back && <span className="mt-2 block font-semibold text-ink">{back}</span>}
          {m.support && <span className="mt-3 block text-base text-ink-3">Questions? Write to {m.support}.</span>}
        </>
      }
      actions={
        <>
          <Button variant="secondary" size="lg" onClick={() => window.location.reload()}>
            Check again
          </Button>
          {user && (
            <Button
              variant="ghost"
              size="lg"
              onClick={() => {
                session.logout()
                navigate('/login', { replace: true })
              }}
            >
              Log out
            </Button>
          )}
        </>
      }
    />
  )
}

/** Route error boundary: 404 for unknown loader paths, 500 for crashes. */
export function RouteErrorPage() {
  const err = useRouteError()
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFoundPage />
  const detail = import.meta.env.DEV ? (err instanceof Error ? err.message : String(err)) : undefined
  return <ServerErrorPage detail={detail} />
}

/** Offline banner (SH-12), pinned to the top of every page while the browser is offline. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine)
  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-navy-950 px-4 py-2 text-sm font-semibold text-white transition-transform duration-200',
        offline ? 'translate-y-0' : '-translate-y-full',
      )}
    >
      {offline && (
        <>
          <WifiOff className="size-4" aria-hidden /> You are offline. Changes are saved on this device.
        </>
      )}
    </div>
  )
}

/** Temporary page for a screen that is still being built. */
export function Placeholder({ code, title }: { code: string; title: string }) {
  useEffect(() => void (document.title = `${title} · GurukulAI`), [title])
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600" aria-hidden>
        <Construction className="size-7" />
      </span>
      <p className="tabular text-sm font-bold tracking-widest text-primary-600">{code}</p>
      <h1 className="t-h2">{title}</h1>
      <p className="text-ink-3">This screen is being built.</p>
    </div>
  )
}
