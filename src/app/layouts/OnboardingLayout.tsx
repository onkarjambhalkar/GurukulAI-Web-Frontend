import { Suspense } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Check, LogOut } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { Spinner } from '@/components/ui/feedback'
import { session, useUser } from '@/data/session'
import { useDb } from '@/data/db'
import { cn } from '@/lib/utils'
import { PageMetaProvider } from '../page-meta'

const STEPS = [
  { label: 'Exam', path: '/onboarding/exam' },
  { label: 'Plan', path: '/onboarding/plan' },
  { label: 'Payment', path: '/checkout' },
  { label: 'Start', path: '/onboarding/syllabus' },
]

/**
 * First-login steps ST-01 to ST-04. The checkout page (ST-03) also uses this layout for
 * renewals; then the steps are hidden and a "Back" link returns to the subscription page.
 */
export function OnboardingLayout() {
  const user = useUser()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const done = useDb((d) => d.students.find((s) => s.userId === user.id)?.onboarding === 'done', [user.id])
  const current = Math.max(0, STEPS.findIndex((s) => pathname.startsWith(s.path)))

  return (
    <PageMetaProvider>
      <div className="min-h-dvh bg-page">
        <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-4 sm:px-6">
            {done ? (
              <button onClick={() => navigate(-1)} className="-ml-2 flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-gray-100" aria-label="Back">
                <ArrowLeft className="size-5" />
              </button>
            ) : null}
            <Link to={done ? '/home' : pathname} aria-label="GurukulAI">
              <Logo variant="compact" className="h-9" />
            </Link>
            {!done && (
              <ol className="mx-auto hidden items-center gap-2 md:flex" aria-label="Setup steps">
                {STEPS.map((s, i) => (
                  <li key={s.path} className="flex items-center gap-2">
                    <span
                      aria-current={i === current ? 'step' : undefined}
                      className={cn(
                        'flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold',
                        i === current ? 'bg-primary-50 text-primary-700' : i < current ? 'text-ink' : 'text-ink-3',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-6 items-center justify-center rounded-full text-caption',
                          i < current ? 'bg-success text-white' : i === current ? 'bg-primary-600 text-white' : 'border border-line-strong',
                        )}
                      >
                        {i < current ? <Check className="size-3.5" aria-label="Done" /> : i + 1}
                      </span>
                      {s.label}
                    </span>
                    {i < STEPS.length - 1 && <span className={cn('h-px w-8', i < current ? 'bg-success' : 'bg-line-strong')} aria-hidden />}
                  </li>
                ))}
              </ol>
            )}
            <button
              onClick={() => {
                session.logout()
                navigate('/login')
              }}
              className="ml-auto flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-ink-2 hover:bg-gray-100 md:ml-0"
            >
              <LogOut className="size-4" aria-hidden /> Log out
            </button>
          </div>
          {!done && (
            <div className="px-4 pb-3 md:hidden">
              <p className="text-caption font-semibold text-ink-3">
                Step {current + 1} of {STEPS.length} · {STEPS[current].label}
              </p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5" aria-hidden>
                {STEPS.map((s, i) => (
                  <span key={s.path} className={cn('h-1.5 rounded-full', i <= current ? 'bg-primary-600' : 'bg-gray-200')} />
                ))}
              </div>
            </div>
          )}
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
          <Suspense
            fallback={
              <div className="flex h-80 items-center justify-center">
                <Spinner className="size-8 text-primary-600" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </PageMetaProvider>
  )
}
