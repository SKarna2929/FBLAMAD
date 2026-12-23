# FBLA 2026-27 Mobile Application Development — requirements checklist

Every requirement in the official guidelines (*Mobile Application Development*, updated August 2026) and every row of
the 110-point rating sheet, with where Atlas meets it. Status: **✅ done** · **👤 you** (something only the team
can do, usually on the day).

## 1. The topic

> *Together We Go: Group Trip Planner* — help groups organize and manage a shared trip from planning through completion, with
> collaboration, communication, scheduling, budgeting, organization and trip management for multiple users.

| Prompt word | Status | Feature | Where in the app |
|---|---|---|---|
| Collaboration | ✅ | Swipe to Shape (private votes, two vetoes, totals only), Consensus Map, shared Story Board | Plan → Group deck |
| Communication | ✅ | Trip Feed with a pinned announcement; Ghost Prevention deadlines | Feed · deadline pills |
| Scheduling | ✅ | Day-by-day itinerary with semantic validation (dates, overlaps, travel time); Trip Copilot; flight times and clash warnings | Plan |
| Budgeting | ✅ | Quiet Budget, expenses (equal / % / itemized), QR bill joining, Settle Up in ≤ N−1 payments, spend charts | Budget |
| Organization | ✅ | Shared packing list with assignees; booking details; flights and stays on the plan | Feed → Checklist · trip page |
| Trip management | ✅ | Trips, organizer / traveler roles, invite codes, trip settings, Trip Burn | Trips · trip ⚙ |
| Multiple users | ✅ | Invite code join; demo mode lets several travelers share one phone; online accounts sync live (Supabase) | Trips → Join |
| Planning → completion | ✅ | Every trip moves Dream → Plan → Go → Remember with the calendar | Trip page stage track |
| "How can your app make it easier?" | ✅ | Answered in the Help screen, the README and `product-spec.md` §1 | Profile → Help & features |

## 2. Event-specific requirements (guidelines pp. 4 and 6)

| Requirement | Status | Evidence |
|---|---|---|
| Platform stated (Android / iOS / Windows Phone) | ✅ | Android **and** iOS from one React Native / Expo codebase — README first line |
| Runs standalone with no programming errors | ✅ / 👤 | Strict typecheck, lint and 704 tests pass; the full Android production bundle builds (`npx expo export --platform android`). 👤 For a true standalone install, build the APK with `npx eas build -p android --profile preview` (free Expo account) and test it on the demo phones. |
| Smartphone-deployable | ✅ | Runs on iPhone and Android phones (Expo Go today; APK via EAS) |
| Store listing not required | ✅ | Not published; nothing needed |
| Usability and functionality demonstrated | 👤 | `docs/demo-script.md` — 7-minute script, timings, speakers |
| Show README | ✅ | `README.md` |
| Show source code | ✅ | `src/` — open in VS Code on the laptop |
| Templates / libraries documented | ✅ | `docs/licenses.md` (every package, enforced by `__tests__/licenses.test.ts`; AI tools used); in-app Credits |
| Copyright and sources documented (AI use credited, MLA citations) | ✅ / 👤 name the image tool | `docs/licenses.md`, `docs/sources.md`, in-app Profile → Credits & licenses |
| Presentation covers Design and Code Quality | ✅ | `docs/architecture.md`, demo-script 0:30–1:15 |
| Presentation covers User Experience (journey, rationale, accessibility) | ✅ | `docs/user-journey.md`, demo-script 5:30–6:30 |
| Presentation covers Social media integrations | ✅ | Recap → Instagram Stories / TikTok / WhatsApp / X; invites straight into WhatsApp or X; TikTok / Instagram link intake; demo-script 4:30–5:30 |

## 3. Rating sheet (110 points)

| Row (points) | Status | What earns "Exceeds" | Show the judges |
|---|---|---|---|
| **Planning process (10)** — process, industry terms, tangible documents | ✅ | Phased roadmap with gates (MoSCoW tiers, rubric traceability matrix), product spec, persona + journey map, architecture diagrams, test report, production blueprint, Figma design board (user flow, tokens, components) | `docs/roadmap.md`, `docs/design-board.md`, `docs/product-spec.md`, `docs/user-journey.md`, `docs/architecture.md`, `docs/test-report.md` |
| **Classes, modules, components (5)** | ✅ | Pure domain modules in `src/logic` (consensus, splitter, settleUp, ghostPrevention, flightSearch, flightBooking, staySearch…), a reusable component library, one store per domain | `src/logic`, `src/components` |
| **Architectural patterns (5)** | ✅ | MVVM, Repository (DocStore), Strategy (`AuthBackend`, `Persistence`, `BookingProvider`), Reducer state machine (flight booking), write-ahead outbox, Observer | `docs/architecture.md` → Design patterns |
| **Innovation and creativity (5)** | ✅ | Swipe to Shape with vetoes, Quiet Budget, Ghost Prevention, on-device Trip Copilot, lifecycle home, Trip Burn, Ripple Effect, flight-clash warnings | Demo beats 1:15–4:30 |
| **UX design: journey, rationale, accessibility (5)** | ✅ | Persona and journey map; design rationale; Easy mode + text size, bigger buttons, stronger contrast, reduce motion, haptics; WCAG AA contrast checked by a test; the full flow laid out screen by screen on the Figma board; a skippable guided tour after sign-up and first-visit spotlight tips with mini-demos on every feature screen | `docs/user-journey.md`, `docs/design-board.md`; Profile → Display & accessibility · Help & features |
| **Intuitive UI / clear instructions (5)** | ✅ | 4-slide introduction, Help screen mapping every prompt word to a feature and its location, "?" explainers, empty states with the next step, Undo | Profile → Help & features |
| **Icons / graphics consistent (5)** | ✅ | The official Atlas globe-and-plane logo is the app icon, the Android adaptive icon, the favicon, the splash screen and the in-app mark; one design system | `assets/brand/logo.png`, `assets/icon.png`, `BrandMark` |
| **Input validated (5)** | ✅ | Syntactic (email, amounts, lengths, codes, links) **and** semantic (trip dates, overlaps, travel time, split sums, veto limits, flight dates, stays within the trip) | `src/services/validator.ts`; try adding an overlapping plan |
| **Addresses all of the prompt (10)** | ✅ | Every prompt word covered (table §1) and the correlation explained in the in-app Help screen | Help screen |
| **Social media (5)** | ✅ / 👤 | Four platforms, three of them direct. Works directly with Instagram: the recap opens straight in the Instagram Stories composer (Android; iPhone in the app's own build with a Meta App ID). Works directly with **WhatsApp and X on every phone, Expo Go included**: trip invites and recaps open those apps with the message ready (`src/logic/socialLinks.ts`, 8 tests). TikTok via the share sheet; paste a TikTok / Instagram link on Home or in the deck to add it. Inside the app, Home is a private social feed: stories, hearts, replies and an activity bell | Past trip → Share recap; trip page → invite code → WhatsApp / X. 👤 Show the Stories beat on an **Android** phone with Instagram installed. On iPhone in Expo Go, show **WhatsApp** (opens straight into a chat with the recap) — Stories there needs an EAS build with `metaAppId`. |
| **Data handling and storage (5)** | ✅ | Supabase accounts and live sync over offline-first SQLite + outbox, integer cents, validation at the boundary, private budget caps in the OS keystore (never synced), member-only row level security (tested on real Postgres), Trip Burn auto-deletion, account deletion on the server and the phone, private block lists and reports, settings kept on the device | `docs/architecture.md`, `docs/supabase-setup.md`, `supabase/migrations/` |
| **Documentation and copyright (5)** | ✅ | Every package, font, image, map, trademark and AI tool credited; the problem and the design choices backed by published sources in MLA style; a test fails if a package is missing | `docs/licenses.md`, `docs/sources.md`, in-app Credits |
| **Well-organized statements (10)** | 👤 | Script walks one trip Dream → Remember in a logical order | `docs/demo-script.md` |
| **Confidence, body language, eye contact, voice (10)** | 👤 | Rehearse three times with a timer; phones on stands so hands are free | — |
| **Answering questions (10)** | 👤 | Q&A answer bank (AI use, fewest payments, budget privacy, offline, conflicts, booking, accessibility, data deletion) | `docs/demo-script.md` → Q&A |
| **Presentation protocols (10)** | 👤 | See §4 | — |

## 4. On the day (presentation protocols and logistics)

| Rule | Status | Plan |
|---|---|---|
| At most 3 devices, laptop-sized or smaller | 👤 | Phone A, Phone B, laptop — exactly three |
| No electricity at the table (preliminary round) | 👤 | All devices at 100 %, plus a power bank |
| Internet may be unreliable — have a backup | ✅ | Demo mode works with **no internet**: data is on the phone and the QR bill join is phone-to-phone. A signed-in phone also keeps its trips offline and syncs later |
| No projectors in the preliminary round; HDMI adapter for the final | 👤 | Mirror the phone to the laptop if you want it bigger; bring a USB-C → HDMI adapter for the final round |
| No external speakers | ✅ | The demo has no sound |
| Judges may not scan QR codes or click links | ✅ | Only Phone B scans Phone A's bill QR; nothing is handed to the judges |
| Nothing left with the judges | 👤 | Printed planning documents can be shown, then taken back |
| No food or animals | 👤 | — |
| 3-minute set-up, no talking to judges | 👤 | Setup checklist in `docs/demo-script.md` (prepare the four real trips the day before; set the 10-minute deadline just before walking in) |
| 7-minute presentation, 3-minute Q&A, one-minute warning | 👤 | Script is timed to 7:00; the flight beat is marked optional |
| Every team member presents | 👤 | Speaker column in the script |
| Dress code, photo ID, name badge, on time (5-point penalties) | 👤 | — |

## 5. What's left for the team

1. Build and install the standalone APK (`npx eas build -p android --profile preview`), then run the whole demo on it.
2. Test the Instagram Stories share on an Android phone with Instagram signed in.
3. Rehearse with `docs/demo-script.md` three times, timed.
4. Optional: print the journey map, architecture diagram and roadmap as visual aids (show them, then take them back).
5. Before walking in: set the 10-minute deadline on Rome (see the demo script's setup checklist).
