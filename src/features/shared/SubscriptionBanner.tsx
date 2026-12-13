import { Link } from 'react-router'
import { Banner } from '@/components/ui/feedback'
import { buttonClasses } from '@/components/ui/button'
import { useDb } from '@/data/db'
import { useUser } from '@/data/session'
import { subscriptionOf } from '@/data/services/students'
import { formatDate } from '@/lib/format'

/** Student-wide banner when the plan is expiring or has expired (spec: locked state keeps a Renew banner). */
export function SubscriptionBanner() {
  const user = useUser()
  const sub = useDb((d) => subscriptionOf(d, user.id), [user.id])
  if (sub.status === 'active' || sub.status === 'none') return null
  const expired = sub.status === 'expired'
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pt-4 sm:px-6 lg:px-8">
      <Banner
        tone={expired ? 'locked' : 'warning'}
        title={expired ? 'Your plan has ended' : `Your plan ends in ${sub.daysLeft} ${sub.daysLeft === 1 ? 'day' : 'days'}`}
        action={
          <Link to="/billing" className={buttonClasses(expired ? 'inverse' : 'primary', 'sm')}>
            Renew plan
          </Link>
        }
      >
        {expired
          ? 'Notes, videos, practice and tests are locked. Your scores and progress are saved.'
          : `Renew before ${formatDate(sub.expiresAt!, { day: 'numeric', month: 'short' })} so your plan and weekly tests continue without a break.`}
      </Banner>
    </div>
  )
}
