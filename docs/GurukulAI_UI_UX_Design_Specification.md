# GurukulAI — UI/UX Design Specification

Last updated: 12 Dec 2026 · Owner: Onkar Jambhalkar

## Product overview

GurukulAI gives every Class 11–12 JEE, NEET and MHT-CET aspirant a personal loop: study, practise, take a weekly test, get a new plan. Three roles use it: **Student** learns, **Parent** watches (view only), **Admin** runs everything.

**Problem it solves.** Coaching batches of 60–200 move at one pace. Feedback stops at one aggregate score, practice papers repeat, and multi-year coaching is costly.

**What the UI must deliver**

| # | Capability | Where it lives in the UI |
| --- | --- | --- |
| 1 | Full PCMB syllabus as textbook chapter, simple exam-oriented notes and video lecture | Student › Learn |
| 2 | Unlimited, verified practice questions per topic | Student › Practice |
| 3 | Chapter tests, weekly subject-wise tests and a weekly combined test in real exam pattern | Student › Tests |
| 4 | Topic-wise mastery and a ranked list of weak topics | Student › Progress, Parent › Results |
| 5 | Milestone study plan (e.g. 30 → 50 → 70 marks), approved by admin or mentor before the student sees it | Student › My plan, Admin › Plan review |
| 6 | Subscription per exam; an inactive user keeps only dashboard and score | Student › Billing, Admin › Subscriptions |

**Scope v1:** 11th and 12th PCMB (NCERT for JEE and NEET, Maharashtra Board for CET); JEE Main, NEET-UG and MHT-CET patterns; MCQ and numerical answers; English medium; a Flutter app for Android and a React website (this repo), both on the same API.

**Out of scope v1:** descriptive answer grading, live video classes, regional languages, JEE Advanced-level problems, an iOS app, rank or percentile.

**Sources:** BE Project Review-3 deck (26 Oct 2026), the *GurukulAI Complete System Flow* diagram, and the team's answers on 12 Dec 2026 (see Decisions at the end).

## System architecture

Every screen, in the Flutter app and on the React website, calls one Spring Boot REST API; the user's role in the login token decides what it may see. Behind the API, five services do the work, and AI output passes a check before any student sees it. It runs on Google Cloud (Cloud Run, Cloud SQL, Cloud Storage).

![System architecture: one API serves all three roles; AI output is checked first](images/01-system-architecture.png)

A test answer runs through the last three services: the assessment service scores it, the mastery tracker updates each topic, and the planner rebuilds the plan.

**What this means for the UI**

- **One login, three homes.** After login the app or website reads the role and opens `/home`, `/parent` or `/admin`; a wrong-role URL shows SH-12 (403).
- **Results arrive in steps.** ST-17 shows the score at once; its plan card says whether the new plan is ready or waiting for admin approval.
- **AI content is labelled.** Students see an AI badge and Report a problem on notes and questions; admins see verification status on every item.
- **Practice must feel instant.** Verified variants come from the Redis cache, so a short skeleton is enough; never a long spinner.

## Users and roles

Three roles share one product but see three different apps: the Student does everything, the Parent reads and may pay for the subscription, the Admin controls every input the student sees. The deck's Mentor/Teacher is a role inside the admin console: a mentor sees only Plan review and their assigned students.

| Role | Who | Device and context | Main goal | Biggest pain today |
| --- | --- | --- | --- | --- |
| Student | Class 11–12, preparing for JEE Main, NEET-UG or MHT-CET, often outside metros | Android phone on 4G; laptop sometimes; 2–4 hours a day after school or coaching | Raise marks milestone by milestone (30 → 50 → 70) | Does not know which topic to fix next; practice papers run out |
| Parent | Pays for the subscription; contact given by the student at registration | Phone, checks a few times a week; may be less comfortable with English and tech | Know the child is studying and improving | One score per month tells them nothing |
| Admin (incl. mentor) | Project team or institute staff | Desktop, 1280 px and wider, long working sessions | Keep syllabus, content, AI output, plans and subscriptions correct | AI content can be wrong; plans need a human check |

**Permission matrix**

| Capability | Student | Parent | Admin |
| --- | --- | --- | --- |
| Create account | Self-register with mobile OTP | Invited through the parent contact the student gave; confirms consent with mobile OTP | Created by another admin |
| Read textbook, notes, watch videos | Yes, with active subscription | No | Manage and preview |
| Practise and take tests | Yes, with active subscription | No | Preview only |
| Scores, mastery, weak topics | Own | Child's, view only | All students |
| Study plan and target | Own, view and tick tasks | Child's, view only | All; approve, edit, reject |
| Daily activity | Own | Child's, view only | All, with audit log |
| Subscription | Buy, renew, see invoices | See status; pay or renew | Create plans, see payments |
| Syllabus, exam pattern, weightage | No | No | Full control |
| Notes, videos, question bank, AI generation | Report a problem | No | Full control |
| Users and roles | Own profile | Own profile | Full control |

**Inactive subscription rule** (system flow): the student keeps the dashboard and score only. Notes, videos, practice and tests show as locked, with a Renew action.

## Information architecture

After one shared entry, each role lands in its own app with its own navigation: 23 student screens, 7 parent screens and 21 admin screens, plus 12 shared ones and 5 app-only screens in the Flutter app (see Platforms). Each box below is a navigation item; the lines under it are the screens it opens.

![Sitemap: one shared entry, then three separate apps by role](images/02-sitemap.png)

In the Flutter app and on narrow web screens, student and parent use a bottom tab bar with the profile menu in the header; on the website from 1024 px it becomes a left sidebar. The admin console, website only, uses a collapsible left sidebar grouped exactly as shown.

## Platforms: Flutter app and React website

Two clients share one design system and one API: the **Flutter app** for Android only in v1 (no iOS), where students and parents use GurukulAI day to day, and the **React website** (this repo), which also carries the admin console. A screen keeps the same ID on both, so one Figma section and one GitHub issue per screen cover both builds.

**Which screens ship where**

| Area | Flutter app (Android) | React website |
| --- | --- | --- |
| Public pages: SH-01 Landing, SH-02 Pricing | No; the app opens on APP-01 and APP-02 | Yes |
| Auth and onboarding: SH-03 to SH-07, ST-01 to ST-04 | Yes | Yes |
| Student: ST-05 to ST-23 | Yes, the main place to study | Yes |
| Parent: PA-01 to PA-07 | Yes | Yes |
| Admin: SH-08, AD-01 to AD-21 | No | Yes, desktop only |

**App-only screens**

| ID | Screen | What it does |
| --- | --- | --- |
| APP-01 | Splash | Logo while the saved login is checked; opens Welcome or Home |
| APP-02 | Welcome | Three short slides on the weekly loop, then Login or Register |
| APP-03 | Notification permission | Asks before the first reminder, with the reason in one line ("We remind you before weekly tests") |
| APP-04 | Downloads | This week's plan, notes and a question set saved for offline use; answers sync when back online |
| APP-05 | Update required | Blocks an app version the API no longer supports, with a Play Store button |

**Platform conventions**

| Topic | Flutter app | React website |
| --- | --- | --- |
| Navigation | Material 3 navigation bar with the 5 role tabs; Android back button and gesture behave as expected | Left sidebar from 1024 px, bottom tab bar below it; every route works as a deep link and with browser back |
| Theme | Tokens become one `ThemeData`: `ColorScheme`, `TextTheme`, spacing constants | Tokens become CSS variables and the Tailwind theme |
| Notifications | Push notifications plus the in-app list | In-app list plus email and SMS |
| Offline | APP-04 downloads; test answers queue on the device | Offline banner; answers kept in browser storage until they sync |
| Test player (ST-16) | Full screen, screen kept awake, back gesture asks to confirm | Full window, leave-page warning, keyboard shortcuts |
| Payments (ST-03, PA-06) | Razorpay Android checkout | Razorpay web checkout |
| Video (ST-11) | HLS stream from Google Cloud Storage in a Flutter video player | Same HLS stream in a web player |
| Formulas | A Flutter math renderer matched to KaTeX output | KaTeX |
| Icons | Lucide Flutter package | Lucide React package |

**One token source for both**

Every colour, type style and spacing value is defined once as a Figma variable and exported to both codebases, so a change happens in one place.

| Design token | Flutter | React |
| --- | --- | --- |
| primary/600 | `ColorScheme.primary` | `--color-primary-600`, Tailwind `primary-600` |
| text/primary | `ColorScheme.onSurface` | `--color-text-primary` |
| surface/page | `ColorScheme.surface` | `--color-surface-page` |
| danger | `ColorScheme.error` | `--color-danger` |
| Body 16 / 24 | `TextTheme.bodyLarge` | Tailwind `text-base` |
| Spacing 4, 8, 12 … 64 | One Dart constants file | Tailwind spacing scale |

Component names match too: `MasteryBar` in Figma is `MasteryBar` in Dart and in React.

## Shared screens

Twelve screens are shared by all roles or sit before login. Student and parent use one login page; admin has a separate, unlinked login URL on the website. SH-01 and SH-02 exist on the website only.

| ID | Screen and route | What it shows | Actions | States to design |
| --- | --- | --- | --- | --- |
| SH-01 | Landing `/` | Hero ("A personal mentor for JEE, NEET and CET"), how it works in 4 steps (Learn → Practise → Weekly test → New plan), exam cards, features, a "For parents" band, FAQ, footer | Register, Login, See plans | Default; mobile nav drawer |
| SH-02 | Pricing `/pricing` | One plan card per exam (JEE / NEET / CET): valid for 1 year or until the exam date, price (sample until set in AD-16), what is included | Choose plan (goes to register if logged out) | Default; selected plan |
| SH-03 | Login `/login` | Two tabs: **Student** (email or mobile + password) and **Parent** (mobile + OTP) | Login, Forgot password, Register | Empty, filled, loading, wrong details (inline error), account locked |
| SH-04 | Register `/register` | 3-step form with progress bar. 1 Account: name, email, mobile, password. 2 Study: class (11/12), exam (JEE/NEET/CET); CET also asks for the group (PCM or PCB). 3 Parent: parent name, parent mobile, parent email, consent checkbox | Next, Back, Submit (sends an SMS OTP to the student's mobile) | Field errors, mobile or email already used, password strength meter |
| SH-05 | OTP verify `/verify` | 6 digit boxes, masked mobile or email (shows where the OTP went), resend timer | Verify, Resend after 30 s, Edit number | Wrong OTP (back to form per system flow), expired OTP, too many tries |
| SH-06 | Forgot password `/forgot-password` | Email or mobile → OTP sent to that channel (SMS or email) → new password + confirm | Send OTP, Verify, Save | OTP sent, password rules unmet, success → Login |
| SH-07 | Parent invite `/invite/:token` | Child's name, class, exam; consent text; parent verifies their mobile with an SMS OTP, which records consent and sets up OTP login | Accept, Not my child | Valid, expired link, already accepted |
| SH-08 | Admin login `/admin/login` | Email + password, then OTP as a second step | Login | Wrong details, locked, OTP step |
| SH-09 | Notifications `/notifications` | Bell panel in the header + full page; grouped Today / Earlier; types: plan ready, weekly test due, result out, subscription expiring | Open item, Mark all read | Unread dot, empty |
| SH-10 | Profile and settings `/settings` | Personal details, password, notification preferences (email, SMS), linked accounts (student ↔ parent); students also set their weekly test day | Save, Change password, Log out | Saved toast, validation errors |
| SH-11 | Help `/help` | FAQ by topic, contact form, report a problem | Submit ticket | Sent confirmation |
| SH-12 | System pages | 403 (wrong role), 404, 500, offline banner, session expired modal, maintenance | Go home, Retry, Login again | One frame each |

**Rules for every form:** label above the field, error text under it in plain words, never colour alone; the mobile field fixes +91 and takes 10 digits; the password needs 8+ characters with a letter and a number; submit buttons show a spinner and lock while waiting.

## Student screens

The student app has 23 screens built around one question: what should I do next to gain marks? Navigation: **Home · Learn · Tests · My plan · Progress** (bottom tab bar on mobile, left sidebar on desktop). Practice opens from a chapter, a plan task or a weak topic, so it always knows its topic.

| ID | Screen and route | What it shows | Actions | States to design |
| --- | --- | --- | --- | --- |
| ST-01 | Choose exam `/onboarding/exam` | First login only. Cards for JEE Main (PCM), NEET-UG (PCB), MHT-CET (PCM or PCB group), pre-selected from registration | Continue | Selected, changed |
| ST-02 | Choose plan `/onboarding/plan` | The one plan for the chosen exam: valid for 1 year or until the exam date, price (sample in designs), inclusions | Continue to pay | Coupon field |
| ST-03 | Payment `/checkout` | Order summary, Razorpay checkout (UPI, card, netbanking), result page | Pay, Retry, Change plan | Success, failed (back to plan, per system flow), pending |
| ST-04 | Syllabus and starter plan `/onboarding/syllabus` | Full syllabus tree (labelled NCERT or Maharashtra Board), chapter weightage, "Your starter plan: Chapter 1" (the same for every student; no diagnostic test), weekly test day picker | Pick test day, Start Chapter 1 | Loading, ready |
| ST-05 | Home `/home` | Milestone card, today's tasks, continue learning, weak topics, last weekly test, quick links | Start task, Practise topic, Open result | New user, active, plan under review, locked |
| ST-06 | Subjects `/learn` | Subject cards: chapters done, average mastery | Open subject | Locked |
| ST-07 | Chapters `/learn/:subject` | Chapter list: weightage, mastery bar, status (not started, in progress, done), Class 11/12 filter | Open chapter, Search | Empty search |
| ST-08 | Chapter hub `/learn/:subject/:chapter` | Five options A–E (textbook, notes, video, practice, chapter test) + topic list with mastery | Open any option | Locked, suggested next step |
| ST-09 | Textbook reader `…/textbook` | The chapter as the book itself: NCERT for JEE and NEET, Maharashtra Board for CET. The team enters the book text as structured content (headings, paragraphs, formulas, figures, examples), shown with the book name; no scanned screenshots and no outside links. Table of contents, reading progress | Next section, Mark as read | Loading, resume position |
| ST-10 | Notes `…/notes` | Short exam-oriented notes: key ideas, formulas (KaTeX), solved example | Mark as read, Report a problem, Practise this | AI badge, reported |
| ST-11 | Video lecture `…/video` | Player streaming from Google Cloud Storage, chapter timestamps, quality picker, related notes | Play, Resume, Speed | Buffering, low data mode, ended → Practise |
| ST-12 | Practice `/practice/:topic` | Setup (difficulty, count) then one question at a time with instant feedback | Check, Next, Hint, Report, End | Correct, wrong, numeric input error, generating next |
| ST-13 | Practice summary | Attempted, correct, accuracy, time, topic mastery before → after | Practise again, Next topic | — |
| ST-14 | Tests `/tests` | Tabs: Weekly (one test per subject + combined, on the test day the student chose, e.g. "Your test day: Sunday · change"), Chapter tests, Past results | Start, View result, Change test day | Upcoming, available, missed (plan stays the same; next try next week), done |
| ST-15 | Test instructions `/tests/:id/start` | Type, duration, questions, marking scheme, palette legend, rules | I am ready, Start | — |
| ST-16 | Test player `/tests/:id/attempt` | Full-screen exam interface (detail below) | Answer, Mark for review, Save and next, Submit | Last 5 minutes, offline, auto-submit |
| ST-17 | Test result `/tests/:id/result` | Score, accuracy, subject and topic breakdown, mastery change, plan update | Review answers, See my plan | Milestone met, not met |
| ST-18 | Answer review `/tests/:id/review` | Each question: your answer, correct answer, verified solution, time spent | Filter wrong / skipped, Report | — |
| ST-19 | My plan `/plan` | Current milestone, status, focus topics with expected gain, weekly tasks, plan history | Tick task, Start task | Under review, active, reinforcing, advanced, completed |
| ST-20 | Milestone outcome | Full-screen card after the weekly test | Start next milestone, Revise weak topics | Achieved, not achieved |
| ST-21 | Progress `/progress` | Mastery map, ranked weak topics, weekly score trend, time spent, milestone history | Filter subject, Open topic | Not enough data |
| ST-22 | Subscription `/billing` | Plan, expiry date (1 year or the exam date), invoices | Renew, Download invoice | Active, expiring in 7 days, expired |
| ST-23 | Locked pattern | Overlay used on ST-06 to ST-16 when the subscription is inactive | Renew | — |

### ST-05 Home: layout top to bottom

1. **Milestone card** (primary): "Physics 30 → 40 marks", a bar from the last weekly score to the target, plan status badge, days left to the weekly test.
2. **Today's tasks** from the plan, in plan order lesson → practice → test: topic, estimated minutes, Start, tick box.
3. **Continue learning:** the last notes, textbook or video position.
4. **Weak topics:** top 5 by priority (weightage × gap), each with a mastery bar and Practise.
5. **Last weekly test:** score, change against the previous week, View result.
6. **Quick links:** Videos, Notes, Practice, Tests, Score (the five items on the system-flow dashboard).

States: *new user* shows the Chapter 1 starter plan and "Take your first chapter test to find weak topics"; *weekly test missed* shows a reminder card with the next test date; *plan under review* shows the old plan plus "A mentor is checking your new plan"; *locked* keeps cards 1, 5 and the score, locks the rest and shows a Renew banner.

### ST-08 Chapter hub

Header: chapter name, subject, exam weightage, mastery ring. Five option cards follow the system flow — A Textbook, B Notes, C Video, D Practice, E Chapter test — each with its own progress (read %, watched %, questions done, last score). The student may open them in any order; the one the plan suggests carries a "Suggested next" tag. Below: topic list with mastery band and a Practise link per topic.

### ST-12 Practice session

1. **Top bar:** topic, question count, running accuracy, count-up timer, End.
2. **Question card:** stem with formulas and figures; MCQ with 4 options or a numeric field with unit.
3. **After Check:** correct or wrong in words and colour, the verified step-by-step solution, and why a wrong option is tempting ("5.33 V comes from using V = R / I"). The question engine builds distractors from sign, unit and formula-swap errors, so each one has an explanation to show.
4. **Next** brings a fresh variant with new values; a short skeleton shows while it loads.
5. **Report a problem** sends the question to the admin flagged queue.

### ST-16 Test player

It mirrors the computer-based exam layout students meet on exam day, so the real exam feels familiar.

- **Top bar:** test name, subject section tabs, countdown timer (turns amber in the last 5 minutes), student name.
- **Question area:** number, marks (+4 / −1 or as the pattern says), type, stem, options or on-screen numeric keypad.
- **Bottom actions:** Mark for review and next · Clear response · Save and next · Previous.
- **Question palette** (right on desktop, bottom sheet on mobile) with five states: not visited, not answered, answered, marked for review, answered and marked. Each state has a shape or icon as well as a colour.
- **Submit:** a confirmation dialog with counts per state. At 00:00 the test submits itself.
- **Safety:** every answer autosaves; if the connection drops, a banner says answers are kept on the device and will sync; leaving the page asks for confirmation.

### ST-17 Test result

Score hero (e.g. 132 / 300), accuracy, time, attempted / correct / wrong / skipped. No rank or percentile in v1: the student is compared only with their own target. Subject breakdown, then a topic table: score and mastery before → after. A "Your plan" card says what happened next: plan updated, or sent for mentor review. For a weekly test it also shows whether the milestone target was met (leads to ST-20).

### ST-19 My plan

1. **Header:** milestone ("Physics 30 → 40"), status badge, "Approved by \<mentor> on \<date>".
2. **Milestone track:** stepper 30 → 50 → 70 with the current step highlighted.
3. **Focus topics:** why each was picked and its expected gain, e.g. Current Electricity +6.0, Rotational Motion +4.5, total +10.5 against a +10 target.
4. **Weekly tasks:** grouped by day, each lesson → practice → test with a tick box and Start.
5. **Next weekly test** date, and plan history (past milestones and results).

## Parent screens

The parent app has 7 screens, all read-only except paying for the subscription on PA-06. They answer the four things the system flow lists: daily activity, test results and progress, study plan and target, subscription status. Navigation: **Overview · Activity · Results · Plan · Subscription**. A child switcher in the header appears only when more than one child is linked.

| ID | Screen and route | What it shows | Actions | States to design |
| --- | --- | --- | --- | --- |
| PA-01 | Overview `/parent` | Child card (name, class, exam); this week: study time, days active out of 7, plan tasks done %, last weekly test score with change, milestone progress, subscription chip; alerts | Open any card | First week (little data), normal, alerts present |
| PA-02 | Daily activity `/parent/activity` | Week strip; for the chosen day a timeline: notes read, videos watched (%), questions practised (accuracy), tests taken (score), total time | Pick day, Previous / next week | No activity that day |
| PA-03 | Results and progress `/parent/results` | Weekly test list (date, subject or combined, score, change), score trend per subject, 3 strongest and 3 weakest topics in plain words | Open a test summary | No tests yet |
| PA-04 | Test summary `/parent/results/:id` | Score, subject split, topics that improved or dropped; no question-level detail | Back | — |
| PA-05 | Study plan and target `/parent/plan` | Current milestone and target, focus topics, this week's tasks with done / not done, "approved by mentor" note | — (view only) | Under review, active, reinforcing, milestone met |
| PA-06 | Subscription `/parent/subscription` | Plan name, start and expiry date, status | Pay or Renew (Razorpay checkout, same as ST-03) | Active, expiring in 7 days, expired, payment success / failed |
| PA-07 | Weekly report `/parent/reports/:week` | One-page summary sent each week by email or SMS link: time studied, test scores, plan progress, one line of advice | Download PDF, Share | — |

### PA-01 Overview: layout

1. **Summary sentence** at the top in plain words, e.g. "Riya studied 9 hours this week and her Chemistry score went up by 8 marks."
2. **Four stat tiles:** study time, days active, plan tasks done, last weekly test score.
3. **Milestone progress:** the same bar the student sees, read-only.
4. **Alerts:** no activity for 3 days, weekly test missed, score dropped, subscription expiring. Each opens the matching screen.

### Rules for parent screens

- **Plain language.** Never show a raw mastery number; show the band name (Weak, Developing, Good, Mastered) and a trend in words ("up 8 marks").
- **Read-only except payment.** No Start, no tick boxes; the only action button is Pay or Renew on PA-06 (and on the expiry alert).
- **Phone first.** Big numbers, one column, readable at arm's length.
- **Privacy.** Parents see topic-level results, not the child's individual answers.
- **Language later.** Leave room in layouts for Marathi and Hindi strings, which run longer (future work in the deck).

## Admin screens

The admin console has 21 desktop screens covering the five admin jobs in the system flow: load syllabus, upload content, control and check AI, manage users and activity, manage subscriptions. Plan approval (the mentor's job) lives here too. Sidebar groups: **Overview · Curriculum · Content · Learners · Business · Insights · System**.

| ID | Screen and route | What it shows | Actions | States to design |
| --- | --- | --- | --- | --- |
| AD-01 | Dashboard `/admin` | KPI tiles, trends, work queues (detail below) | Open queue items | Loading, normal |
| AD-02 | Syllabus `/admin/syllabus` | Tree Exam → Class → Subject → Chapter → Topic with an editor panel | Add, edit, reorder, import CSV, export | Unsaved changes, validation errors |
| AD-03 | Exam patterns `/admin/exams` | Per exam: subjects, question count, types (MCQ, numerical), marking (+4 / −1), duration; combined-test pattern | Edit, Save | — |
| AD-04 | Content library `/admin/content` | Textbook chapters, notes and videos per chapter: type, status (draft, in review, published), source (book text, AI, uploaded video), updated by. Videos upload to Google Cloud Storage and are converted for streaming | Upload video, Add textbook chapter, Publish, Unpublish | Upload progress, video processing, failed upload |
| AD-05 | Notes and textbook editor `/admin/content/:id` | Rich text with LaTeX and figures, live student preview, version history. Textbook chapters are entered section by section from the NCERT or Maharashtra Board book and tagged with the book name | Generate notes draft with AI, Edit, Approve and publish | Draft, in review, published |
| AD-06 | Question bank `/admin/questions` | Table with filters (detail below) | Add, bulk edit, retire, export | Empty filter result |
| AD-07 | Question editor `/admin/questions/:id` | Stem, options, answer (with unit and tolerance for numericals), solution steps, distractor reasons, difficulty, topic, exam tags, verification status | Save, Re-verify, Preview as student | Verified, unverified, failed check |
| AD-08 | AI studio `/admin/ai` | Generation jobs, verification results, templates, usage and rate-limit meter (detail below) | Generate, Approve, Reject | Running, done, quota near limit |
| AD-09 | Flagged items `/admin/flags` | Student reports on questions and notes: item preview, reason, report count | Fix, Retire, Dismiss | Empty queue |
| AD-10 | Plan review queue `/admin/plans` | AI plans waiting for approval: student, exam, milestone, waiting time | Open, Assign to me | Empty queue |
| AD-11 | Plan review detail `/admin/plans/:id` | Student data next to the proposed plan (detail below) | Approve, Edit, Send back to AI | — |
| AD-12 | Weekly tests `/admin/weekly-tests` | Weekly test rules: each student's paper is built on the test day they chose, from the topics they covered that week (per subject + combined). Admin sees the day-wise schedule, previews sample papers and the missed-test list | Edit rules, Preview paper | Upcoming, live, missed, done |
| AD-13 | Students `/admin/students` | Name, class, exam, subscription status, last active, average mastery, mentor | View, Deactivate, Reset password, Assign mentor | — |
| AD-14 | Student 360 `/admin/students/:id` | Tabs: Profile, Activity, Tests, Mastery, Plans, Subscription, Parent link | Same as AD-13 | Inactive student |
| AD-15 | Parents `/admin/parents` | Parent, linked children, invite status | Resend invite, Unlink | Invite pending, expired |
| AD-16 | Subscription plans `/admin/pricing` | One plan per exam: name, price (the real price is set here), validity (1 year or until the exam date), what unlocks, active toggle | Create, Edit, Archive | — |
| AD-17 | Payments `/admin/payments` | Transactions (student, payer: student or parent, plan, amount, status, Razorpay payment ID, date), expiring in 7 days | Extend manually, Export | Success, failed, pending, refunded |
| AD-18 | Reports `/admin/reports` | Engagement, learning (hardest topics), test score spread, revenue; date range | Export CSV | No data for range |
| AD-19 | Activity log `/admin/activity` | Every event and every admin change: who, what, when | Filter, Export | — |
| AD-20 | Team and roles `/admin/team` | Admins with role: Super admin (everything), Content manager (curriculum and content), Mentor (only Plan review and assigned students) | Invite, Change role, Assign students to a mentor, Remove | — |
| AD-21 | Settings `/admin/settings` | Message templates (OTP, weekly report, expiry), maintenance mode | Save | — |

### AD-01 Dashboard

1. **KPI row:** total students, active subscriptions, active today, tests taken this week, plans waiting for review, flagged items.
2. **Trends:** new and active students per week; weekly test average per exam.
3. **Work queues:** oldest plans waiting for approval and newest flagged items, each with a one-click Open.
4. **Expiring soon:** subscriptions ending in the next 7 days.

### AD-02 Syllabus

Left: searchable tree with drag to reorder. Right: editor for the selected node — name, board (NCERT or Maharashtra Board), weightage per exam in expected marks, prerequisite topics, and a "starter chapter" flag used by the starter plan. Weightage and prerequisites feed the planner directly, so the editor shows a warning before saving a change to either.

### AD-06 Question bank

Filters: exam, subject, chapter, topic, difficulty (easy, medium, hard), type (MCQ, numerical), source (template, LLM, manual), verification (SymPy verified, 3-sample agreement, unverified), flagged. Columns add usage count and last edited. Unverified questions never reach students, so they show a clear warning badge.

### AD-08 AI studio

The "control AI and check its content" screen. Form: topic, difficulty, count → a job with progress. Results split into **accepted** (verified) and **rejected** with the reason: duplicate, ambiguous or unverified, the checks in question-generation algorithm step 8. Admin approves accepted items into the bank. A meter shows LLM usage against the rate limit, and a templates tab manages the parameterised numerical templates.

### AD-11 Plan review detail

Two panes. **Left, the student:** mastery by topic, last weekly scores, this week's activity. **Right, the proposed plan:** target milestone, focus topics ranked by priority with expected marks gain, weekly tasks, and a diff against the current plan. Actions follow the system flow: **Approve** (student gets the new notes, questions and target), **Edit** then approve, or **Send back** with a note ("No, correct it" loops to the planner).

### Patterns for every admin table

Search, filter chips, column chooser, 25 / 50 / 100 rows per page, bulk select with bulk actions, row menu, and loading, empty and error states. Editing opens a side drawer so the list stays in view. Delete and retire ask for confirmation; leaving with unsaved changes asks too.

## Key user flows

The product is one weekly loop: the student studies, takes the weekly tests, the system drafts a new plan, and an admin or mentor approves it before the student sees it.

![Weekly adaptive loop: test, re-plan, human approval, then study again](images/03-weekly-loop.png)

The parent reads this loop's output on PA-02 (study events), PA-03 (weekly scores) and PA-05 (the approved plan). A failed payment returns to plan choice; an expired subscription locks study and tests until renewal (ST-23).

**Six flows to prototype in Figma** (page 08 Flows)

| Flow | Role | Screens in order |
| --- | --- | --- |
| Onboarding | Student | SH-04 → SH-05 → ST-01 → ST-02 → ST-03 → ST-04 → ST-05 |
| Practise a weak topic | Student | ST-05 → ST-12 → ST-13 → ST-05 |
| Weekly test to new plan | Student | ST-14 → ST-15 → ST-16 → ST-17 → ST-20 → ST-19 |
| Approve a plan | Admin | AD-01 → AD-10 → AD-11 → approve or send back |
| Weekly check-in | Parent | PA-07 link → SH-03 (OTP) → PA-01 → PA-03 → PA-05 |
| Renew a lapsed plan | Student | ST-23 → ST-22 → ST-03 → ST-05 |

## Design system

Direction: **calm focus with a warm Gurukul accent**. Indigo carries actions and trust, saffron marks achievement only, and a four-step mastery scale tied to the algorithm's thresholds is the product's signature visual. The team approved the indigo and saffron palette on 12 Dec 2026; the logo is still to come.

**Colour tokens**

| Token | Value | Use |
| --- | --- | --- |
| primary/600 | #4338CA | Primary buttons, links, active nav |
| primary/700 | #3730A3 | Hover and pressed |
| primary/50 | #EEF2FF | Selected rows, tinted backgrounds |
| accent/500 (saffron) | #F97316 | Milestone reached, celebrations; never for buttons |
| text/primary | #111827 | Body text |
| text/secondary | #4B5563 | Labels, helper text |
| border | #E5E7EB | Dividers, input borders |
| surface/page | #F9FAFB | App background |
| success | #16A34A | Correct answer, success toast |
| warning | #D97706 | Expiring, last 5 minutes |
| danger | #DC2626 | Wrong answer, errors, destructive actions |
| info | #2563EB | Under review, tips |
| review/purple | #7C3AED | "Marked for review" in the test palette |

**Mastery scale** (the bands follow the algorithm: 0.6 is the prerequisite threshold, 0.75 is the planner's target)

| Band | Mastery value | Colour | Always shown with |
| --- | --- | --- | --- |
| Not started | no attempts | #9CA3AF grey | Dashed outline |
| Weak | 0 – 0.39 | #DC2626 red | Label "Weak" |
| Developing | 0.40 – 0.59 | #D97706 amber | Label "Developing" |
| Good | 0.60 – 0.74 | #65A30D lime | Label "Good" |
| Mastered | 0.75 – 1.0 | #15803D green | Label + check icon |

**Plan status badges:** Under review (info), Active (primary), Reinforcing (warning), Milestone advanced (saffron), Completed (success).

**Typography:** Inter for the interface, with tabular figures for scores and timers; KaTeX for formulas; Noto Sans Devanagari reserved for the later Marathi and Hindi release.

| Style | Size / line height | Weight | Use |
| --- | --- | --- | --- |
| Display | 36 / 44 | 600 | Score hero, landing hero |
| H1 | 30 / 38 | 600 | Page title |
| H2 | 24 / 32 | 600 | Section title |
| H3 | 20 / 28 | 600 | Card title |
| Body L | 18 / 28 | 400 | Question stems and notes, for long reading |
| Body | 16 / 24 | 400 | Default text; the minimum on mobile |
| Small | 14 / 20 | 400 | Table cells, helper text |
| Caption | 12 / 16 | 500 | Badges, chart labels |

**Spacing and shape:** 4-point scale (4, 8, 12, 16, 24, 32, 48, 64). Radius 6 for inputs, 8 for buttons, 12 for cards, full for pills. Three elevations: card, dropdown, modal. Grid: 12 columns on desktop (1200 px content, 24 px gutter), 8 on tablet, 4 on mobile with 16 px margins.

**Icons:** Lucide, 24 px, 1.5 px stroke, outline style throughout.

**Core components** (each a Figma component with variants for size and state)

- *Actions:* Button (primary, secondary, ghost, danger; sm, md, lg; loading, disabled), Icon button, Link
- *Inputs:* Text field, OTP boxes, Select, Checkbox, Radio, Toggle, Search, File uploader, Rich text with LaTeX
- *Learning:* Mastery bar, Mastery ring, Milestone stepper, Task item, Question card, Option tile (default, selected, correct, wrong, disabled), Numeric keypad, Palette cell (5 states), Timer, Video player shell
- *Data:* Stat tile, Data table, Filter chip, Tree view, Line and bar charts, Badge
- *Feedback:* Toast, Banner (info, warning, locked), Modal, Side drawer, Empty state, Skeleton
- *Navigation:* Sidebar, Bottom tab bar, Top header with bell and profile, Tabs, Breadcrumb, Pagination

**Voice:** encouraging and specific, never shaming. Write "3 topics to fix this week: start with Current Electricity", not "You are weak in Physics".

## Responsive, accessibility and UI states

Student and parent screens are designed mobile first, because the deck assumes a student needs only an Android phone on 4G. Admin is designed desktop first.

**Breakpoints and frames**

| Breakpoint | Width | Figma frame | Who designs it |
| --- | --- | --- | --- |
| Mobile | 360 – 767 px | 360 × 800 | Student, parent, shared |
| Tablet | 768 – 1023 px | 768 × 1024 | Key screens only (test player, notes) |
| Desktop | 1024 – 1439 px | 1440 × 1024 | All roles |
| Admin minimum | 1280 px | 1440 × 1024 | Admin; below 1280 the editors show "Use a larger screen" |

**Low bandwidth**

- Skeletons instead of spinners; images load lazily.
- Video quality is automatic, with a "Low data" switch on ST-11.
- The current week's plan stays readable offline (backup plan in the deck: download a week's plan, sync answers when online).
- Test answers save on the device first and sync after, so a dropped connection never loses an attempt.

**Accessibility (WCAG 2.2 AA)**

- Text contrast at least 4.5:1, UI parts at least 3:1; every token pair above is checked before sign-off.
- Colour is never the only signal: palette cells use shapes, mastery bands carry labels, right and wrong answers carry icons and words.
- Touch targets at least 44 × 44 px on mobile.
- Full keyboard use with visible focus. Test player shortcuts: 1–4 pick an option, N save and next, M mark for review, arrow keys move between questions.
- Screen readers hear the timer at 10, 5 and 1 minute left; formulas render as MathML through KaTeX.
- Animations respect the reduced-motion setting.

**States every screen must have in Figma**

| State | What it looks like |
| --- | --- |
| Default | Real-looking data, not lorem ipsum |
| Loading | Skeleton in the shape of the content |
| Empty | Illustration-free message + the one action that fills it |
| Error | Plain-words reason + Retry |
| Locked | Subscription overlay with Renew (student only) |
| Offline | Top banner; actions that need the network are disabled with a reason |
| Success | Toast for small actions, full screen for milestones |

## Figma file structure and handoff

One Figma file, **GurukulAI — Web App**, with one page per role. Every frame name starts with the screen ID from this spec, and the same ID titles the GitHub issue that builds it, so design, issue and code always point to each other.

| Page | Contents |
| --- | --- |
| 00 Cover | File title, owner, status legend, changelog |
| 01 Foundations | Variables for colour, type, spacing, radius; mastery scale; grid styles |
| 02 Components | Every component in Design system, with variants and properties |
| 03 Patterns | Data table, forms, empty states, locked overlay, test palette |
| 04 Shared | SH-01 to SH-12, APP-01 to APP-05 |
| 05 Student | ST-01 to ST-23 |
| 06 Parent | PA-01 to PA-07 |
| 07 Admin | AD-01 to AD-21 |
| 08 Flows | Clickable prototypes of the six flows in Key user flows |
| 09 Archive | Old versions; never deleted |

**Naming:** `ST-16 Test player / Web desktop / Last 5 min`. Each screen gets a Figma section holding all its state frames. Student and parent screens need three frames: App (Flutter, 360 × 800), Web mobile (360 × 800) and Web desktop (1440 × 1024); admin needs Web desktop only; APP-01 to APP-05 need App frames only.

**Build rules:** Auto layout on every frame; colours and spacing bound to variables, never typed by hand; states as component properties, not detached copies; real Indian names and realistic marks in sample data.

**Handoff:** a screen is ready when its section is marked *Ready for dev* in Dev Mode with every state from the states table. Each frame notes its route and the API data it needs. Large changes go on a Figma branch and are merged by the file owner, the same rule as the GitHub repo.

**Design order**

1. Foundations and components
2. Shared auth: SH-03, SH-04, SH-05, SH-06
3. Student core loop: ST-05, ST-08, ST-12, ST-14 to ST-17, ST-19
4. Admin content and review: AD-02, AD-06, AD-07, AD-08, AD-10, AD-11
5. Parent: PA-01 to PA-05
6. Everything else: onboarding and payment, billing, reports, settings, system pages

This order follows the deck's module timeline: content, question engine, assessment and mastery, adaptive planner and mentor dashboard, then integration and the student pilot before April 2027.

## Decisions

The team settled 17 product questions on 12 Dec 2026; the screens above already follow them.

| # | Topic | Decision | Screens affected |
| --- | --- | --- | --- |
| 1 | Platforms | Student and Parent on both the Flutter app and the React website; Admin on the website only | All; see Platforms |
| 2 | iOS | Android only in v1; no iOS app | Flutter frames are Android (360 × 800) |
| 3 | Mentor | A role inside the admin console that sees only Plan review and its assigned students; no separate mentor app | AD-10, AD-11, AD-13, AD-20 |
| 4 | First plan | Every new student starts on the same Chapter 1 starter plan; no diagnostic test | ST-04, ST-05 |
| 5 | Parent payment | Parents stay view-only but may pay or renew the subscription | PA-06, AD-17 |
| 6 | Payment gateway | Razorpay (UPI, card, netbanking) on app and website | ST-03, PA-06, AD-17 |
| 7 | Plan length | One plan per exam, valid for 1 year or until the exam date | SH-02, ST-02, ST-22, AD-16 |
| 8 | Prices | Real prices are decided at the very end of the project; until then designs and the app use sample prices, and the real price is entered in AD-16 | SH-02, ST-02, AD-16 |
| 9 | OTP | Both channels: SMS OTP to verify the mobile at registration and for parent login; password reset by SMS or email | SH-03 to SH-07 |
| 10 | Parental consent | Consent checkbox at student registration, confirmed by the parent's SMS OTP on the invite | SH-04, SH-07 |
| 11 | Video hosting | Videos stored on Google Cloud Storage and streamed (HLS) | ST-11, AD-04 |
| 12 | Textbook | The team enters the book text itself: NCERT for JEE and NEET, Maharashtra Board for CET, shown in-app as the book; no screenshots, no outside links | ST-09, AD-04, AD-05 |
| 13 | Weekly test day | Each student picks their own weekly test day | ST-04, ST-14, SH-10, AD-12 |
| 14 | Missed weekly test | The plan stays the same; the test shows as Missed; student gets a reminder, parent gets an alert; next try the following week | ST-05, ST-14, PA-01, AD-12 |
| 15 | Rank | No rank or percentile in v1 | ST-17 |
| 16 | CET group | A CET student picks PCM or PCB at registration | SH-04, ST-01 |
| 17 | Brand colours | Indigo with a saffron accent, as in Design system | All |

**Still open**

- [ ] **Logo** for the app icon, splash (APP-01) and website header.
- [ ] **Book text permission.** Reproducing NCERT and Maharashtra Board text in the app may need the publishers' permission before a public launch; confirm with the project guide.
