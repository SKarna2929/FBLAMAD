# Atlas — Product Specification

> **Backend update (Dec 2026):** this plan was written when the cloud backend was Firebase. The app now uses
> Supabase (Postgres + row level security); Firestore rules and TTL below map to `supabase/migrations/`.
> Current design: [`architecture.md`](architecture.md) and [`supabase-setup.md`](supabase-setup.md).

FBLA 2026-27 Mobile Application Development · topic **"Together We Go: Group Trip Planner"** · our app: **Atlas**.
Planning document for Phases 2-9 (companion: [`roadmap.md`](./roadmap.md)). Vocabulary follows `src/`:
**screens → stores (Zustand ViewModels) → services/repositories → Firebase/SQLite**, pure-TS `models/` + `logic/` + `validator.ts`
under Jest. Money is integer **cents**, calendar dates are ISO `YYYY-MM-DD`, instants are epoch ms.

## 1. Vision & prompt correlation

A group trip fails in four predictable places: nobody wants to be the one who says "too expensive", the loudest person picks the
activities, the quiet person never answers the group chat, and the memories end up scattered across six camera rolls. Atlas
is a **single trip object that morphs through four stages — Dream, Plan, Go, Remember** — and attacks each failure with a
mechanism rather than a chat thread: private swiping that only reveals consensus, private budget caps that only reveal a group
"comfort zone", decision deadlines that resolve themselves, and a shared Story Board that posts straight to Instagram Stories.
Everything is offline-first because trips (and FBLA venues) do not have reliable internet.

| Prompt wording | Feature(s) that cover it | Where a judge sees it |
|---|---|---|
| collaboration | F3 Swipe to Shape + Consensus Map; F1 members & invite codes | Two phones swipe, Consensus Map updates live |
| communication | F7 Trip Feed (pinned announcement + messages); F6 Ghost Prevention nudges | Feed tab; countdown pill on an open decision |
| scheduling | F4 Itinerary with semantic validation; F6 deadlines; F12 Ripple Effect | Overlap / travel-time error; move an item, see downstream conflicts |
| budgeting | F5 Quiet Budget + Expenses + Settle Up + QR receipt split | Private cap → group comfort zone; scan a receipt QR |
| organization | F7 packing checklist with assignees; F4 lodging/transport "booking details" items; F9 Traveler Profile & Needs | Checklist progress ring; check-in/check-out tiles |
| trip management | F1 trips/roles/invites; F2 lifecycle home; F10 offline + demo mode; F11 Trip Burn | All / Upcoming / Ongoing / Past chips; airplane-mode demo |
| "from planning through completion" | F2 Dream → Plan → Go → Remember; F8 Story Board; F5 Settle Up; F11 Trip Burn | One trip walked through all four stages in the demo |
| "important information" | F4 lodging/transport items (confirmation code, address, check-in/out); F7 pinned announcement | Booking Details layout from the reference design |
| "multiple users" | Roles (organizer/traveler), member-only security rules, per-user swipes/caps/needs | Firestore rules excerpt in the planning docs |

`src/screens/help/HelpScreen.tsx` now maps every row of this table to its feature and its location in the app (done in Phase 6).
Phase 6 updates its `ITEMS` array to the table above (one card per row, same `keyword → feature` layout) and softens Settle Up
copy to "settles in at most N-1 payments" (the exact minimum is NP-hard; see §4.3). The "correlation explained in the instructions"
requirement of the *addresses all parts of the prompt* rubric row is satisfied by this screen plus onboarding slide 1.

## 2. Information architecture: the lifecycle-morphing home

One `Trip` document, one derived `stage`, four different home cards. The stage is **computed, never stored**, except for an
organizer override (`trip.stageOverride`) and the deck-closed timestamp.

```ts
// src/logic/lifecycle.ts (pure)
deriveStage(trip, todayIso, confirmedItemCount): TripStage
  if trip.stageOverride === 'remember' || todayIso > trip.endDate            → 'remember'
  if todayIso >= trip.startDate                                              → 'go'
  if trip.deckClosedAt != null || confirmedItemCount > 0 || override==='plan' → 'plan'
  otherwise                                                                  → 'dream'
```

| Stage | Reference chip | Home card shows | Primary CTA (white pill) | Secondary |
|---|---|---|---|---|
| Dream | Upcoming | Hero photo, "Deck: 3 of 5 travelers finished", comfort zone tier, member avatar stack | **Swipe the deck** | Invite · Set my budget |
| Plan | Upcoming | Next decision countdown, days-until-start, itinerary completeness (confirmed / proposed), unresolved conflicts count | **Open itinerary** | Resolve conflicts · Packing list |
| Go | Ongoing | Today's timeline (next item + travel time), spend today vs. comfort zone, offline badge, regroup window if active | **Add expense** | Check in · Post a memory |
| Remember | Past | Story Board cover collage, Settle Up status ("2 payments left"), Trip Burn countdown | **Share recap** | Settle up · Export trip |

The Home list’s “Your trips” filter maps directly to stages: **All** = every trip · **Upcoming** = Dream + Plan · **Ongoing** = Go ·
**Past** = Remember. Each trip post names the same stage with an icon and text, so the filter is never the only cue.

```mermaid
flowchart LR
    D["Dream<br/>swipe deck open<br/>caps being set"] -->|"deck closed by organizer<br/>or deck deadline passes"| P["Plan<br/>itinerary + deadlines<br/>conflicts resolved"]
    P -->|"today reaches startDate"| G["Go<br/>today view · expenses<br/>check-ins · feed"]
    G -->|"today passes endDate<br/>or organizer ends trip"| R["Remember<br/>story board · settle up<br/>recap share"]
    R -->|"endDate + burn days"| B(("Trip Burn<br/>location + personal<br/>data purged"))
    classDef chip fill:#17181A,stroke:#6B6C72,color:#F5F5F7
    class D,P,G,R chip
```

Navigation (replaces the Phase-1 Trips/Itinerary/Budget/More tabs): root tabs **Trips · Plan · Money · Feed · More**, with the
selected trip held in `tripStore.currentTripId` (persisted). *Trips* is the lifecycle home; tapping a card opens `TripOverviewScreen`
(the stage-morphing card expanded). *Plan* hosts a segmented control Deck / Consensus / Itinerary. *Money* hosts Budget / Expenses /
Settle Up. *Feed* hosts Messages / Checklist. Story Board and Regroup live under Overview because they are stage-specific.

## 3. Consolidated feature set

Tiers: **MUST** = needed for the rubric baseline and the 7-minute demo · **SHOULD** = high rubric yield, bounded effort ·
**COULD** = only after every MUST/SHOULD is demo-stable · **CUT** = not in this product. Feasibility is for Expo SDK 51 in **Expo Go on
Android** (no dev build) unless stated.

| # | Feature | Tier | Absorbs from the brainstorm |
|---|---|---|---|
| F1 | Trips, members, roles, invite codes | MUST | Trip management (Phase-1 plan) |
| F2 | Lifecycle home (Dream → Plan → Go → Remember) | MUST | Lifecycle morphing home screen |
| F3 | Swipe to Shape + 2 vetoes + Consensus Map | MUST | Blind-Vibe Matching, Interest Ranking, Compromise Calculator, Group Compatibility Map, Trade-Off Visualizer, Preference Equity Meter, `Vote.rank`/FairnessEngine |
| F4 | Itinerary with semantic validation + booking-detail items | MUST | Semantic validation (#8), "important information" |
| F5 | Quiet Budget + Expenses + Settle Up + QR receipt split | MUST | Quiet Budget (#1), Dynamic Micro-Budget Guardrails, QR half of Bill Bumping (#4), Expenses + Settle Up |
| F6 | Ghost Prevention deadlines | SHOULD | Ghost Prevention & auto-lock (#3) |
| F7 | Trip Feed + packing checklist | MUST | Communication / Organization (Phase-1 plan) |
| F8 | Remember: Story Board + direct Instagram Stories share + TikTok/Instagram link intake | MUST | Story Board (#5), share-target integration (#2, reduced to paste-link intake) |
| F9 | Traveler Profile with Needs + multi-generational mode | SHOULD | Traveler Profiles, Needs profile + multi-gen (#5) |
| F10 | Offline-first + demo mode | MUST | README Phase 7; venue constraints; the "works without signal" half of BLE radar |
| F11 | Trip Burn | SHOULD | Trip Burn (#6) |
| F12 | Ripple Effect | COULD | What-If Simulator, Ripple Effect Engine, Instant Alternative Finder, Schedule Rebuilder |
| F13 | Split & Regroup (manual check-in pins) | COULD | Personal Paths, Shared Anchors, Split & Regroup (#7) |
| — | NFC bill bumping · BLE mesh radar · inbound share-target intents · continuous location | CUT | see end of section |

### F1 · Trips, members, roles, invite codes — MUST
Create a trip (name, destination, dates, cover from the licensed photo set), join by 6-character code (alphabet without `0 O 1 I`),
organizer/traveler roles, leave/remove. Invite sheet uses RN `Share` (SMS, WhatsApp, Instagram DM, etc. = social platforms as a
by-product). **Rubric:** addresses prompt, data handling (member-only rules). **Expo:** fully supported. **Demo:** Phone B joins with
the code shown on Phone A; the avatar stack gains a face.

### F2 · Lifecycle home — MUST
§2. Home is a small social feed made only of real crew activity (`src/logic/homeFeed.ts`): a header with the bell, a stories row (the last 7 days of Story Board memories, new ones ringed), one bar that finds a trip, plans a place, saves a link or takes an invite code, then each trip as a `TripPost` to open, share, chat about and love. Hearts are stored on each member’s own entry, which the database lets only them (or the organizer) write. What you’ve already seen stays on the phone. **Rubric:** addresses "planning through completion", intuitive
UI, innovation. **Expo:** pure UI. **Demo:** four seeded trips, one per stage, so every chip has content.

### F3 · Swipe to Shape + 2 vetoes + Consensus Map — MUST
Each traveler privately swipes the trip deck (right = yes, left = no, up = must-do) and holds **two vetoes** per trip that exclude a
card outright. The Consensus Map shows aggregate results only: *Group must-dos*, *Matched*, *Talk about it* (contested, with the
trade-off: time slot + cost tier), *Dropped*. Per-category agreement % (Compatibility Map) and a per-member **equity meter** (share of
your must-dos that made it) replace the separate brainstorm screens. Deck = bundled destination catalog + member-added cards + link
cards (F8). **Rubric:** innovation, collaboration, classes/modules (pure `logic/consensus.ts`). **Expo:** gesture-handler +
reanimated, supported. **Demo:** both phones swipe; Phone B vetoes the club night; Consensus Map updates; equity meter shows everyone
got a must-do.

### F4 · Itinerary with semantic validation + booking-detail items — MUST
Day-by-day schedule populated from matched cards plus manual items. Item kinds: activity, food, lodging, transport, free time.
Lodging/transport items render the reference's **Booking Details** layout (check-in / check-out tiles, confirmation code, address,
price breakdown). Validator (§4.5) blocks items outside trip dates, overlapping items, and impossible travel times. **Rubric:** input
validation Exceeds, scheduling, organization. **Expo:** pure. **Demo:** drag the Colosseum to 09:00 when the Vatican ends at 08:50
→ "need ~35 min, have 10".

### F5 · Quiet Budget + Expenses + Settle Up + QR receipt split — MUST
Private daily cap (slider, stored in SecureStore, **never written to Firestore**) → group sees only a comfort-zone tier (§4.2). Items
that stretch the zone are flagged with tier-matched alternatives, without naming anyone. Expenses in cents with equal / percent /
itemized splits; the payer shows a QR, others scan to join the split (replaces NFC). Settle Up produces ≤ N-1 transfers. **Rubric:**
innovation, data handling Exceeds (private-by-design), semantic validation (splits must sum), budgeting. **Expo:** `expo-secure-store`,
`react-native-qrcode-svg`, `expo-camera` barcode scanning — all in Expo Go. **Demo:** Phone A sets $80/day, Phone B $200/day; zone
reads "$$ · up to $100/day"; Phone A shows a receipt QR, Phone B scans and lands in the split.

### F6 · Ghost Prevention deadlines — SHOULD
Any deck, item, or expense-join can carry a `Decision` with a deadline. Countdown pill → warning → non-responders are auto-opted-out
→ costs and the consensus denominator recalculate → lock (§4.4). Organizer can reopen. Local notification 1 h before the deadline.
**Rubric:** innovation, communication, scheduling. **Expo:** derived client-side from time; `expo-notifications` local scheduling works
in Expo Go SDK 51 on Android. **Demo:** seed a decision that expires 60 s into the demo; watch it flip and the per-head villa cost rise.

### F7 · Trip Feed + packing checklist — MUST
One pinned announcement (organizer), chronological messages, shared checklist with assignee avatars and a progress ring.
**Rubric:** communication, organization. **Expo:** pure Firestore. **Demo:** pin "Meet at Termini 08:00"; assign "first-aid kit" to Anna.

### F8 · Remember: Story Board + Instagram Stories direct share + link intake — MUST (the 5-point social-media row)
Photos (picked, not uploaded to a server), check-ins and notes auto-sort by `takenAt` into day groups with place names; a recap card is
rendered with `react-native-view-shot` and sent **directly into Instagram Stories** via `expo-intent-launcher`
(`com.instagram.share.ADD_TO_STORY` with the `content://` URI from `expo-file-system` as intent `data`, `type: image/*`,
`FLAG_GRANT_READ_URI_PERMISSION`, `packageName: com.instagram.android`). The same card reaches **TikTok** through the system share
sheet (`expo-sharing`, TikTok listed as a target) or TikTok's deep link via `Linking`; a direct `SEND` intent to TikTok is *not*
attempted because `EXTRA_STREAM` must be a parcelable URI, which `expo-intent-launcher` string extras cannot express. Inbound: paste a
TikTok/Instagram URL (`expo-clipboard`) → validator checks the host → becomes a deck card (TikTok oEmbed title/thumbnail when online,
branded placeholder offline). **Rubric:** social media Exceeds ("works directly with at least one social media application" =
Instagram), plus TikTok as the second incorporated platform. **Expo:** all in Expo Go; the Stories intent requires a free Meta app ID
in the `source_application` extra and falls back to the share sheet when Instagram is absent. **Demo:** tap *Share to Instagram
Stories* → Instagram opens with the recap card loaded (do not post).

### F9 · Traveler Profile with Needs + multi-generational mode — SHOULD
Dietary, mobility, pace, early-riser, kids-in-party, notes. Needs are private by default; the group sees only aggregated flags
("2 vegetarians, 1 limited mobility") that badge conflicting deck cards and itinerary items (`stairs`, `long-walk`, `late-night`).
Multi-generational mode = ×1.25 type scale, 56 dp targets, boosted contrast, outlined cards, reduced motion (§6). **Rubric:**
accessibility Exceeds, UX rationale. **Expo:** pure. **Demo:** flip the toggle live; TalkBack reads a status pill.

### F10 · Offline-first + demo mode — MUST
`Repository` interface with Firestore and SQLite implementations, a write-ahead outbox, last-write-wins merge, an offline banner, and
a **demo seed** (`src/demo/seed.ts`) that builds four trips with dates relative to `Date.now()` so "Ongoing" is always ongoing.
Demo mode uses the SQLite repository only — zero network. Note: the comment in `src/App.tsx` claims Firestore offline persistence is
on; the JS SDK's *persistent* cache needs IndexedDB, which React Native lacks, so Firestore in RN only has an in-memory cache that
dies with the process — SQLite *is* the offline guarantee (fix the comment in Phase 7). **Rubric:** data handling (integrity, accessibility), architecture patterns, presentation protocols. **Expo:** `expo-sqlite`
14 in Expo Go. **Demo:** airplane mode on, add an expense, banner shows "1 change waiting", airplane mode off, it syncs.

### F11 · Trip Burn — SHOULD
Organizer-set policy: purge check-in locations after N days and personal data (needs, caps, local originals) after M days; Story Board
kept unless opted out. Server-side guarantee via **Firestore TTL** on an `expireAt` Timestamp field (no Cloud Functions needed;
deletion typically within 24 h of expiry); device-side purge of SecureStore caps and local originals after an "Export first" prompt. **Rubric:** data handling Exceeds (protection), innovation.
**Expo:** pure. **Demo:** Remember card shows "Location data deletes in 6 days".

### F12 · Ripple Effect — COULD
When an item moves or is cancelled, list downstream conflicts (overlaps, travel-time breaks, orphaned decisions, affected expenses)
and offer the best **near-miss** card from the deck (same category, within comfort zone, fits the gap) as a replacement. No general
"what-if" simulator. **Rubric:** scheduling, innovation. **Expo:** pure reuse of the validator + consensus output.

### F13 · Split & Regroup (manual check-in pins) — COULD
Organizer opens a *regroup window* (anchor place, time range). Members tap "I'm here" / "Running late" with an optional one-shot
foreground GPS fix; pins exist only during the window and expire via TTL. No continuous tracking. **Rubric:** trip management,
innovation. **Expo:** `expo-location` foreground only.

### F14 · Travel booking: flights + stays on a map — SHOULD (built November 2026)
**Flights:** round trip / one way, from / to (airport codes or any city; "to" starts at the destination, "from" remembers the last
departure), depart and return days (within a day of the trip, never in the past), travelers (1–9) and cabin. Results per leg with
stops, departure-time and price filters and four sorts; *Cheapest* / *Fastest* badges; a details sheet with every plane, layover and
Saver / Standard / Flex fare; returns that leave before the outbound lands are hidden. Times are local to each airport (time-zone
maths in `logic/flightSearch.ts`). The booking flow is a pure reducer (`logic/flightBooking.ts`) held in a Zustand store; changing
the route, date, travelers or cabin clears stale choices. Chosen flights become proposed plan items (kind `transport`, tag
`flight`), and plans a flight makes impossible (before it lands, after the flight home leaves) get a warning.
**Where it lives:** a booking section per trip (`Book` route, its own bottom bar: **Explore · Flights · Stays · Saved**), opened from
the trip page or the plan; back leaves it. **Search:** one compact field shows what is being searched; tapping it opens a
step-by-step modal (where → when → who) instead of a form with every field visible. **Stays:** one view at a time — a list of
vertical cards (wide photo, generous padding, light 1 px border, no shadow) or a full map of minimal price-tag pins — switched by a
floating List / Map control; tapping a card or pin slides up a preview with Save and Add to plan. Filters for kind, price, rating
and sort open from the search field. **Saved:** hearts keep a per-trip shortlist on the phone (`logic/saved.ts`, unit-tested);
"Add to plan" is what shares a choice. A chosen stay becomes a proposed lodging item.
**Data:** a `BookingProvider` interface with a deterministic **sample** provider (fictional airlines and properties, labelled
"Sample" on screen) so it works offline at the venue; a real provider would sit behind our own server. **Rubric:** scheduling,
budgeting, organization, trip management, innovation.

### CUT — and the fallback that keeps the rubric points
| Cut | Why | Fallback |
|---|---|---|
| NFC bill bumping | `react-native-nfc-manager` needs a dev build; most Android demo phones vary in NFC behaviour; zero rubric delta over QR | QR receipt split (F5) |
| BLE mesh radar | `react-native-ble-plx` needs a dev build; mesh routing is a research project; impossible to demo reliably in 7 minutes | Offline-first cache (F10) covers "works without signal" for reading the plan; regroup pins (F13) cover "where is everyone" |
| Inbound share-target (TikTok/Instagram → app) | Needs `expo-share-intent` config plugin + dev build; brittle across OEMs; "two platforms incorporated" is already met | Paste-link intake + clipboard detection (F8) |
| Continuous / background location | Unreliable in Expo Go, battery and privacy liability, weakens the data-handling story | Manual check-in pins during regroup windows (F13) |
| Server-side aggregation (Cloud Functions) | Requires the Blaze billing plan | Client-side min-transaction for the comfort zone (§4.2); UI-level aggregate-only views |

## 4. Key algorithms (pure TS, unit-testable)

### 4.1 Consensus — `src/logic/consensus.ts`
**Inputs:** `cards: SwipeCard[]`, `swipes: Swipe[]`, `vetoes: Veto[]`, `memberUids: string[]`, `decision?: Decision` (for the
denominator). **Output:** `ConsensusResult[]` sorted by score, plus `equity: Record<uid, number>` and `agreementByCategory`.

```
for each card:
  yes, must, no   = counts of swipes by decision
  denominator     = decision locked/autoOptOut ? respondents.length : memberUids.length
  needed          = floor(denominator / 2) + 1                      // strict majority of the denominator
  score           = 2*must + yes - no                               // must-do weighting
  status =
    'vetoed'    if any veto references card                         // max 2 per uid, enforced by doc id `${uid}_${slot}`
    'rejected'  else if (denominator - no) < needed                 // can no longer reach majority
    'mustDo'    else if must >= 1 and no == 0 and yes+must >= needed
    'matched'   else if yes+must >= needed
    'contested' else if yes+must >= 1 and no >= 1
    'pending'   otherwise
  nearMiss = status in {contested, rejected} and needed - (yes+must) == 1   // Ripple Effect candidates
ties: higher score, then earlier createdAt
equity[uid]              = confirmedMustDos(uid) / max(1, mustDos(uid))          // Preference Equity Meter
agreementByCategory[c]   = matched(c) / cardsEveryoneSwiped(c)                   // Compatibility Map
compromise suggestion    = for any uid with equity == 0, their highest-score nearMiss card
```
Matched and must-do cards are copied into the itinerary as `status: 'proposed'` items when the deck closes; the organizer schedules them.

### 4.2 Quiet Budget comfort zone — `src/logic/comfortZone.ts`
**Approach chosen: each device filters locally and publishes only a tier into a single shared min-aggregate document.**

```
tiers (daily cap, per person):  T1 "$" <= 5 000¢   T2 "$$" <= 10 000¢   T3 "$$$" <= 20 000¢   T4 "$$$$" > 20 000¢
local  : BudgetCap { tripId, dailyCapCents }  → expo-secure-store key `cap:<tripId>`; never serialized into any Firestore write
publish: tier = bucket(dailyCapCents); runTransaction(trips/{id}/meta/comfort):
           if epoch > cap.publishedEpoch: minTier = min(minTier, tier); publishedCount += 1; cap.publishedEpoch = epoch
read   : zone = { minTier, publishedCount, memberCount } → "$$ · up to $100/day · 3 of 5 travelers set a budget"
flag   : item stretches the zone if perHead(day total incl. item) > upperBound(minTier)
         item is over YOUR cap if perHead(day total incl. item) > dailyCapCents   (computed locally, badge only you can see)
alternatives: nearMiss cards in the same category whose cost keeps the day inside the zone
refresh: organizer sets { minTier: 4, epoch: epoch+1, publishedCount: 0 }; each device republishes on next launch
```
**Privacy property:** Firestore only ever holds `{minTier, epoch, publishedCount}` — no uid, no amount, no per-user tier. Security rules
restrict the document to exactly those keys and only allow `minTier` to decrease (or the epoch to increase). The residual leak is
inherent to any minimum: in a 2-person trip the zone equals the lower traveler's tier; the UI states this. Exact caps are held in the
Android Keystore-backed SecureStore and purged by Trip Burn.

### 4.3 Expense splitting and Settle Up — `src/logic/splitter.ts`, `src/logic/settleUp.ts`
```
equal   : base = floor(amount/k); first (amount - base*k) uids in sorted order get +1 cent          // Σ == amount always
percent : largest-remainder method on floor(amount * pct_i / 100)                                  // Σ pct must be 100
itemized: each line to its uids (equal rule); tax/tip distributed proportionally, largest remainder
settleUp(expenses): net[uid] = Σ paid - Σ owed (Σ net == 0 by construction)
  creditors desc, debtors asc; repeat: t = min(credit, -debt); emit debtor→creditor t; drop zeros
  → at most N-1 transfers, deterministic (ties by uid). UI copy: "settle in 3 payments" — never "fewest",
    because the true minimum is NP-hard (subset-sum) and judges may ask.
```

### 4.4 Ghost Prevention state machine — `src/logic/ghostPrevention.ts`
```mermaid
stateDiagram-v2
    [*] --> open
    open --> warning: warningMs before deadlineAt
    warning --> locked: deadline passes, everyone responded
    warning --> autoOptOut: deadline passes, someone silent
    autoOptOut --> locked: organizer confirms, or 24 h grace ends
    autoOptOut --> open: organizer reopens with a new deadline
    locked --> open: organizer reopens with a new deadline
```
`deriveDecisionState(decision, nowMs, memberUids)` is pure; whichever client observes a transition writes the derived fields
(idempotent merge). On `autoOptOut`: `optedOutUids = members − respondedUids`; `participantUids = members − optedOutUids`; shared-cost
items recompute `perHeadCents = ceil(estCostCents / participantUids.length)`; the consensus denominator becomes `respondedUids.length`.
Rules only accept `optedOutUids` writes when `request.time >= deadlineAt`.

### 4.5 Semantic validators — `src/services/validator.ts` (extends the Phase-1 object)
| Rule | Inputs | Message (screen-reader friendly) |
|---|---|---|
| `itemWithinTrip` | item.day, trip.start/end | "Pick a day between Apr 20 and Apr 25." |
| `noOverlap` | items of the day (startTime + durationMin) | "Overlaps Vatican Museums (09:00-11:30)." |
| `travelFeasible` | prev.location, next.location, gap, travelMode | "Need ~35 min to get there, only 10 min free." Haversine distance; walk 4.5 km/h, transit 25 km/h, +10 min buffer; skipped when a location has no coordinates |
| `lodgingRange` | checkIn/checkOut days | "Check-out must be after check-in and inside the trip." |
| `splitSums` | splitCents, amountCents | "Shares add up to $98.00, bill is $100.00." |
| `percentSums` | percentages | "Percentages add up to 90%, need 100%." |
| `splitMembersAreTripMembers` | uids, trip.memberUids | "Jordan is no longer on this trip." |
| `deadlineBeforeStart` | decision.deadlineAt, item start | "Deadline must be before the activity starts." |
| `deadlineInFuture`, `warningFitsWindow` | deadlineAt, warningMs, now | "Warning time is longer than the whole window." |
| `vetoLimit` | uid's vetoes | "You have used both vetoes. Remove one first." |
| `budgetCap` | dailyCapCents | "Daily budget must be $0 or more." (0 = "I'm a guest"), max $5,000 |
| `inviteCode` | string | 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` |
| `socialUrl` | pasted URL | host ∈ tiktok.com, vm.tiktok.com, instagram.com; https only |
| `checkInWithinWindow` | checkIn.at, window | "This regroup window closed at 18:00." |
| `storyItemDate` | takenAt vs trip dates ±1 day | warning, not error |
| `thumbSize` | base64 length ≤ 100 KB | prevents oversized Firestore docs |

Syntactic rules (required, length, email, money regex, sanitize) stay as they are. Every semantic rule is exercised in the demo by one
deliberate mistake.

## 5. Data model deltas (`src/models/index.ts`)

Conventions kept: cents, ISO dates, epoch ms, flattened arrays for `array-contains` queries, doc ids that encode ownership.

```ts
// Sketch, not compilable: `+` marks added fields, `→` marks a replaced field.
export type TripStage = 'dream' | 'plan' | 'go' | 'remember';           // derived, never stored
export type Category = 'food' | 'sight' | 'activity' | 'nightlife' | 'nature' | 'shopping' | 'other';
export type ComfortTier = 1 | 2 | 3 | 4;

interface Trip        { +destination: string; +coverKey: string; +currency: 'USD'; +stageOverride?: 'plan' | 'remember';
                        +deckClosedAt?: number; +burn: TripBurnPolicy }
interface Member      { +avatarColor: string; +status: 'active' | 'left'; +lastSeenAt?: number }
interface ItineraryItem { confirmed → status: 'proposed' | 'confirmed' | 'cancelled';
                        +kind: 'activity' | 'food' | 'lodging' | 'transport' | 'free'; +durationMin: number; +endDay?: string;
                        +location?: Place; +estCostCents?: number; +costModel?: 'perPerson' | 'shared'; +travelMode?: 'walk' | 'transit';
                        +participantUids: string[]; +cardId?: string; +decisionId?: string;
                        +details?: { confirmationCode?: string; address?: string; checkInTime?: string; checkOutTime?: string } }
interface Expense     { +day?: string; +category?: Category; +splitMode: 'equal' | 'percent' | 'itemized';
                        +lines?: { label: string; cents: number; uids: string[] }[]; +open: boolean; +joinKey?: string; +itemId?: string }
interface Vote        — removed (superseded by Swipe); ItineraryItem.votes kept for quick ad-hoc proposals

export interface Place        { name: string; lat?: number; lng?: number }
export interface SwipeCard    { id; tripId; title; category: Category; description?; imageKey?: string; estCostCents: number;
                                costModel: 'perPerson' | 'shared'; durationMin: number; location?: Place; tags: string[];
                                source: { kind: 'catalog' | 'member' | 'link'; url?: string; platform?: 'tiktok' | 'instagram'; addedBy: string };
                                createdAt: number }
export interface Swipe        { tripId; cardId; uid; decision: 'yes' | 'no' | 'must'; at: number }      // doc id `${uid}_${cardId}`
export interface Veto         { tripId; uid; slot: 1 | 2; cardId; reason?: string; at: number }           // doc id `${uid}_${slot}`
export interface BudgetCap    { tripId; dailyCapCents: number; publishedEpoch: number; updatedAt: number } // LOCAL ONLY (SecureStore)
export interface ComfortZone  { minTier: ComfortTier; epoch: number; publishedCount: number; updatedAt: number } // trips/{id}/meta/comfort
export interface Decision     { id; tripId; subject: { type: 'deck' | 'item' | 'expense'; refId: string }; deadlineAt: number;
                                warningMs: number; respondedUids: string[]; optedOutUids: string[]; lockedAt?: number; reopenCount: number }
export interface StoryItem    { id; tripId; authorUid; kind: 'photo' | 'checkin' | 'note'; takenAt: number; day: string; caption?;
                                placeName?; location?: Place; thumbBase64?: string; itemId?; expireAt?: Timestamp; createdAt: number }
                                // full-resolution photo stays on the author's device (localUri in SQLite only)
                                // expireAt is a Firestore Timestamp, the one exception to epoch-ms: TTL policies only fire on Timestamp fields
export interface Needs        { mobility: 'none' | 'limited' | 'wheelchair'; dietary: string[]; pace: 'relaxed' | 'moderate' | 'packed';
                                earlyRiser: boolean; kidsInParty: boolean; notes?: string }
export interface TravelerProfile { uid; homeCity?; needs: Needs; shareNeedsWithGroup: boolean; multiGenMode: boolean;
                                categoryPrefs: Partial<Record<Category, -1 | 0 | 1>> }                  // users/{uid}/private/profile
export interface RegroupWindow { id; tripId; title; day; startTime; endTime; anchor: Place; createdBy: string }
export interface CheckIn      { uid; windowId; at: number; state: 'here' | 'late' | 'skipping'; location?: Place; note?; expireAt: Timestamp }
export interface TripBurnPolicy { locationAfterDays: number; personalAfterDays: number; keepStoryBoard: boolean }   // defaults 7 / 30 / true
export interface SyncOp       { id; path: string; op: 'set' | 'update' | 'delete'; payload?: unknown; createdAt: number; attempts: number } // SQLite outbox
```

Firestore layout (security-rule principles in brackets):
```
users/{uid}                                   public: displayName, photoUrl, avatarColor        [read: signed in; write: owner]
users/{uid}/private/profile                   TravelerProfile                                   [owner only]
trips/{tripId}                                Trip                                              [read: member; create: organizerUid == uid;
                                                                                                 update: member, limited keys; delete: organizer]
trips/{tripId}/members/{uid}                  Member                                            [read: member; write: self-join via code or organizer]
trips/{tripId}/cards/{cardId}                 SwipeCard                                         [member]
trips/{tripId}/swipes/{uid}_{cardId}          Swipe      — doc id must start with request.auth.uid  [write: owner; read: member, UI shows aggregates only]
trips/{tripId}/vetoes/{uid}_{1|2}             Veto       — doc id encodes the 2-veto limit         [write: owner]
trips/{tripId}/items/{itemId}                 ItineraryItem                                     [member; cancel/delete: proposer or organizer]
trips/{tripId}/decisions/{decisionId}         Decision   — optedOutUids writable only when request.time >= deadlineAt
trips/{tripId}/expenses/{expenseId}           Expense    — amountCents is int > 0; edit: payer or organizer
trips/{tripId}/messages/{msgId}               Message    — pinned only by organizer
trips/{tripId}/checklist/{itemId}             ChecklistItem
trips/{tripId}/posts/{postId}                 StoryItem  — delete: author or organizer; TTL on expireAt
trips/{tripId}/regroups/{windowId}/checkins/{uid}  CheckIn — write: owner; TTL on expireAt
trips/{tripId}/meta/comfort                   ComfortZone — keys hasOnly([minTier, epoch, publishedCount, updatedAt]);
                                                            minTier may only decrease unless epoch increases; never contains a uid
(no path exists for BudgetCap — there is no rule because there is no document)
```
Composite index: `trips` on `memberUids array-contains` + `startDate asc`. Rules live in `firestore.rules` at the repo root with
`firebase.json`; the Firestore TTL policy is configured on collection groups `posts` and `checkins`, field `expireAt`.

## 6. Design system (as built, November 2026) — "Editorial Sand"

Chosen by the team from four rendered style studies (`style-previews/`, outside the repo). Warm paper canvas (#F4F1EC), white
cards, sand chips (#EAE4DA), **espresso** (#2E2A25) for every call to action and selected state, and a brown italic accent
(#7A5A38) for one word in a title ("Where to *next, Sam?*"). Titles use **Instrument Serif** (one weight, plus its italic); all
reading text stays **Plus Jakarta Sans**.

- **Photo cards:** trip cards and stay cards are the photo itself, with the stage / kind chips on top and the serif name, dates and
  price on a dark fade at the bottom (deep enough for white text over bright photos). They grow with the text size.
- **Tab bar:** a small floating white pill with icons only; Profile is the traveler's own avatar; the current tab is an espresso
  circle that glides between tabs. Names are always spoken to screen readers and appear under the icons in Easy mode.
- **Booking section:** the same icon-only bar; List / Map switch is an espresso pill with a white segment for the current view.

### 6.1 Tokens (`src/theme/colors.ts`) — ratios computed with the WCAG 2.x formula
`__tests__/contrast.test.ts` re-checks every text colour against every background in light, dark and Stronger contrast.

| Token | Light (default) | Dark | Use / contrast |
|---|---|---|---|
| `bg` | `#F4F1EC` paper | `#0F1012` charcoal | canvas |
| `surface` | `#FFFFFF` | `#18191D` | cards, inputs — separated from the canvas by a hairline and a soft shadow |
| `tile` / `surfaceRaised` | `#FFFFFF` / `#EAE4DA` sand | `#222429` | journey cards / chips, segmented tracks, date pills |
| `text` | `#26221E` | `#F3F4F6` | 14.0:1 on paper · 17.3:1 on charcoal |
| `subtle` | `#62594F` | `#A5A9B3` | 6.1:1 on paper, 5.1:1 on the darkest sand · 8.1:1 on charcoal |
| `outline` | `#8A8073` | `#6E737E` | outlined pills, Stronger-contrast borders (non-text ≥ 3:1) |
| `primary` / `onPrimary` | espresso `#2E2A25` / paper | `#F3F4F6` / ink | buttons, selected chips and tabs — 12.7:1 |
| `accentText` | brown `#7A5A38` | `#F3F4F6` | italic accent words, links — 5.6:1 on paper |
| `dock` | white | `#1E1F24` | the floating icon-only tab bar |
| Graphite gradient | `#3A3C42 → #1C1D21 → #0B0B0C` | same | Atlas AI badge and orb; white text ≥ 10:1 |
| Sunrise gradient | `#FF6B6B → #F59E0B` | same | **only** celebrations, 100 % matches, sharing the recap; dark text ≥ 6.8:1 |
| `success` | `#2F6A3B` | `#10B981` | inside the comfort zone · ≥ 4.7:1 on every light background |
| `warning` / `danger` | `#93470F` / `#A3361F` | `#F59E0B` / `#F87171` | deadline warnings, errors · ≥ 4.9:1 on every light background |
| `silent` | `#64748B` | same | opted-out / inactive |
| `photoGlass` | `rgba(17,18,20,0.44)` + blur | `rgba(12,13,16,0.52)` + blur | frosted cards over photos; white text sits on a ≥ 70 % scrim |

### 6.2 Type, space, depth, motion
**Type** (`src/theme/typography.ts`) pairs two SIL OFL families. **Instrument Serif** (regular + italic) is the display face for the
big moments: hero 46/50, display 40/44, h1 31/36, h2 25/30 — a step larger than a sans would be, because the serif runs small. **Plus Jakarta Sans** is the text face for
everything read or tapped: h3 17/22, body **16/24**, bodySm 15/22, label 15/20, caption 13/18, micro 12/16, button 17/22. Nothing is
smaller than 12 pt. Screens pick a role from this scale; none sets a raw font size for words. All of it scales with the phone's text
size and the app's Text size setting.

**Space** (`src/theme/spacing.ts`) is an 8 pt grid: screen gutter 24, card padding 16, sections 32 apart. The 4 pt half-step (4,
12, 20) is only for small gaps inside a component. Every control is at least 44 pt tall with a 48 pt touch target (56 pt with
Bigger buttons). Containers that hold text use `minHeight`, never a fixed height, so larger text wraps instead of clipping.

**Depth** (`shadows` in `src/theme/theme.ts`) comes from layered shadows: `soft` for resting cards, `card` for photo cards and
sheets, `float` for the dock, `glow` under the ink call to action. Radii: cards 28, journey cards 24, sheets 32, chips / buttons /
icon buttons 999.

**Motion** (`src/theme/motion.ts`) is eased and never springy: presses dip slightly and glide back, chips cross-fade, the dock's
white pill slides to the tab you pick, sheets rise on the iOS sheet curve. With Reduce motion (the phone's, the app's, or Easy
mode) slides, rises and zooms become plain fades, screens fade instead of sliding and presses don't dip.

### 6.3 Component patterns (`src/components/`)
`PrimaryButton` (ink pill; `trailingIcon` draws a round white arrow chip) · `Chip` (selected = ink, otherwise grey; role `button`,
`tab` or `radio`) · `IconButton` (round; size follows the touch setting) · `Card` · `HomeHeader` + `StoryRow` + `StoryViewer` + `AskBar` + `TripPost` + `ActivitySheet` (Home) ·
`TripBand` (Plan header) · `CardDeck` + `MetalCard` + `SpentPanel` (Budget’s trip cards) · `Slider` · `DayStrip` (date pills) · `Dashes` (dotted routes and tear lines) · `SettingSwitch` (a whole-row
switch with a check mark, not colour alone) · `Stepper` · `Segmented` · `Sheet` (named dialog) · `StatusPill` · `CountdownPill` ·
`SwipeDeck` · `ConsensusBar` · `OfflineBanner` · `FloatingTabBar` · booking: `StayMap` (+ `StayMap.web`), `StayPin`, `StayCard`,
`FlightCard`, `FlightDetailsSheet`, `PlacePickerSheet`.

### 6.4 Accessibility settings (Profile → Display & accessibility, F9)
Each setting can be turned on alone; **Easy mode** (the multi-generational mode) turns on the first four together and
switching it off restores the individual choices.
- **Text size:** Standard / Large (×1.15) / Larger (×1.3); Easy mode uses at least ×1.25. Stacks with the phone's own text size.
  Text containers use `minHeight`, so larger text wraps instead of being cut off.
- **Bigger buttons:** every control at least **56 pt** (48 pt otherwise); small controls reach it with hit slop.
- **Stronger contrast:** `subtle` → `#3D414A` light (10.2:1) / `#C9CCD3` dark (11.8:1); every card and control gains the 3:1 `outline`.
- **Reduce motion:** slides, rises and zooms become plain fades, screens fade instead of sliding, presses don't dip, pulsing
  stops. The phone's Reduce Motion is honoured as well.
- **Haptic feedback:** on by default, can be switched off.

Always on, whatever the settings: body text 16 pt with 1.5× line spacing and nothing under 12 pt; every text colour at least
4.5:1 on every background it can sit on (light status colours darkened to success `#036C4E`, warning `#9A4508`, danger
`#B91C1C` for this); tab bar shows names as well as icons; filter chips show their names; selected things say so to screen
readers (`checked` / `selected`); sheets are named dialogs; toasts stay 4.5 s (10 s with Undo), twice as long with a screen
reader on. `__tests__/contrast.test.ts` checks the colour, size and touch-target rules, and an axe-core audit of 23 web screens
reports no undersized text or touch targets.

## 7. Accessibility & UX rationale (quotable)

- Every icon-only control has an `accessibilityLabel`; decorative icons are hidden with `accessibilityElementsHidden` (already the
  Phase-1 convention in `ValidatedInput`, `EmptyState`).
- Status is never color-only: `StatusPill` pairs icon + text; Consensus bars print numbers; the offline banner says "Offline — 2 changes
  waiting", not just a grey dot.
- Dynamic type: all sizes come from `type.scale()`, so Android font-size settings and multi-gen mode both scale cleanly; layouts use
  `minHeight`, never fixed heights for text containers.
- Hit targets ≥ 48 dp everywhere (`spacing.touchTarget`), 56 dp in multi-gen mode; outlined icon buttons carry extra hit slop.
- Contrast: every text pairing in §6 is ≥ 4.5:1 (most ≥ 7:1); non-text outlines ≥ 3:1.
- Swipes are reversible and redundant: haptic tick on yes/no/must, an *Undo last swipe* button, and visible buttons for users who
  cannot or prefer not to swipe.
- Destructive actions (delete trip, remove member, cancel item, burn now) use a confirm sheet plus a 5-second undo snackbar.
- Validation errors are inline, specific, announced through `accessibilityLiveRegion="polite"`, and never block typing.
- Clear instructions: 4-slide onboarding, the permanent Help screen (prompt-correlation map), a "?" `IconButton` on complex screens
  (Deck, Consensus, Quiet Budget) opening a 3-line explainer, and empty states that say what to do next.
- Privacy as UX: the budget slider says "Only you can see this number"; the Consensus Map says "Votes are shown as totals only";
  Trip Burn shows a countdown instead of silently deleting.
- Offline as UX: every write is optimistic; the banner shows queue depth; nothing ever shows a spinner waiting on the network.

## 8. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| No electricity at the venue | Dead phone mid-demo | Both phones charged to 100 % + one power bank per phone (power banks are not "devices"); laptop on battery with brightness capped |
| Venue Wi-Fi fails | Live sync between the two phones breaks | Primary: Phone A's hotspot (an app and a hotspot run concurrently). Fallback: both phones in demo mode with identical seeds; narrate the sync; 20-s pre-recorded screen capture of live sync on the laptop with device audio |
| Judges may not scan QR codes or click links | QR split cannot involve judges | Phone A displays the receipt QR, Phone B (ours) scans it; judges watch both screens. Links on slides are displayed, never clicked |
| Three-device cap | Can't show organizer + traveler + docs separately | Phone A (organizer), Phone B (traveler), laptop (README, source, licenses, planning docs, Jest run) — exactly three |
| Expo Go limits (no NFC/BLE/share-intent/background location) | Features that silently fail on stage | All cut (§3); nothing in the demo path needs a dev build. Phase 9 EAS APK is a bonus, not a dependency |
| Instagram Stories intent changes or Instagram not installed | Social-media Exceeds moment fails | Spike the intent on the demo phones in Phase 3; keep Instagram installed and logged in; automatic fallback to the share sheet (TikTok and Instagram both appear as targets), so "two platforms incorporated" still holds |
| Firestore free-tier quotas during development | Writes rejected | Demo mode is SQLite-only; seed data never touches Firestore |
| Scope creep from the brainstorm | Nothing is polished | Tier gates: no COULD work until every MUST/SHOULD passes the demo checklist in `roadmap.md`; features that need a server (Cloud Functions, Storage on Blaze) are out |
| Location privacy backlash in Q&A | Lost data-handling points | No continuous tracking; one-shot foreground fixes only inside regroup windows; TTL deletion; "where is my data" slide |
| Photo copyright | Lost documentation points | Own photos or Unsplash/Pexels with per-image credits; brand glyphs from Ionicons (`logo-instagram`, `logo-tiktok`) with a trademark notice; no screenshots of other apps |
| Clock skew between devices breaks Ghost Prevention | Decision flips at different times | Deadlines compared with server-adjusted time (`serverTimestamp` offset sampled on sync); 60-s grace in the UI |
