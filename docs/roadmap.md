# Atlas — Roadmap (Phases 2-9)

> **Backend update (Dec 2026):** this plan was written when the cloud backend was Firebase. The app now uses
> Supabase (Postgres + row level security); Firestore rules and TTL below map to `supabase/migrations/`.
> Current design: [`architecture.md`](architecture.md) and [`supabase-setup.md`](supabase-setup.md).

Builds on Phase 1 (skeleton, theme, tabs, onboarding, Help, auth, `Validator` + Jest). Feature ids (F1-F13), algorithms (§4) and
model deltas (§5) refer to [`product-spec.md`](./product-spec.md). Paths use the `src/` conventions and the `@/` alias; new tests
go in `__tests__/*.test.ts` (the Jest `testMatch`) and must stay pure TS — services that touch Expo modules are kept thin so the
logic underneath is testable without an emulator. Install native packages with `npx expo install <pkg>` so SDK-51-pinned versions
are selected; versions below are the SDK 51 pins at the time of writing.

**Ordering changes vs. the suggested shape, and why**
1. The **demo seed and the `Repository` seam move up to Phase 2** (in-memory implementation); Phase 7 swaps in SQLite. Every demo
   checkpoint from Phase 2 onward can then run without Wi-Fi, and the repository interface is designed once instead of retrofitted.
2. A **one-day Instagram Stories intent spike sits in Phase 3**, five phases before the feature ships. The 5-point social-media row
   depends on one Android intent behaving on our specific phones; finding out in Phase 8 would be too late.
3. **Help screen update lands in Phase 6** when the features it describes exist; Phase 9 only re-reads it against the final build.
4. Tier gate: no COULD item (F12, F13) starts until the Phase-8 demo checkpoint passes end-to-end in demo mode.

Sizing: S ≈ a weekend, M ≈ two weeks of evenings, L ≈ a month. Phases 3, 5 and 8 are L; 2, 4, 7 are M; 6 and 9 are S-M.


## Status — December 24, 2026

**Every MUST and SHOULD feature is built**, and the app now does more than this plan asked for. All checks pass:
760 tests in 54 suites, strict typecheck and lint, and the Android production bundle builds.

| Date (2026) | Delivered |
|---|---|
| Nov 5 | Baseline, models, the pure logic for every feature, offline data layer (144 tests) |
| Nov 6 | Screens for phases 2–8, security rules, icon, judge documents, photo-first redesign, Trip Copilot |
| Nov 7–16 | Smoother motion, Budget crash fix, CI, production blueprint, design system |
| Dec 14 | WhatsApp and X sharing, UI polish, Figma board (280 tests) |
| Dec 15 | Guided tour with mini-demos, receipt scanning |
| Dec 17 | Supabase accounts, row level security and sync replace Firebase; no made-up data in the app |
| Dec 18 | Accurate place photos, splash, renamed Atlas, official logo, AI import; PRs #3–#12 merged |
| Dec 22 | Budget trip cards; Home as a small private social feed (637 tests) |
| Dec 23 | Account deletion, reporting and blocking, privacy policy and terms, support website, password reset; blocking extended to Home and stories; sources and AI use credited (707 tests) |

Left for the team: build the standalone APK, run the two-phone test, add the AI import key, and rehearse.
The rest of this page is the original plan, kept as it was so the changes can be seen.

## Status — November 2026 (superseded)

**Phases 2–9 are implemented.** Every MUST and SHOULD feature (F1–F11) and the F12 Ripple Effect are in
the app; F13 Split & Regroup (COULD tier) is the only planned feature not built. Added after the plan: **F14 travel booking**
(flight search and stays on a map) and a full **accessibility pass** (Easy mode, text size, bigger buttons, stronger contrast,
reduce motion, haptics, WCAG AA contrast test). All gates are green: 391 tests, strict typecheck, lint, Android production bundle,
and scripted click-throughs plus an axe-core accessibility audit of the web build.

Deviations from the plan below, and why:

| Plan | What was built | Reason |
|---|---|---|
| Separate Firestore + SQLite repository per domain | One **DocStore** (repository over paths) + SQLite persistence + a Firestore sync adapter with a write-ahead outbox | Every domain gets offline-first and sync for free; far less code to test |
| `settingsStore.demoMode` toggle | Demo vs cloud is decided by whether Firebase keys exist; sample trips load/reset from Profile | Nothing to misconfigure on stage |
| `@react-native-community/datetimepicker`, `expo-notifications` | Custom calendar-range picker and time sheet; in-app countdown pills | Fewer native dependencies; identical in Expo Go on every phone |
| Tabs Trips · Plan · Money · Feed · More | Trips · Plan · Money · Feed · **Profile** (settings live under Profile) | The avatar/passport profile already existed |
| Inter font, pastel initial avatars | Instrument Serif (titles) + Plus Jakarta Sans (text), Avataaars avatars | Chosen with the final "Editorial Sand" style |
| Multi-generational mode (one toggle) | Easy mode **plus** separate Text size, Bigger buttons, Stronger contrast, Reduce motion and Haptics settings | Different users need different help; the preset keeps the one-tap option |
| SDK 51 version pins | Expo SDK 58 (native modules installed with `npx expo install`) | Project was already on SDK 58 |
| F13 Split & Regroup | Not built | COULD tier; the demo is complete without it |

Still to do by hand: create the Firebase project and deploy `firestore.rules` (README → Cloud mode),
build the APK with EAS, test on both demo phones (especially the Instagram Stories intent), and rehearse
with `docs/demo-script.md`.

---

## Phase 2 — Design-system restyle · lifecycle home · trips, members, invites · repository seam · seed v1  (M)
**Goal:** the app looks like the reference, holds real trips, and can run from seed data with no network.

**Add / change**
- Theme: `src/theme/colors.ts`, `spacing.ts`, `theme.ts` per spec §6 (dark default, light kept, `radius` object, `textScale`);
  `src/stores/settingsStore.ts` (`appearance`, `multiGen` placeholder, `demoMode`, persisted in AsyncStorage).
- Components: `Chip`, `StatusPill`, `HeroCard`, `AvatarStack`, `IconButton`, `PillButton` (evolves `PrimaryButton`, same props),
  `SectionHeader`, `OfflineBanner` (static for now), restyle `Card`, `EmptyState`, `ValidatedInput`.
- Logic: `src/logic/lifecycle.ts` (`deriveStage`), `src/logic/inviteCode.ts` (32-char alphabet, `expo-crypto` randomness),
  `src/logic/avatarColor.ts` (uid hash → pastel palette).
- Models: Trip/Member deltas, `TripStage`, `TripBurnPolicy` default.
- Data: `src/services/repositories/types.ts` (`TripRepository`, `MemberRepository`), `firestoreTripRepository.ts`,
  `memoryTripRepository.ts` (seed-backed), `src/services/repositoryProvider.ts` (picks implementation by `demoMode`),
  `src/services/tripService.ts`; `src/stores/tripStore.ts` (`trips`, `currentTripId`, create/join/leave/remove).
- Screens: `src/screens/trips/TripsScreen.tsx` (lifecycle home, chips + hero cards), `TripOverviewScreen.tsx` (four stage variants),
  `CreateTripScreen.tsx`, `JoinTripScreen.tsx`, `MembersScreen.tsx`; `src/navigation/TabNavigator.tsx` → Trips · Plan · Money · Feed · More,
  `src/navigation/TripStack.tsx`.
- Seed: `src/demo/seed.ts` v1 (four trips, one per stage, dates relative to now; five members with avatar colors).
- Assets: `src/assets/covers/*.jpg` + `credits.json` (photographer, URL, license per image); `design/motif.svg` (route-and-dots, first draft).
- Repo root: `firestore.rules` v1 (member-only reads, organizer-only destructive writes), `firestore.indexes.json`, `firebase.json`.

**Dependencies:** `expo-linear-gradient ~13.0.2`, `expo-image ~1.12.x`, `react-native-svg 15.2.0`, `@expo-google-fonts/inter`, `date-fns ^3`.

**Tests:** `__tests__/lifecycle.test.ts` (every branch of `deriveStage`, override precedence), `__tests__/inviteCode.test.ts`
(length, alphabet, no `0 O 1 I`, validator rejects lowercase/short), `__tests__/avatarColor.test.ts` (deterministic, palette membership),
`__tests__/tripValidation.test.ts` (name/destination/dates/cover).

**Demo checkpoint:** four seeded trips filtered by All / Upcoming / Ongoing / Past; Phone A creates "Rome" and shows a code; Phone B
joins; the avatar stack gains a member on both phones; the overview card renders differently for each stage.

**Rubric advanced:** icons/graphics (motif + tokens), intuitive UI, architecture (repository seam), addresses prompt (trip management,
multiple users), data handling (rules v1).

## Phase 3 — Swipe to Shape · 2 vetoes · Consensus Map · Instagram intent spike  (L)
**Goal:** the signature collaboration mechanic, fully offline-testable, plus de-risking the social-media Exceeds moment.

**Add / change**
- Models: `SwipeCard`, `Swipe`, `Veto`, `Category`; remove `Vote`.
- Logic: `src/logic/consensus.ts` (§4.1), `src/logic/deckBuilder.ts` (catalog + member + link cards → deck order, skips swiped cards,
  interleaves categories, applies `categoryPrefs`), `Validator.vetoLimit`.
- Data: `src/data/catalog/{rome,prague,lisbon,tokyo}.json` (own descriptions, image keys from `credits.json`, coordinates, tags,
  `estCostCents`, `durationMin`); `src/services/repositories/deckRepository.ts` (Firestore + memory); `src/stores/deckStore.ts`,
  `src/stores/consensusStore.ts` (memoized selectors over cards/swipes/vetoes).
- Components: `SwipeDeck` (gesture-handler + reanimated, three directions, undo), `SwipeCardView`, `ConsensusBar`, `EquityMeter`,
  `CategoryAgreementRow`.
- Screens: `src/screens/plan/PlanScreen.tsx` (segmented Deck / Consensus / Itinerary; replaces `ItineraryScreen` placeholder as the
  tab root), `DeckScreen.tsx`, `ConsensusScreen.tsx`, `AddCardScreen.tsx`, `VetoSheet.tsx`.
- Spike (timeboxed 1 day, result recorded in `docs/spikes.md`): `src/services/socialShareService.ts#shareToInstagramStory(fileUri)`
  using `expo-intent-launcher` + `expo-file-system.getContentUriAsync` on both demo phones; confirm the `source_application` Meta app id
  requirement and the fallback path.

**Dependencies:** `react-native-reanimated ~3.10.1` (+ babel plugin), `expo-haptics ~13.0.1`, `expo-intent-launcher ~11.0.1`,
`expo-file-system ~17.0.1`.

**Tests:** `__tests__/consensus.test.ts` (strict majority, must-do weighting, veto exclusion, early rejection, denominator switch after
auto-opt-out, equity meter, agreement by category, near-miss detection, deterministic ordering), `__tests__/deckBuilder.test.ts`,
`__tests__/validator.test.ts` (+ `vetoLimit`, `socialUrl`).

**Demo checkpoint:** both phones swipe the Rome deck privately; up-swipe marks a must-do; a third veto is refused with a message; the
Consensus Map shows Group must-dos / Matched / Talk about it / Dropped with totals only, and the equity meter shows each traveler's
must-do hit rate. Spike result: Instagram opens with a test image in the Stories composer.

**Rubric advanced:** innovation (Exceeds), collaboration, classes/modules (pure `consensus.ts` under 25+ tests), social media (de-risked).

## Phase 4 — Itinerary · semantic validation · booking-detail items · Ghost Prevention  (M)
**Goal:** matched cards become a schedule that refuses to be impossible, and decisions resolve themselves.

**Add / change**
- Models: `ItineraryItem` deltas (`status`, `kind`, `durationMin`, `location`, cost fields, `participantUids`, `details`), `Decision`, `Place`.
- Logic: `src/logic/geo.ts` (haversine, travel minutes by mode), `src/logic/schedule.ts` (sort, gaps, overlaps, populate proposed items
  from consensus output), `src/logic/ghostPrevention.ts` (§4.4), `Validator` semantic rules (§4.5 rows 1-4, 8-9).
- Data: `src/services/repositories/itineraryRepository.ts`, `decisionRepository.ts`, `src/services/timeService.ts` (server-offset
  sampling), `src/services/notificationService.ts` (local deadline reminders); `src/stores/itineraryStore.ts`, `decisionStore.ts`.
- Components: `DayTimeline`, `ItemCard`, `BookingDetails` (`InfoTile`, `PriceBreakdown`, amenities row), `CountdownPill`, `ConflictBanner`.
- Screens: `src/screens/plan/ItineraryScreen.tsx` (real), `ItemEditorScreen.tsx` (day/time pickers, kind, cost, location picker from
  catalog places), `ItemDetailScreen.tsx` (Booking Details layout for lodging/transport), `DecisionSheet.tsx` (set deadline + warning).

**Dependencies:** `expo-notifications ~0.28.x`, `@react-native-community/datetimepicker 8.0.1`.

**Tests:** `__tests__/geo.test.ts` (known city-pair distances ±2 %), `__tests__/schedule.test.ts` (overlap detection, gap math,
populate-from-consensus), `__tests__/itineraryValidator.test.ts` (within trip, overlap, travel feasibility incl. "no coordinates →
skip", lodging range), `__tests__/ghostPrevention.test.ts` (all transitions, idempotent re-derivation, per-head recalculation,
denominator hand-off to consensus, reopen resets).

**Demo checkpoint:** organizer closes the deck → matched cards appear as proposed items; dragging the Colosseum to 09:00 after the
Vatican ends at 08:50 shows "need ~35 min, have 10"; an overlapping item is refused; a seeded decision with a 60-second deadline turns
amber, flips to auto-opt-out, and the villa's per-head cost rises on both phones.

**Rubric advanced:** input validation (Exceeds: syntactic + semantic), scheduling, organization ("important information"), innovation.

## Phase 5 — Quiet Budget · expenses · Settle Up · QR receipt split  (L)
**Goal:** the budgeting pillar with a privacy property we can state in one sentence.

**Add / change**
- Models: `Expense` deltas, `BudgetCap` (local), `ComfortZone`, `ComfortTier`.
- Logic: `src/logic/comfortZone.ts` (§4.2 tiers, flags, alternatives), `src/logic/splitter.ts` (§4.3 equal/percent/itemized with
  largest-remainder), `src/logic/settleUp.ts` (greedy ≤ N-1 transfers), `src/logic/qrPayload.ts` (`{v,t,e,k}` encode/decode/validate),
  `Validator` rows `splitSums`, `percentSums`, `splitMembersAreTripMembers`, `budgetCap`.
- Data: `src/services/budgetCapService.ts` (SecureStore read/write/purge; no Firestore import allowed — enforce with an ESLint
  `no-restricted-imports` rule for this file), `src/services/repositories/expenseRepository.ts`, `comfortZoneRepository.ts`
  (`runTransaction` min/epoch/publishedCount); `src/stores/budgetStore.ts`, `expenseStore.ts`.
- Components: `BudgetSlider` ("Only you can see this number"), `ComfortZoneCard`, `SplitEditor` (equal / percent / itemized),
  `ReceiptQr`, `QrScanner`, `TransferList`.
- Screens: `src/screens/money/MoneyScreen.tsx` (segmented Budget / Expenses / Settle Up; replaces `BudgetScreen` placeholder),
  `AddExpenseScreen.tsx`, `ScanReceiptScreen.tsx`, `SettleUpScreen.tsx`.
- Rules: `meta/comfort` key whitelist and monotonic `minTier`; expense `amountCents` int > 0; payer/organizer edit.

**Dependencies:** `expo-secure-store ~13.0.2`, `react-native-qrcode-svg ^6.3`, `expo-camera ~15.0.x` (barcode scanning).

**Tests:** `__tests__/comfortZone.test.ts` (tier buckets at boundaries, min aggregation, epoch republish, day-total flagging,
alternative selection), `__tests__/splitter.test.ts` (sums always equal amount for 1-9 members, percent rounding, itemized tax/tip),
`__tests__/settleUp.test.ts` (zero-sum, ≤ N-1 transfers, deterministic, every net balance cleared), `__tests__/qrPayload.test.ts`
(round-trip, rejects foreign trip ids, size < 200 chars).

**Demo checkpoint:** Phone A sets $80/day, Phone B $200/day → both show "$$ · up to $100/day · 2 of 2 set a budget", neither shows
the other's number; a $120 dinner card is flagged "stretches the comfort zone" with a cheaper alternative; Phone A logs a receipt,
shows the QR, Phone B scans and appears in the split; a 90 % percent split is refused; Settle Up lists two transfers.

**Rubric advanced:** budgeting, data handling (Exceeds: private-by-design, cents), validation, innovation.

## Phase 6 — Trip Feed · checklist · Traveler Profile & Needs · multi-generational mode · Help update  (S-M)
**Goal:** communication and organization pillars, the accessibility Exceeds story, and the correlation explained in the app.

**Add / change**
- Models: `TravelerProfile`, `Needs`, `Member` deltas, `ChecklistItem.category`.
- Logic: `src/logic/needs.ts` (aggregate group flags, card/item tag conflicts), `src/logic/checklist.ts` (progress, grouping, starter
  templates by trip length).
- Data: `src/services/repositories/feedRepository.ts`, `checklistRepository.ts`, `profileRepository.ts` (`users/{uid}/private/profile`);
  `src/stores/feedStore.ts`, `checklistStore.ts`, `profileStore.ts`; `settingsStore.multiGen` wired into `theme.ts` (`textScale`, targets).
- Components: `MessageBubble`, `PinnedCard`, `ChecklistRow`, `ProgressRing`, `NeedsBadge`, `HelpTip` ("?" `IconButton` + 3-line sheet).
- Screens: `src/screens/feed/FeedScreen.tsx` (segmented Messages / Checklist), `src/screens/profile/ProfileScreen.tsx`, `NeedsScreen.tsx`,
  `src/screens/MoreScreen.tsx` (Profile, Appearance, Multi-generational mode, Credits, Demo mode, Help, Sign out),
  `src/screens/help/HelpScreen.tsx` (`ITEMS` → the nine-row correlation table of spec §1; Settle Up copy softened).

**Dependencies:** none new.

**Tests:** `__tests__/needs.test.ts` (aggregation never exposes identities when `shareNeedsWithGroup` is false; tag conflicts),
`__tests__/checklist.test.ts` (progress, assignee filters, templates), `__tests__/typeScale.test.ts` (×1.25 scale, 56 dp targets).

**Demo checkpoint:** organizer pins "Meet at Termini 08:00"; "first-aid kit" assigned to Anna with a progress ring; Phone B sets
limited mobility → both phones badge the "stairs" card; multi-gen toggle enlarges type and targets live; TalkBack reads a status pill;
Help screen shows the correlation table.

**Rubric advanced:** communication, organization, UX design (Exceeds), intuitive UI + clear instructions, addresses prompt (correlation explained).

## Phase 7 — Offline-first SQLite · durable demo mode · Ripple Effect  (M)
**Goal:** the venue backup plan becomes architecture, and schedule changes explain their consequences.

**Add / change**
- Data: `src/services/db/sqlite.ts` (schema + migrations, `expo-sqlite` async API), `src/services/repositories/sqlite*Repository.ts`
  (mirrors of each Firestore repository), `src/services/syncService.ts` (write-ahead outbox `SyncOp`, snapshot listeners → cache,
  last-write-wins by `updatedAt`, exponential retry), `src/services/networkService.ts` (NetInfo); `src/stores/syncStore.ts`
  (`online`, `pendingCount`, `lastSyncedAt`); `repositoryProvider.ts` now returns SQLite-backed repos in demo mode and
  SQLite-cached Firestore repos otherwise; fix the persistence comment in `src/App.tsx`.
- Seed: `src/demo/seed.ts` v2 (persisted to SQLite; adds swipes, decisions, items, expenses, posts; one decision expiring 60 s after
  seeding), `src/demo/demoMode.ts` (enter/exit, reseed).
- Logic: `src/logic/ripple.ts` (after move/cancel: overlaps, travel breaks, orphaned decisions, affected expenses; best near-miss
  replacement in zone and fitting the gap); `src/components/RippleSheet.tsx`, real `OfflineBanner` ("Offline — 2 changes waiting").

**Dependencies:** `expo-sqlite ~14.0.6`, `@react-native-community/netinfo 11.3.1`.

**Tests:** `__tests__/syncQueue.test.ts` (FIFO per doc, idempotent replay, LWW merge, retry backoff), `__tests__/demoSeed.test.ts`
(seed passes every validator; exactly one trip per stage for a fixed "now"; no Firestore paths referenced), `__tests__/ripple.test.ts`.

**Demo checkpoint:** airplane mode on → banner, add an expense, banner counts it, airplane mode off → synced; cancel the Vatican item →
Ripple sheet lists the travel-time break and offers the Borghese Gallery near-miss; cold start in demo mode with no network.

**Rubric advanced:** data handling (Exceeds: integrity + accessibility), architecture (Expert: Repository + Sync), presentation protocols
(backup plan), scheduling.

## Phase 8 — Remember: Story Board · Instagram Stories direct share · TikTok · link intake · Trip Burn · (stretch) Split & Regroup  (L)
**Goal:** complete "through completion", bank the 5-point social-media row, and finish the data-protection story.

**Add / change**
- Models: `StoryItem`, `Trip.burn`, `RegroupWindow`, `CheckIn`.
- Logic: `src/logic/storyBoard.ts` (sort by `takenAt`, group by day and place), `src/logic/linkIntake.ts` (TikTok/Instagram URL →
  card draft, handle extraction), `src/logic/tripBurn.ts` (`expireAt` per policy, purge plan), `src/logic/regroup.ts` (stretch).
- Services: `socialShareService.ts` (Instagram Stories intent with `data` + `type` + grant flag; share sheet via `expo-sharing` with
  TikTok as a target; TikTok/Instagram deep links via `Linking`; no `EXTRA_STREAM` intents — see spec F8), `mediaService.ts` (picker, 480 px thumbnail ≤ 100 KB via image-manipulator, local originals),
  `oembedService.ts` (TikTok oEmbed, online only, cached), `burnService.ts` (device purge + "Export first"), repositories
  `storyRepository.ts`, `regroupRepository.ts`.
- Components: `StoryTile`, `RecapCard` (view-shot target, 9:16), `ShareSheet` (Instagram Stories / TikTok / More), `BurnCountdown`,
  `RegroupPinList` (stretch).
- Screens: `src/screens/remember/StoryBoardScreen.tsx`, `AddMemoryScreen.tsx`, `RecapShareScreen.tsx`, `src/screens/plan/PasteLinkSheet.tsx`
  (explicit Paste button + clipboard detection prompt), `src/screens/trips/BurnSettingsScreen.tsx`, `src/screens/go/RegroupScreen.tsx` (stretch).
- Firestore: TTL policies on `posts.expireAt` and `checkins.expireAt`; rules for author/organizer deletes.

**Dependencies:** `expo-image-picker ~15.0.7`, `expo-media-library ~16.0.5`, `expo-image-manipulator ~12.0.5`, `expo-sharing ~12.0.1`,
`expo-clipboard ~6.0.3`, `react-native-view-shot 3.8.0`, `expo-location ~17.0.1` (stretch only).

**Tests:** `__tests__/storyBoard.test.ts`, `__tests__/linkIntake.test.ts` (tiktok.com, vm.tiktok.com, instagram.com reels/p/ URLs;
rejects http and other hosts), `__tests__/tripBurn.test.ts` (`expireAt` math, which fields are purged, Story Board kept by default),
`__tests__/regroup.test.ts` (stretch).

**Demo checkpoint:** Story Board groups three photos and a check-in under "Day 2 · Trastevere"; *Share to Instagram Stories* opens
Instagram with the recap card loaded (not posted); *Share to TikTok* opens the share sheet with TikTok listed; a pasted TikTok link
becomes a deck card; the Remember card reads "Location data deletes in 6 days".

**Rubric advanced:** social media (Exceeds), data handling (Exceeds: protection), addresses prompt (completion), innovation.

## Phase 9 — Polish · icon · licenses & copyright · judge-facing planning docs · EAS build · demo script  (S-M)
**Goal:** nothing on stage is improvised, and every rubric row has an artifact.

**Add / change**
- Icon and graphics: the official Atlas logo (`assets/brand/logo.png`), `assets/icon.png`, `assets/adaptive-icon.png`, `assets/splash.png`; motif
  reused in onboarding, empty states, Consensus Map nodes; `app.json` icon/splash/version/`android.versionCode`.
- Docs: `docs/licenses.md` (every package → license; every photo → photographer/URL/license; Ionicons glyphs; trademark notice for
  Instagram/TikTok names), `docs/user-journey.md` (persona, journey map Dream → Remember, wireframe exports, design rationale),
  `docs/architecture.md` (layer diagram, pattern names: MVVM, Repository, Strategy, write-ahead outbox, pure domain layer),
  `docs/test-report.md` (Jest summary pasted from `npm test`), `docs/demo-script.md` (below, expanded with speaker assignments),
  `docs/sources.md` (WCAG 2.2, Material touch targets, Firebase rules/TTL docs, Meta "Sharing to Stories" docs, Expo SDK 51 docs).
- Quality: `src/components/ErrorBoundary.tsx`, TalkBack pass script, FlatList tuning, `npm run typecheck` + `lint` clean, remove every
  `console.log`.
- Build: `eas.json` (preview APK profile), `eas build -p android --profile preview`, install on both phones; Expo Go remains the fallback.

**Dependencies:** `eas-cli` (global dev tool). No new runtime packages.

**Tests:** `__tests__/licenses.test.ts` (every `dependencies` key in `package.json` appears in `docs/licenses.md`; every cover in
`credits.json` has a credit line) — automated copyright compliance; full suite green.

**Demo checkpoint:** three timed full run-throughs with the 1-minute warning, one of them entirely in demo mode with Wi-Fi off; set-up
drill under 3 minutes with no judge interaction; README, source, licenses and planning docs open on the laptop.

**Rubric advanced:** planning process (Exceeds), icons (Exceeds), documentation & copyright (Exceeds), all presentation rows, protocols.

---

## Rubric traceability matrix

| Rating-sheet item (pts) | Feature(s) / artifact(s) that earn it | Target | Delivered in |
|---|---|---|---|
| Planning process (10) | `product-spec.md`, `roadmap.md`, `user-journey.md`, `architecture.md`, wireframes, `test-report.md`; terminology: MVVM, Repository, outbox sync, WCAG AA, Firestore TTL, semantic validation | 9-10 | P2-P8 content, P9 artifacts |
| Classes, modules, components (5) | Pure `logic/` modules (consensus, comfortZone, splitter, settleUp, ghostPrevention, ripple), `components/` library, one store per domain | 5 | P2-P5 |
| Mobile architectural patterns (5) | MVVM with Zustand ViewModels, Repository + provider (Firestore / SQLite / memory), write-ahead outbox, pure domain layer | 5 | P2, P7 |
| Innovation & creativity (5) | Swipe to Shape + vetoes + Consensus Map, Quiet Budget comfort zone, Ghost Prevention, lifecycle home, Trip Burn, Ripple Effect | 5 | P3-P6, P8 |
| UX design: journey, rationale, accessibility (5) | `user-journey.md`, Needs profile, Easy mode + display settings, `contrast.test.ts`, spec §6–7 | 5 | P6, P9, accessibility pass |
| Intuitive UI / clear instructions (5) | Onboarding, Help screen, `HelpTip` sheets, empty states with next action, undo everywhere | 5 | P2, P6 |
| Icons/graphics appropriate & consistent (5) | Route-and-dots icon reused as motif in onboarding, avatar stack, empty states, Consensus Map | 5 | P2 motif, P9 icon |
| User input validated (5) | Phase-1 syntactic rules + §4.5 semantic rules (dates in range, overlaps, travel time, split sums, deadlines, veto limit) | 5 | P1, P4, P5 |
| Addresses all parts of the prompt (10) | F1-F12 + F14 travel booking mapped to every keyword; Help screen explains the correlation in-app | 9-10 | P2-P8, F14, Help in P6 |
| Integrated with social media (5) | Instagram Stories direct intent (Exceeds), TikTok via share sheet + deep link + link intake (second platform), Instagram link intake | 5 | P8 (spike P3) |
| Data handling & storage (5) | Cents, validator at the boundary, member-only rules, SecureStore caps never in Firestore, SQLite outbox, TTL-based Trip Burn, private profile subcollection | 5 | P2, P5, P7, P8 |
| Documentation & copyright compliance (5) | `licenses.md`, `credits.json`, `sources.md`, in-app Credits, automated `licenses.test.ts` | 5 | P9 |
| Presentation: organized, logical (10) | Demo script below; one trip walked Dream → Remember | 9-10 | P9 |
| Presentation: confidence, body language, eye contact, voice (10) | Three timed rehearsals; speaker rotation per beat; phones on stands so hands are free | 9-10 | P9 |
| Answering questions (10) | Q&A prep list below; spec §4 algorithms and §8 risks as the answer bank | 9-10 | P9 |
| Presentation protocols (10) | Three devices exactly, no judge scanning (we scan our own QR), no leave-behinds, no external speakers, topic alignment | 10 | P9 + spec §8 |

All sixteen rating-sheet rows (110 points) appear above.

## 7-minute demo script outline

Devices: Phone A (organizer, Nadal), Phone B (traveler, Anna), laptop (slides as PDF, VS Code with README/source/`licenses.md`,
`npm test` output). Every beat has a named speaker; all members present at least twice.

| Time | Beat | On screen | Talking point |
|---|---|---|---|
| 0:00-0:30 | Hook + prompt | Phone A: lifecycle home, four trips under All / Upcoming / Ongoing / Past | "One trip, four stages — planning through completion. Collaboration, communication, scheduling, budgeting, organization, trip management each have a mechanism, not a chat thread." |
| 0:30-1:15 | Planning process + architecture | Laptop: `product-spec.md` feature tiers, `architecture.md` layer diagram, Jest run (green) | Industry terms: MVVM, Repository pattern, pure domain layer, unit tests, WCAG AA tokens. Show the roadmap's phase gates. |
| 1:15-2:30 | Dream — Swipe to Shape | Both phones swipe; Phone B vetoes; Consensus Map updates; paste a TikTok link → card | Collaboration without the loudest voice winning; aggregate-only results; equity meter; TikTok as an input platform. |
| 2:30-3:30 | Plan — itinerary + validation + Ghost Prevention | Deck closes → proposed items; travel-time and overlap errors; 60-s decision flips to auto-opt-out, per-head cost rises | Syntactic **and** semantic validation; deadlines that resolve themselves; "important information" booking-details item. |
| 3:30-4:30 | Go — Quiet Budget, expense, QR split, offline | Caps set on both phones, zone shows "$$"; receipt QR on A, scanned by B; airplane mode → banner → sync | Private cap lives in Android Keystore, never in Firestore; cents, not floats; SQLite outbox = the venue backup plan. |
| 4:30-5:30 | Remember — Story Board + Instagram + Settle Up + Trip Burn | Recap card → *Share to Instagram Stories* opens Instagram; Settle Up "2 payments"; burn countdown | Works directly with Instagram; TikTok in and out (link intake, share sheet); data deleted on a schedule, server-side via TTL. |
| 5:30-6:30 | UX, accessibility, icon, documentation | Multi-gen toggle live; TalkBack on a status pill; icon → motif in UI; laptop: `licenses.md`, `credits.json`, README | Journey map + rationale; color never alone; 48/56 dp; every photo and package credited. |
| 6:30-7:00 | Close | Phone A back on the home screen | Recap the six keywords in one sentence each; what ships next (Ripple, Regroup); invite questions. |

Q&A answer bank (rehearse): *Why not fewest payments?* NP-hard, greedy ≤ N-1. *How private is the budget really?* Only a min tier in one
doc, no uid; 2-person limit disclosed. *What happens with no internet?* SQLite outbox, demo today was offline for beat 5. *Why cut NFC/BLE?*
Dev-build only, no rubric delta, QR and offline cache cover the user need. *Where does data go after the trip?* TTL purge + device purge,
Story Board kept by choice.
