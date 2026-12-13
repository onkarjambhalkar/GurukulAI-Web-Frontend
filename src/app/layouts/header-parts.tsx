import { Link, useNavigate } from 'react-router'
import { Bell, CircleHelp, CreditCard, LogOut, Settings, User } from 'lucide-react'
import { Avatar } from '@/components/ui/misc'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlay'
import { db, useDb } from '@/data/db'
import { session, useUser } from '@/data/session'
import { initialsOf, cn } from '@/lib/utils'
import { formatRelative } from '@/lib/format'
import { ADMIN_ROLE_LABEL } from '../nav'
import { EXAM_META } from '@/data/types'
import { NOTIFICATION_ICON } from '@/features/shared/notification-icons'

export function markAllRead(userId: string) {
  db.update((d) => d.notifications.forEach((n) => n.userId === userId && (n.read = true)))
}

/** Header bell with the latest notifications (SH-09 panel). */
export function NotificationBell({ inverse }: { inverse?: boolean }) {
  const user = useUser()
  const navigate = useNavigate()
  const items = useDb((d) => d.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.at.localeCompare(a.at)), [user.id])
  const unread = items.filter((n) => !n.read).length
  return (
    <Popover>
      <PopoverTrigger
        className={cn('relative flex size-11 items-center justify-center rounded-full transition-colors', inverse ? 'text-white hover:bg-white/10' : 'text-ink-2 hover:bg-gray-100 hover:text-ink')}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Bell className="size-[22px]" />
        {unread > 0 && <span className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-danger ring-2 ring-white" aria-hidden />}
      </PopoverTrigger>
      <PopoverContent className="w-[min(380px,calc(100vw-24px))] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="font-display text-base font-semibold">Notifications</p>
          {unread > 0 && (
            <button className="text-sm font-semibold text-primary-700 hover:underline" onClick={() => markAllRead(user.id)}>
              Mark all read
            </button>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {items.slice(0, 6).map((n) => {
            const Icon = NOTIFICATION_ICON[n.type]
            return (
              <li key={n.id}>
                <button
                  className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-gray-50', !n.read && 'bg-primary-50/40')}
                  onClick={() => {
                    db.update((d) => {
                      const x = d.notifications.find((y) => y.id === n.id)
                      if (x) x.read = true
                    })
                    if (n.to) navigate(n.to)
                  }}
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span className="text-sm font-semibold text-ink">{n.title}</span>
                      {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-600" aria-label="Unread" />}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-ink-3">{n.body}</span>
                    <span className="mt-1 block text-caption text-ink-3">{formatRelative(n.at)}</span>
                  </span>
                </button>
              </li>
            )
          })}
          {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-3">You are all caught up.</li>}
        </ul>
        <Link to="/notifications" className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-primary-700 hover:bg-gray-50">
          See all notifications
        </Link>
      </PopoverContent>
    </Popover>
  )
}

/** Avatar with the profile menu. */
export function ProfileMenu() {
  const user = useUser()
  const navigate = useNavigate()
  const sub = useDb((d) => {
    if (user.role === 'student') {
      const s = d.students.find((x) => x.userId === user.id)
      return s ? `Class ${s.classLevel} · ${EXAM_META[s.exam].name}` : ''
    }
    if (user.role === 'admin' && user.adminRole) return ADMIN_ROLE_LABEL[user.adminRole]
    return 'Parent'
  }, [user.id])
  return (
    <Menu>
      <MenuTrigger className="rounded-full outline-offset-2" aria-label="Profile menu">
        <Avatar initials={initialsOf(user.name)} />
      </MenuTrigger>
      <MenuContent className="w-64">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Avatar initials={initialsOf(user.name)} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{user.name}</p>
            <p className="truncate text-caption text-ink-3">{sub}</p>
          </div>
        </div>
        <MenuSeparator />
        <MenuItem icon={<User />} onSelect={() => navigate('/settings')}>
          Profile and settings
        </MenuItem>
        {user.role === 'student' && (
          <MenuItem icon={<CreditCard />} onSelect={() => navigate('/billing')}>
            Subscription
          </MenuItem>
        )}
        {user.role === 'parent' && (
          <MenuItem icon={<CreditCard />} onSelect={() => navigate('/parent/subscription')}>
            Subscription
          </MenuItem>
        )}
        {user.role === 'admin' && (
          <MenuItem icon={<Settings />} onSelect={() => navigate('/settings')}>
            Account settings
          </MenuItem>
        )}
        <MenuItem icon={<CircleHelp />} onSelect={() => navigate('/help')}>
          Help
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          danger
          icon={<LogOut />}
          onSelect={() => {
            const admin = user.role === 'admin'
            session.logout()
            navigate(admin ? '/admin/login' : '/login')
          }}
        >
          Log out
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
