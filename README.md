# Together We Go — Group Trip Planner

FBLA 2026-27 **Mobile Application Development** entry.
Android / iOS (Expo Go or EAS build) · Expo SDK 58 · React Native 0.88 · TypeScript (strict) ·
offline-first SQLite + Supabase sync · 474 Jest tests.

> Group trips fail in four predictable ways: the loudest voice decides, money gets awkward, someone
> ghosts, and the memories scatter. Together We Go is **one trip that moves through four stages —
> Dream → Plan → Go → Remember** — with a mechanism for each failure.

## What it does

| Prompt keyword | Feature | Where |
|---|---|---|
| Planning (AI) | **Trip Copilot** — describe your trip (type, or dictate with the keyboard mic) or take a 60-second quiz; an on-device engine ranks real places and drafts every day around budget, pace, needs and travel time | Plan |
| Anywhere on Earth | **Destination search** with photos (OpenStreetMap + Wikipedia) in a 4-slide New Trip flow; new trips get a swipe deck of real, famous places nearby | Trips → New trip |
| Collaboration | **Swipe to Shape** — private yes / no / must-do swipes, two vetoes each, a Consensus Map that shows totals only, a preference-equity meter and a compatibility map | Plan → Deck / Consensus |
| Communication | **Feed** — the trip's group chat with one pinned announcement · **Ghost Prevention** deadlines that auto-opt-out silent members | Feed · deadline pills |
| Scheduling | **Itinerary** with semantic validation (trip dates, overlaps, travel time between real coordinates) · **Ripple Effect** when a plan is cancelled | Plan → Itinerary |
| Budgeting | Wallet-style **Budgeting** tab: your share, spend-by-day chart against your comfort zone, category donut, transactions by day · **Quiet Budget** (private cap → shared tier) · splits to the cent · **Receipt scanning** (snap a receipt; the exact total, tax, tip and items are read on the phone and filled in for you to check) · **QR bill joining** · **Settle Up** in ≤ N−1 payments | Budget |
| Travel booking | A **booking section** per trip with its own tabs — **Explore · Flights · Stays · Saved**. Flights: one compact search field that opens a 3-step search (where → when → who), then results with stops, times, fares, layovers and time zones. Stays: a calm list **or** a full map of price tags (floating List / Map switch); tapping a tag slides up a preview. Hearts keep a private shortlist; Add to plan shares a choice with the crew. *Sample listings in this build — nothing is booked or paid.* | Trip page → Getting there · Where you'll stay |
| Organization | Shared packing list with assignees and a progress ring · booking details (check-in/out, confirmation codes) | Feed → Checklist · items |
| Trip management | Trips, organizer/traveler roles, 6-character invite codes, lifecycle home with Upcoming / Ongoing / Past | Trips |
| Planning → completion | Stage-morphing trip page; **Story Board** sorted by day and place; **Trip Burn** auto-deletes sensitive data | Trip page |
| Social media | Recap card **straight into Instagram Stories**; invites and recaps **straight into WhatsApp and X** (works in Expo Go on iPhone and Android); TikTok and others via the share sheet; paste a TikTok/Instagram link to add it to the deck | Recap · Trip page → Invite code · Plan → Paste link |
| Onboarding | **Guided tour** after sign-up: six spotlight stops that dim everything but the button being explained, each with a looping mini-demo · **first-visit tips** on every feature screen (2–4 each) · Skip, Skip all tips, and Replay / Show all tips again in Help | First launch · every screen · Profile → Help & features |
| Accessibility | **Easy mode** (larger text, 56 pt buttons, stronger contrast, calm motion in one tap) plus separate Text size, Bigger buttons, Stronger contrast, Reduce motion and Haptics settings · every text colour ≥ 4.5:1 (checked by a test) · 16 pt body text, nothing under 12 pt · VoiceOver/TalkBack labels and states · traveler **Needs** (private by default) | Profile → Display & accessibility |

The in-app **Help** screen explains all of this to users.

## Run it (demo mode — no setup, no network)

```powershell
cd together_we_go
npm install
npm start          # scan the QR code with the Expo Go app (SDK 58)
```

The app is connected to a Supabase project, so accounts are real and persist, and **join codes work
across phones** (see [Online accounts and trips](#online-accounts-and-trips-supabase)). For the venue
backup plan, `EXPO_PUBLIC_FORCE_DEMO=1 npm start` runs **Demo mode**: accounts and trips live on the
phone, so it works with zero signal. After signing up, tap **Explore 4 sample trips**: you get one
trip in each stage. Several demo travelers on one phone share the same device database, so you can
sign out, create a second traveler, and **join a trip by its code** to see multi-user collaboration.

**Before a presentation:** Profile → Display & accessibility → **Reset sample trips**. This restarts
the demo timers. The Rome "Villa pool day" deadline expires 90 seconds after a reset. See
[`docs/demo-script.md`](docs/demo-script.md).

## Online accounts and trips (Supabase)

Accounts, trips and live updates run on Supabase (Postgres + Auth). Passwords are hashed by Supabase
and never stored by the app; your sign-in stays in the phone's Keychain / Keystore; trips are readable
only by their members, enforced by **row level security** in the database; joining goes through a
server check that adds only you. The full table of what's protected, the owner's one-time dashboard
steps and a **two-phone test checklist** are in [`docs/supabase-setup.md`](docs/supabase-setup.md).

For Instagram Stories on iPhone, put a Meta App ID (developers.facebook.com → Create app) in
`extra.metaAppId`. Android sends it with the Stories intent.

Online, each account gets its own SQLite cache on the phone plus a write-ahead outbox. Every change is instant
and offline-safe, and syncs when a connection is available (the banner says what's still waiting).

## Quality checks

```powershell
npm test               # 474 tests (pure logic, booking, receipts, guided tour, database security on real Postgres, sync, licenses, safety guards)
npm run typecheck      # strict TypeScript, tests included
npm run lint           # ESLint 9 + Expo + React Compiler rules
npx expo export --platform android   # full production bundle
```

The same checks run on every push in GitHub Actions (`.github/workflows/ci.yml`).

Android APK for the demo phones: `npx eas build -p android --profile preview` (see `eas.json`).

## Project structure

```
src/
  models/        domain types (cents, ISO days, epoch ms)
  logic/         pure algorithms: consensus, ghostPrevention, schedule, geo, splitter, settleUp,
                 comfortZone, needs, storyBoard, tripBurn, ripple, outbox, lifecycle, inviteCode,
                 flightSearch + flightBooking (time zones, filters, booking reducer), staySearch…
  data/          DocStore, SQLite persistence, Supabase sync, catalogs, paths, React hooks
  services/      write operations + validation (Validator), keystore-only budget caps,
                 booking/ (BookingProvider interface + sample flight and stay providers)
  viewmodels/    hooks that turn documents into screen data (MVVM)
  stores/        Zustand: auth, profile, settings (incl. accessibility), toasts, flight draft, saved
  screens/       trips · plan · money · feed · remember · profile · auth · help
  components/    design system (SwipeDeck, TripCard, Sheet, CountdownPill, …)
  demo/seed.ts   four sample trips, dates relative to "now"
__tests__/       Jest suites
docs/            planning + judge-facing documents
supabase/migrations/  database tables, row level security, join_trip, Trip Burn job
design/icon.svg  app icon source
```

## Documentation

- [`docs/product-spec.md`](docs/product-spec.md): vision, feature tiers, algorithms, data model, design tokens
- [`docs/roadmap.md`](docs/roadmap.md): phases, rubric traceability, demo outline
- [`docs/architecture.md`](docs/architecture.md): layers, patterns, sync, data model diagrams
- [`docs/supabase-setup.md`](docs/supabase-setup.md): online accounts, what's encrypted and protected, owner setup, two-phone test
- [`docs/user-journey.md`](docs/user-journey.md): persona, journey map, UX and accessibility rationale
- [`docs/design-board.md`](docs/design-board.md): the Figma board: user flow, design tokens and components, mapped to `src/theme`
- [`docs/test-report.md`](docs/test-report.md): every test and its result (`npm run test:report` regenerates it)
- [`docs/production-blueprint.md`](docs/production-blueprint.md): the Budget crash and its fix, plus the backend, sync, security, CI/CD and monitoring plan for a commercial release
- [`docs/demo-script.md`](docs/demo-script.md): 7-minute script, setup checklist, Q&A bank
- [`docs/fbla-checklist.md`](docs/fbla-checklist.md): every guideline and rating-sheet item, with where it is met
- [`docs/licenses.md`](docs/licenses.md): every package, image, font and trademark (enforced by a test)
- [`docs/sources.md`](docs/sources.md): standards and references

## Known limitations

- Destination search and "real places nearby" need internet (Photon + Wikipedia, no keys). Offline, search falls back to ~100 popular places and new trips get a starter deck. Wikipedia rate-limits heavy use from one network.
- Trip Copilot is an on-device recommendation engine (keyword understanding + scoring + a constraint-checked planner), not a chatbot/LLM. Voice input uses the phone keyboard's dictation mic.

- Instagram Stories direct sharing: on Android it uses Instagram's intent and works in Expo Go. On iPhone it
  uses `react-native-share` and needs a Meta App ID in `app.json → extra.metaAppId` **and** the app's own
  build (`npx eas build -p ios --profile preview`, which needs an Apple Developer account); Expo Go doesn't
  include that native code. Whenever the direct route isn't available, the app uses the share sheet.
- The database rules are tested on real Postgres (`__tests__/supabaseRls.test.ts`) and applied to the live
  project; the two-phone check in `docs/supabase-setup.md` is the end-to-end test to run before a demo.
- Sign-in is email and password. Google sign-in isn't set up yet.
- Deadline reminders are in-app countdowns; there are no push notifications.
- Flight and stay results are **sample data** generated on the phone (fictional airlines and properties),
  so the feature works offline at the venue. "Add to plan" records a choice for the group; it does not
  book or pay. A real provider would plug in behind `BookingProvider` through our own server.
- The stay map uses Apple Maps on iPhone and Google Maps on Android, and works in Expo Go. A standalone
  Android build with no Google Maps key (`app.json` → `android.config.googleMaps.apiKey`) shows a built-in
  map preview instead, so the screen never comes up blank.
- The web build (`npm run web`) is only for quick UI previews: it stores data in the browser's
  localStorage instead of SQLite, and camera/keystore features are limited.
