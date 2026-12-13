import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Modal } from '@/components/ui/overlay'
import { Button } from '@/components/ui/button'
import { session, useCurrentUser } from '@/data/session'

/** Log out after this long without any activity (SH-12 "session expired"). */
const IDLE_MS = 2 * 60 * 60 * 1000
const KEY = 'gk.lastActive'

/**
 * SH-12 session expired: after a long time without activity the user is logged out and
 * asked to log in again. Activity in any tab counts.
 */
export function SessionExpiry() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const [expired, setExpired] = useState(false)
  const role = useRef(user?.role)
  if (user) role.current = user.role

  useEffect(() => {
    if (!user) return
    const touch = () => localStorage.setItem(KEY, String(Date.now()))
    const last = Number(localStorage.getItem(KEY) || 0)
    if (last && Date.now() - last > IDLE_MS) {
      session.logout()
      setExpired(true)
      return
    }
    touch()
    let throttle = 0
    const onActivity = () => {
      const now = Date.now()
      if (now - throttle > 30_000) {
        throttle = now
        touch()
      }
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'] as const
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }))
    const timer = window.setInterval(() => {
      const t = Number(localStorage.getItem(KEY) || Date.now())
      if (Date.now() - t > IDLE_MS) {
        session.logout()
        setExpired(true)
      }
    }, 60_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity))
      window.clearInterval(timer)
    }
  }, [user?.id])

  return (
    <Modal
      open={expired}
      onOpenChange={setExpired}
      title="Your session has expired"
      description="For your safety we log you out after a long time without activity. Log in again to continue where you left off."
      size="sm"
      hideClose
      footer={
        <Button
          block
          onClick={() => {
            setExpired(false)
            localStorage.removeItem(KEY)
            navigate(role.current === 'admin' ? '/admin/login' : '/login')
          }}
        >
          Log in again
        </Button>
      }
    />
  )
}
