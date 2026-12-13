# GurukulAI Website — UI Build Plan (backend shivay)

Last updated: 12 Dec 2026 · Owner: Onkar Jambhalkar
Status: **Code suru.** Branch `feat/web-app`. Website fakt frontend ahe, saglya screens mock data var chaltat (MSW nahi). Code che niyam: `docs/Web_Code_Guide.md`.

## Thodkyat

- **Kay banvayche:** React website, jithe saglya screens khare chaltat (login, test, result, plan approve…), pan **backend ani database nahi**.
- **Kase:** fakt frontend. Mock data website chya aatach ahe (`src/data/`), browser madhe (localStorage) save hoto. Page refresh kela tari data rahto. MSW / khota backend / API call nahit.
- **Nantar:** Spring Boot backend tayar zala ki fakt `src/data/services/` madhle read/write functions API call kartil. Screens badlavya lagnar nahit.
- **Pahila demo:** December 2026 madhe, Vercel link var. Scope: Login/Register + Student cha mukhya loop.
- **Kaam kadhi suru:** Figma (kamit kami Auth + Student core screens) tayar zala ani Onkar ne "start" mhatla ki.

## Tharlele nirnay

| Vishay | Nirnay |
| --- | --- |
| Bhasha (code) | TypeScript |
| Screens cha kram | Mukhya loop aadhi: Auth → Student → Admin plan approve → Parent → baki |
| UI chi bhasha | Fakt English |
| Mock data | Saglya chapters chi list, ani **pratyek chapter madhe thoda content** (chhoti note + 3–4 prashna) |
| Demo | Vercel link (free). Pratyek PR la vegli preview link |
| API format | **Backend team tharvel.** Toparyant aamhi andajane banvto (khali "API" section pahaa) |
| Pahila demo | December 2026 |
| Junya command che files | Kadhun takle (package.json, node_modules, rikami branch). Atta fakt `docs/` ahe |

## Ajun baki prashna

| # | Prashna | Kadhi lagel | Kon sangel |
| --- | --- | --- | --- |
| 1 | Website var kon kon kaam karnar? | Phase 0 chya aadhi | Onkar |
| 2 | Figma kontya component kit madhe? (shadcn/ui, Material 3, custom) | Phase 0 chya aadhi | Figma banvnara |
| 3 | Figma chi link, ani konti screens tayar ahet | Start chya divshi | Figma banvnara |
| 4 | December demo chi nakki tarikh | Atta, mhanje kaam mojun basavta yeil | Onkar / guide |
| 5 | Backend team API format kadhi deil? | Phase 3 chya aadhi changla | Backend team |
| 6 | Logo | Phase 0 (tovar text logo "GurukulAI") | Team |
| 7 | NCERT / Maharashtra Board text chi permission | Textbook reader (ST-09) sathi. Tovar "sample text" | Guide (Prof. Nevase) |
| 8 | Prashna ani notes barobar ahet he kon tapasnar? (Physics/Chem/Maths/Bio) | Mock data banvtana | Team |

Prashna 2 cha uttar yeiparyant plan **shadcn/ui** var dharla ahe. Kit vegla nighala tar fakt `components/ui` badlel.

## Tech stack

| Kay | Kashasathi | Ka |
| --- | --- | --- |
| Vite + React + TypeScript | Website | Fast, sopa setup |
| Tailwind CSS | Styling | Spec madhle colours, spacing sarkhe tokens banvta yetat |
| shadcn/ui (Figma kit nusar badlu shakto) | Button, input, dialog, table… | Code aaplya repo madhe rahto, design nusar badalta yeto |
| React Router | Pages ani URL | Spec madhle routes (`/home`, `/tests/:id/attempt`…) tasech |
| Mock data store (`src/data/db.ts`) | Saglya screens cha data, localStorage madhe | Backend nahi; `useDb()` ne vachaycha, `db.update()` ne badlaycha |
| React Hook Form + Zod | Forms ani validation | Register, OTP, question editor |
| KaTeX | Formula (Physics/Maths) | Spec madhe tharla ahe |
| Recharts | Graph (progress, score trend) | Sopa, React sathi |
| Lucide | Icons | Spec madhe tharla ahe |
| hls.js | Video (ST-11) | GCS var HLS video yenar ahet |

Font: Inter. Colours, mastery bands, breakpoints: spec cha "Design system" section (ani Figma) madhun.

## Backend shivay website kashi chalel

```
Atta:
Screen  →  src/data/services/ (functions)  →  mock store (src/data/db.ts, localStorage)

Nantar:
Screen  →  src/data/services/ (functions)  →  fetch("/api/...")  →  Spring Boot backend  →  PostgreSQL
```

- **Pahilyanda website ughadli ki** sample data (seed) localStorage madhe bharla jail.
- **OTP:** nehmi `123456`. Screen var hint nahi (website khari distey); demo accounts `docs/Web_Code_Guide.md` madhe.
- **Payment (Razorpay):** khota checkout popup: "Success" kiva "Fail" nivadta yeil. Paise lagat nahit.
- **AI plan:** spec madhle khare formula vaparun mock planner chalel:
  - mastery update: m ← m + α·d·(c − m), α = 0.3
  - priority: P = w·(1 − m)·r
  - target m* = 0.75, milestones 30 → 50 → 70

  Mhanje test dilyavar mastery ani plan kharokhar badltat, demo khara vatel.
- **Teen roles ekmekanshi jodlele:** student ne test dili → navin plan "Approval pending" → admin login karun approve karto → student la navin plan disto. Parent la tech progress disto.
- **Dev toolbar** (fakt mock mode madhe, kopryat chhota button):
  - role badla (Student / Parent / Admin) ek click madhe
  - "Aaj test day banav" (weekly test lagech demo karta yava mhanun)
  - demo data reset
- **Lakshat theva:** data pratyek browser madhe vegla rahto. Demo kartana ekach browser vapara. Guide ne aaplya phone var link ughdali tar tyancha data veglach asel (te pan chalel, demo accounts tithe pan astil).

### Demo accounts (sagle khote)

| Role | Login | Password / OTP |
| --- | --- | --- |
| Student (JEE) | student.jee@demo.gurukul | Demo@123 |
| Student (NEET) | student.neet@demo.gurukul | Demo@123 |
| Student (CET, PCM) | student.cet@demo.gurukul | Demo@123 |
| Parent | Mobile 90000 00001 | OTP 123456 |
| Admin (Super admin) | admin@demo.gurukul | Demo@123, OTP 123456 |
| Mentor | mentor@demo.gurukul | Demo@123, OTP 123456 |

Admin tables bharlele disavet mhanun ~20 khote students (navani, progress, test history sobat) pan astil.

## Mock data plan

| Data | Kiti |
| --- | --- |
| Syllabus | JEE (PCM), NEET (PCB), CET (PCM / PCB), Class 11 ani 12 che **sagle chapters ani topics**, weightage sobat |
| Notes | Pratyek chapter la 1 chhoti note: key ideas, 2–3 formulas (KaTeX), 1 solved example |
| Prashna | Pratyek chapter la 3–4 prashna (MCQ, jamel tithe 1 numerical): uttar, solution steps, chukichya options che karan, difficulty |
| Textbook (ST-09) | Permission yeiparyant "sample text" |
| Video (ST-11) | Saglya chapters sathi ekach free sample video |
| Weekly test | Student chya focus topics madhun prashna nivadun (kharya logic sarkha) |
| Students | ~20 khote students + 1 parent link |

**Kaam kiti:** ~100 chapters × 3–4 prashna ≈ **350–400 prashna**. He haatane lihayla khup vel lagel. Mhanun:

1. Prashna ani notes AI chya madatine JSON madhe banvu.
2. Team (prashna 8) thode thode tapasel.
3. December demo madhe je chapters dakhvnar, te **aadhi purna ani barobar**. Baki chapters halu halu bharu.

## Phases

Divas = kaam che divas, ek manus Claude chya madatine kaam karto ase dharun. Team vadhli tar Phase 3–5 ekach veli chalu shaktat.

### Phase 0 — Setup (1–2 divas)

- Vite + React + TS project, folder structure (khali pahaa)
- Figma / spec madhun tokens: colours, font, spacing, mastery band colours
- Teen layouts: Student, Parent, Admin (admin sidebar, kamit kami 1280 px)
- Route guards: chukichya role la 403 page
- Mock data store + seed (MSW nahi, floating demo toolbar nahi)
- `.gitignore`, README UTF-8 madhe, Vercel var pahila deploy
- **Done kevha:** Vercel link ughadte, teen role che rikame layouts distat

### Phase 1 — Login ani onboarding (2 divas)

- SH-03 Login, SH-04 Register (3 steps), SH-05 OTP, SH-06 Forgot password, SH-08 Admin login, SH-12 system pages (403/404)
- ST-01 Choose exam, ST-02 Choose plan, ST-03 Payment (khota Razorpay), ST-04 Syllabus ani starter plan
- **Done kevha:** navin student register → OTP → exam → payment → Home paryant pohochto

### Phase 2 — Student mukhya loop (6–8 divas)

- ST-05 Home
- Learn: ST-06 Subjects, ST-07 Chapters, ST-08 Chapter hub, ST-09 Textbook, ST-10 Notes, ST-11 Video
- Practice: ST-12 Practice, ST-13 Practice summary
- Tests: ST-14 Tests, ST-15 Instructions, ST-16 Test player (exam palette, timer, autosave), ST-17 Result, ST-18 Answer review
- Plan: ST-19 My plan, ST-20 Milestone outcome
- ST-21 Progress (vel asel tar; nahitar Phase 5)
- **Done kevha:** student shikto → practice → weekly test → result madhe mastery badalte → navin plan "pending" disto

### ★ December demo checkpoint (Phase 0 + 1 + 2)

Ekun **9–12 kaam che divas**. Udaharan: Figma 16 Dec la milala tar demo ~29–31 Dec. Mhanun:

- Figma banvnaryala sanga: **aadhi Auth + Student core screens** purna kara. Baki Figma nantar chalel, aamhi tovar code suru karu.
- Vel kami padla tar ST-09, ST-11, ST-18, ST-20, ST-21 sadhya swarupat dakhvu.
- Vel urla tar AD-10 / AD-11 (plan approve) pan demo madhe, mhanje purna loop disel.

### Phase 3 — Admin: plan approve (2–3 divas)

- AD-01 Dashboard (KPI ani queues, sadhya)
- AD-10 Plan review queue, AD-11 Plan review detail (Approve / Edit / Send back to AI)
- AD-13 Students, AD-14 Student 360 (halke)
- **Done kevha:** admin ne approve kela ki student la navin plan disto

### Phase 4 — Parent (3 divas)

- SH-07 Parent invite (consent + SMS OTP)
- PA-01 Overview, PA-02 Daily activity, PA-03 Results, PA-04 Test summary, PA-05 Study plan, PA-06 Subscription (khota payment), PA-07 Weekly report
- **Done kevha:** parent la mulacha khara (mock) progress disto, kahi edit karta yet nahi

### Phase 5 — Baki screens (8–10 divas)

- Shared: SH-01 Landing, SH-02 Pricing, SH-09 Notifications, SH-10 Settings, SH-11 Help
- Student: ST-21 (rahilyas), ST-22 Subscription, ST-23 Locked pattern
- Admin: AD-02 Syllabus, AD-03 Exam patterns, AD-04 Content library, AD-05 Notes editor, AD-06 Question bank, AD-07 Question editor, AD-08 AI studio (khote jobs), AD-09 Flagged items, AD-12 Weekly tests, AD-15 Parents, AD-16 Pricing, AD-17 Payments, AD-18 Reports, AD-19 Activity log, AD-20 Team and roles, AD-21 Settings

### Phase 6 — Polish (3–4 divas)

- Responsive: 360 / 768 / 1024 / 1440
- Accessibility: keyboard, focus, contrast, screen reader labels
- Pratyek screen la loading, empty, error states (spec cha "UI states" section)
- Speed: mothe pages lazy load

**Ekun andaj:** ~33–42 kaam che divas ek mansala. Team asel tar kami.

## Folder structure (planned)

```
src/
  app/            router, providers, layouts (student / parent / admin), route guards
  data/           types.ts, db.ts (mock store), seed/ (sample data), services/  ← backend aala ki fakt services badlayche
  features/
    auth/  onboarding/  learn/  practice/  tests/  plan/  progress/
    parent/  admin/
  components/
    ui/           shadcn/ui (kiva Figma kit che) components
    common/       MasteryBar, Formula (KaTeX), QuestionCard, TestPalette, EmptyState…
  lib/            mastery.ts (formulas), planner.ts, format, utils
  styles/         tokens.css
public/
  brand/          logo
```

## API (backend team sathi)

Backend team format tharvel. Tovar khalil endpoints **andajane** banvto. Sagle calls `src/api/` madhe ani sagle data types `src/api/types.ts` madhe thevu. Mhanje format aala ki fakt hi ek jaga badlavi lagel, screens nahi.

**Backend team la vinanti:** format lavkar dya, kamit kami Auth, Tests ani Plans cha. Khalchi list tumhala suruvat mhanun vaparta yeil.

| Method | Path (draft) | Screen |
| --- | --- | --- |
| POST | /api/auth/register | SH-04 |
| POST | /api/auth/otp/send | SH-03 (parent), SH-05, SH-06 |
| POST | /api/auth/otp/verify | SH-05 |
| POST | /api/auth/login | SH-03, SH-08 |
| POST | /api/auth/password/reset | SH-06 |
| GET | /api/me | Saglikade |
| GET | /api/exams/:exam/syllabus | ST-04, ST-06, ST-07 |
| GET | /api/chapters/:id | ST-08 |
| GET | /api/chapters/:id/notes · /textbook · /video | ST-09, ST-10, ST-11 |
| POST | /api/practice/sessions | ST-12 |
| POST | /api/practice/sessions/:id/answers | ST-12 |
| GET | /api/practice/sessions/:id/summary | ST-13 |
| GET | /api/tests | ST-14 |
| POST | /api/tests/:id/attempts | ST-15, ST-16 |
| PUT | /api/attempts/:id/answers/:questionId | ST-16 (autosave) |
| POST | /api/attempts/:id/submit | ST-16 |
| GET | /api/attempts/:id/result | ST-17, ST-18 |
| GET | /api/mastery | ST-05, ST-21 |
| GET | /api/plans/current | ST-05, ST-19 |
| PATCH | /api/plans/current/tasks/:taskId | ST-19 |
| POST | /api/payments/orders | ST-03, PA-06 |
| GET | /api/admin/plans?status=pending | AD-10 |
| GET | /api/admin/plans/:id | AD-11 |
| POST | /api/admin/plans/:id/approve · /send-back | AD-11 |
| GET | /api/parent/children/:id/overview | PA-01 |

Baki admin ani parent endpoints Phase 3–5 madhe add karu.

## Git ani team che niyam

- `main` protected ahe. Fakt Onkar merge karto.
- Pratyek kaamasathi vegli branch, screen ID sobat: `feat/st-05-home`, `feat/sh-03-login`
- PR madhe screen ID ani screenshot. Vercel preview link aapoaap yeil
- `.env` kadhich commit karaycha nahi (repo public ahe). Mock mode la secrets lagat nahit
- Commit / push fakt Onkar sangel tevha

## Start karnyapurvi checklist (Onkar sathi)

- [ ] Figma link (kamit kami Auth + Student core screens tayar)
- [ ] Figma kit kalvla (prashna 2)
- [ ] Web team che nav (prashna 1)
- [ ] December demo chi tarikh (prashna 4)
- [ ] Vercel account (GitHub ne login, Hobby plan free)
- [ ] Backend team la API format vicharla (prashna 5)
- [ ] Claude la "start" sangitla

## Dhoke ani upay

| Dhoka | Upay |
| --- | --- |
| Figma ushira → December demo ushira | Aadhi core screens che Figma, baki nantar |
| 350–400 prashna banvayla vel | AI ne JSON banvu, team tapasel, demo che chapters aadhi |
| Backend format nantar vegla nighel | Sagle API ekach jagi (`src/api/`), screens la dhakka nahi |
| Data pratyek browser madhe vegla | Demo ekach browser madhe, dev toolbar madhe "Reset" |
| Textbook permission nahi milali | Sample text / aaplya shabdat notes |
| Vercel Hobby fakt non-commercial | College project sathi chalel. Khara launch kartana paid plan kiva GCP |
