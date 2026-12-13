# GurukulAI website: code guide

This is how the GurukulAI website code is organised and the rules every screen follows. Read it before adding or changing a screen.

The website is a **frontend only**. All data is mock data that lives in the browser (localStorage). There is no backend, no API call, no MSW and no service worker. When the real Spring Boot API is ready, the read and write helpers in `src/data/services/` are the only place that changes.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build
```

### Demo accounts

| Person | Login | Notes |
|---|---|---|
| Riya Patil, student (JEE, Class 12) | `student.jee@demo.gurukul` / `Demo@123` | Full history: 6 weekly tests, Physics plan 40 → 50 active |
| Sneha Deshmukh, student (NEET, Class 11) | `student.neet@demo.gurukul` / `Demo@123` | Parent invite pending: open `/invite/demo-invite`, or log in on the Parent tab with `9000000002` + OTP `123456` |
| Omkar Shinde, student (MHT-CET) | `student.cet@demo.gurukul` / `Demo@123` | Plan ends in 5 days |
| Sunil Patil, parent of Riya | Mobile `9000000001`, OTP `123456` | Parent login is by OTP |
| Pranay Mhaske, super admin | `admin@demo.gurukul` / `Demo@123`, then OTP `123456` | `/admin/login` |
| Kajal Ubhe, mentor | `mentor@demo.gurukul` / `Demo@123` | Sees Plan review and her students only |
| Shivam Bagal, content manager | `content@demo.gurukul` / `Demo@123` | Curriculum and content |

Any parent a student adds (at sign-up or in Settings) can log in on the Parent tab of `/login` with that mobile number and OTP `123456`; the parent account is set up on that first login. Invites work for 7 days.

Admin login is at `/admin/login`, linked from the bottom of `/login` ("GurukulAI team? Admin log in") and from the site footer ("Team login"). Five wrong passwords lock an account, as in production; unlock it with Forgot password (OTP `123456`).

The site works like the real product: switch person by logging out and logging in with another account. There is no demo switcher in the UI. To reset the sample data, clear the site's local storage (DevTools → Application → Local storage → delete `gk.db`) and reload.

## Folders

```
src/
  app/                 router, guards, shells (AppShell, AdminShell, Public, Auth, Onboarding), session expiry
  components/ui/       UI kit: Button, Badge, Card, Field/Input/Select, Modal/Drawer/Menu/Tabs, DataTable, feedback
  components/common/   GurukulAI parts: mastery, KaTeX, tasks/options/palette, status badges, Locked, charts, payment
  data/                types, the mock store, seeds, services (read and write helpers)
  features/<area>/     one folder per area; each has routes.tsx and its pages
  lib/                 cn(), formatting, mastery maths
  styles/index.css     design tokens (@theme) and base styles
```

Each area owns its own `features/<area>/` folder and its `routes.tsx`. The router imports those route lists; you do not edit the router to add a page.

## Pages

- One page per file, `export default function XPage()`. Load it lazily in the area's `routes.tsx`:

  ```tsx
  const HomePage = lazy(() => import('./HomePage'))
  export const homeRoutes: RouteObject[] = [{ path: '/home', element: <HomePage /> }]
  ```

- Set the title and back target: `usePageMeta({ title: 'Progress' })` or `usePageMeta({ title: chapter.name, back: '/learn/physics' })`. Use `hideDesktopTitle: true` when the page draws its own large heading.
- Student URLs come from `features/student/paths.ts` (`paths.chapter(c)`, `paths.practice(topicId)`, `paths.testResult(id)` …). Do not write them by hand.
- `src/features/student/home/HomePage.tsx` is the reference page. Match its quality: real data, every state, mobile first.

## Data

```tsx
const plans = useDb((d) => d.plans.filter((p) => p.studentId === user.id), [user.id])   // read; re-renders on change
db.update((d) => { d.plans.push(plan) })                                               // write; saves and refreshes all screens
```

- The logged-in user: `useUser()` inside a role layout, or `useCurrentUser()` (may be null).
- Read helpers: `data/services/students.ts` (subscription, mastery, weak topics, scores, plans …).
- The weekly loop: `data/services/loop.ts` (start or submit a test, which updates mastery, scores and drafts the next plan; approve or send back a plan; tick a task).
- Payments: `data/services/billing.ts` (`quote`, `checkCoupon`, `pay`) with the `PaymentWindow` component.
- Dates: sample data is relative to today (`data/time.ts`: `daysAgo`, `nextWeekday`, `weekdayOf` …). Never hard-code a date.
- **New collections** for an area go in that area's seed file (`data/seed/<area>.ts`):

  ```ts
  declare module '../db' { interface DB { flags: Flag[] } }
  registerSeed('flags', () => [...], 20)  // order ≥ 20 so core data exists; read it with db.peek()
  ```

  Types for those collections live in the same file. Do not edit `data/types.ts`, `data/db.ts` or `data/seed/core.ts` for one area's needs.
- Writes that matter to other people also create a notification with `notify(d, userId, {...})` (in `loop.ts`).
- There is no loading state for data (it is synchronous). Use a short `await sleep(600)` with a loading button only where the real app waits (login, OTP, payment, AI generation, saving), so the demo shows the real behaviour.

## Look and feel

- Use the tokens in `styles/index.css`. No raw hex colours in pages (charts use `SUBJECT_COLOR` / `SERIES` from `components/common/charts.tsx`).
  - Brand violet `primary-*` (600 is the main colour), navy `navy-950` for text and dark surfaces, gold `gold-500` for highlights.
  - Text: `text-ink`, `text-ink-2`, `text-ink-3`. Surfaces: `bg-page`, `bg-card`, borders `border-line`.
  - Status: `success | warning | danger | info` with `-subtle` (background) and `-text` (text) variants.
- Type: `.t-display`, `.t-h1`, `.t-h2`, `.t-h3` (Outfit); body is Inter 16 px. Numbers in tables, scores and timers get `.tabular`.
- Radius: inputs 10, buttons 12, cards 16 (`rounded-card`), hero cards `rounded-3xl`. Shadows: `shadow-card`, `shadow-raised`, `shadow-dropdown`, `shadow-modal`.
- Hero areas use `bg-brand-gradient` with white text (see the Home milestone card). Soft panels use `bg-brand-soft`.
- Icons: `lucide-react` only, 16–24 px, never emoji.
- Layout: mobile first. Student and parent pages work from 360 px up (bottom tab bar below 1024 px). Admin pages are desktop only (from 1024 px); use dense tables and side drawers.

## States every screen handles

- **Empty**: `EmptyState` with an icon, a plain sentence and the one action that fills it.
- **Locked** (student, subscription ended): wrap study and test areas in `<Locked locked={isLocked(d, id)}>` (ST-23). Scores and progress stay visible.
- **Under review / missed / expiring**: as the spec describes for each screen.
- **Errors**: inline next to the field (forms), `Banner` for page-level problems, `toast` (sonner) for confirmations: `toast.success('Plan approved')`.
- **Not found**: an unknown id in the URL shows an `EmptyState` with a way back, never a crash.

## Accessibility

- Every input has a visible label (`Field`), errors linked with `aria-describedby`, `role="alert"` on submit errors.
- Icon-only buttons have `aria-label`. Decorative icons get `aria-hidden`.
- Colour is never the only signal: mastery bands, statuses and palette states always have text or a shape.
- Keyboard: everything reachable with Tab; dialogs trap focus (Radix does this); the test player supports keyboard shortcuts.
- Respect `prefers-reduced-motion` (global CSS already shortens animations).

## Words

- Plain English, short sentences, sentence case ("Start weekly test", not "Start Weekly Test").
- Indian context: ₹ via `formatINR`, dates like "Sun, 13 Dec" via `formatWeekdayDate`, mobile numbers masked via `maskMobile`.
- No rank or percentile anywhere (spec decision 15). A student is compared only with their own target.
- AI-written notes and questions show the `AiBadge`.

## Before you finish a screen

1. `npx tsc --noEmit` passes.
2. Open it at 390 px and 1440 px wide; check every state (change the sample data in local storage `gk.db` to reach a state).
3. No console errors.
