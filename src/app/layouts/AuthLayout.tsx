import { Suspense } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { CalendarCheck, ChartNoAxesColumnIncreasing, ShieldCheck, Sparkles } from 'lucide-react'
import { Logo } from '@/components/ui/misc'
import { Spinner } from '@/components/ui/feedback'

const POINTS = [
  { icon: Sparkles, title: 'A plan made for you', body: 'Your weak topics decide what you study next, not a fixed timetable.' },
  { icon: CalendarCheck, title: 'One test a week', body: 'On the day you choose. Every result updates your plan.' },
  { icon: ChartNoAxesColumnIncreasing, title: 'Progress you can see', body: 'Mastery for every topic, and milestones from 30 to 70 marks.' },
]

/**
 * Login, register, OTP, forgot password, invite (SH-03 to SH-07) and admin login (SH-08).
 * Brand panel on the left from 1024 px; the form sits on its own on smaller screens.
 */
export function AuthLayout() {
  const { pathname } = useLocation()
  const admin = pathname.startsWith('/admin')
  return (
    <div className="grid min-h-dvh bg-page lg:grid-cols-[minmax(420px,5fr)_7fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[420px] rounded-full bg-primary-600/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-[380px] rounded-full bg-gold-500/20 blur-3xl" />
        <Link to="/" className="relative w-fit" aria-label="GurukulAI home">
          <Logo variant="compact" onDark className="h-9" />
        </Link>
        {admin ? (
          <div className="relative max-w-md space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white/90">
              <ShieldCheck className="size-4" aria-hidden /> Admin console
            </span>
            <h1 className="font-display text-[40px] font-semibold leading-[48px]">Run the learning loop.</h1>
            <p className="text-lg leading-relaxed text-white/70">Curriculum, content, plan review and payments in one place. Access is for the GurukulAI team only.</p>
          </div>
        ) : (
          <div className="relative max-w-md space-y-8">
            <div className="space-y-4">
              <h1 className="font-display text-[40px] font-semibold leading-[48px]">
                A personal mentor for <span className="text-gold-500">JEE, NEET and CET</span>
              </h1>
              <p className="text-lg leading-relaxed text-white/70">Learn, practise, take your weekly test and get a new plan, every week.</p>
            </div>
            <ul className="space-y-5">
              {POINTS.map((p) => (
                <li key={p.title} className="flex gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-500">
                    <p.icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-semibold">{p.title}</span>
                    <span className="block text-sm leading-relaxed text-white/65">{p.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="relative text-caption text-white/45">© {new Date().getFullYear()} GurukulAI</p>
      </aside>

      <main id="main" className="flex min-h-dvh flex-col items-center px-4 py-8 sm:px-6 lg:justify-center lg:py-12">
        <Link to="/" className="mb-8 lg:hidden" aria-label="GurukulAI home">
          <Logo variant="compact" className="h-10" />
        </Link>
        <div className="w-full max-w-[460px]">
          <Suspense
            fallback={
              <div className="flex h-80 items-center justify-center">
                <Spinner className="size-8 text-primary-600" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
