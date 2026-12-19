# Architecture

Together We Go is an **offline-first** Expo / React Native app. Every screen reads from a database on
the phone, so nothing ever waits on the network; online, a sync layer reconciles that database
with Supabase (Postgres) in the background.

## Layers

```mermaid
flowchart TB
    subgraph UI["View — src/screens, src/components (React Native)"]
        S["Screens<br/>Trips · Plan · Budget · Feed · Profile"]
        C["Component library<br/>SwipeDeck, TripCard, Sheet, CountdownPill…"]
    end
    subgraph VM["ViewModel — src/viewmodels, src/stores (React hooks + Zustand)"]
        VMH["useTripData · useMyTrips · useConsensus · useDecisions"]
        ZS["Zustand stores<br/>auth · profile · settings · toast · flightDraft"]
    end
    subgraph D["Domain — src/logic, src/models, validator (pure TypeScript, unit-tested)"]
        L["consensus · ghostPrevention · schedule · geo · splitter · settleUp<br/>comfortZone · needs · storyBoard · tripBurn · ripple · outbox · lifecycle<br/>flightSearch · flightBooking · staySearch"]
    end
    subgraph SV["Services — src/services (write operations, validation at the boundary)"]
        SVS["tripService · deckService · itineraryService · moneyService<br/>feedService · needsService · storyService · socialShareService · burnService<br/>booking (BookingProvider → sample flights + stays)"]
    end
    subgraph DATA["Data — src/data"]
        DS["DocStore<br/>(in-memory, synchronous, subscribable)"]
        SQ["SQLite persistence<br/>(docs + outbox)"]
        FS["SupabaseSync<br/>(live updates + outbox drain)"]
        KS["OS keystore<br/>(budget caps, needs — never synced)"]
    end
    S --> VMH --> DS
    S --> SVS --> DS
    VMH --> L
    SVS --> L
    DS --> SQ
    DS <--> FS
    SVS --> KS
    FS <--> CLOUD[("Supabase Postgres<br/>+ row level security + join_trip + Trip Burn job")]
```

**Rule of the codebase:** only `src/screens` and `src/components` import React Native UI. `src/logic`,
`src/models` and `src/services/validator.ts` are pure TypeScript, which is why the algorithms can be
unit-tested without a phone or emulator.

## Trip Copilot (on-device AI planner)

`src/logic/copilot.ts` is pure TypeScript, so it is unit-tested and runs offline:

1. **Understand** — `parsePrompt` turns a typed or dictated description into signals (interests with
   negation handling, pace, budget tier, early/late energy, who's coming, things to avoid, keywords).
2. **Profile** — `buildProfile` merges the prompt or quiz answers with the traveler's vibes, private
   needs and the group's comfort zone (which caps the budget).
3. **Rank** — `rankSuggestions` scores every candidate (deck cards + real nearby places + local ideas)
   and records human-readable reasons; group swipes count (must-dos up, vetoed/rejected out).
4. **Plan** — `buildPlan` fills pace- and energy-shaped slots per day, keeps each day inside the budget,
   and only accepts stops that pass `checkPlacement` (no overlaps, enough travel time).

Answers and plans are stored under `local/copilot/…` — device-only, never synced.

## Travel booking (flights + stays)

- **Strategy:** screens depend only on `BookingProvider` (`src/services/booking/provider.ts`). Today it is a deterministic
  sample provider generated on the phone, so the feature works offline; a real provider would call our own server (partner API
  keys never ship inside an app, and prices must be re-checked server-side).
- **Reducer / state machine:** the flight flow (search → outbound → return → review) is `draftReducer` in
  `src/logic/flightBooking.ts`, a pure function held in a Zustand store. It owns every rule about what a change invalidates
  (a new date clears both legs; a new outbound drops a return that would leave before it lands) and is unit-tested.
- **Time zones:** flight times are stored as local day + time per airport and compared in UTC minutes
  (`toUtcMin` / `fromUtcMin` in `src/logic/flightSearch.ts`), so "lands 7:25 AM +1" is exact.
- **Nested navigation:** `Book` is a root-stack screen holding its own bottom-tab navigator (`BookingNavigator.tsx`); the trip id
  reaches the four tabs through a React context, and flight results / review stay root screens pushed on top.
- **Shared selection:** in the stays tab the list, the map and the preview card all read one `selected` value from
  `useStaySearch`, so they can never disagree. `StayMap.tsx` / `StayMap.web.tsx` is a platform split behind one props type.
- **Saved shortlist:** pure rules in `logic/saved.ts` (toggle, per-trip cap, safe parsing), persisted by `savedStore` on the device.
- **Onto the plan:** flights are `transport` items tagged `flight` with `details.flight`; `isSequenced` excludes them from
  overlap and walking checks, and `flightClashes` warns about plans before landing or after the flight home leaves.

## Accessibility settings

`settingsStore` holds text size, bigger buttons, stronger contrast, reduce motion, haptics and Easy mode (the preset that turns
on the first four). `useTheme()` folds them into one cached theme object (`type` scaled, `touch` 48/56, boosted colours), so
every component adapts without its own logic. Motion presets read a module flag set from the settings, and `useCalmMotion()`
combines it with the phone's Reduce Motion.

## Receipt scanning

`services/receiptScanner.ts` takes or picks a photo (expo-image-picker), shrinks it to 1600 px wide, and runs Google ML Kit text
recognition on the phone (`@infinitered/react-native-mlkit-text-recognition`). The native module is loaded only when the build
includes it, so Expo Go and the web explain instead of crashing. The pure `logic/receipt.ts` puts recognized text back into rows by
its position, reads prices (dot or comma decimals, thousands separators, minus signs), sorts rows into items, subtotal, tax, tip,
total, payments and discounts, and marks the total *checked* when the parts add up exactly. `ReceiptScanSheet` shows the photo
beside what was read; nothing reaches the expense until the person taps **Use**.

## Guided tour and first-visit tips

- **Content:** `src/logic/tourContent.ts` is one registry of every tip set (the intro plus one set per feature screen): each step names a
  target id, a title, a body and a mini-demo. A content test checks copy length, that every demo exists, that every target id is
  wrapped in the source, and that Help & features mentions the tour.
- **State:** `tourStore` (Zustand) keeps `{ introDone, off, seen[] }` per account under `tour_v1:<uid>`. The intro is queued only by a
  sign-up. A set starts only when no other set is running and no sheet or keyboard is up. Leaving a screen mid-way stops its set
  without marking it seen.
- **UI:** `<TourTarget id>` registers a real element so it can be measured, and scrolled into view through the nearest
  `TourScrollView`/`Screen`. `useScreenTips(setId)` starts a screen's set on its first visit. `<TourOverlay/>`, mounted once in
  `App.tsx`, draws the SVG dim with an animated cut-out and the tip card, which hosts a looping demo from `components/tour/demos/`.
  Pure geometry (cut-out, card placement, visibility, scroll offsets) lives in `src/logic/tour.ts` and is unit-tested.

## External services

`src/services/placeService.ts` (destination search + nearby sights) is the only code that talks to
third parties: Photon (OpenStreetMap) and Wikipedia, both keyless. Every call has a timeout, results are
cached, and everything falls back to bundled data offline. Parsing and classification live in the pure
`src/logic/places.ts` and are unit-tested with fixtures.

## Design patterns (and where to find them)

| Pattern | Where | Why |
|---|---|---|
| **MVVM** | Screens (View) → hooks in `src/viewmodels` + Zustand stores (ViewModel) → `src/logic` + `src/models` (Model) | Screens stay dumb; logic is testable |
| **Repository** | `DocStore` + `paths.ts`; services read and write documents by path, never the database directly | One storage interface, swappable backends |
| **Strategy** | `AuthBackend` with `SupabaseAuthService` / `LocalAuthService`; `SyncBackend` with Supabase / in-memory (tests); `Persistence` with SQLite / web implementations; `BookingProvider` with the sample provider | Demo mode and cloud mode share every screen; a real travel API can replace sample data without touching the UI |
| **Reducer (state machine)** | `draftReducer` in `src/logic/flightBooking.ts` | Every step of the flight-booking flow is a pure, tested transition |
| **Write-ahead outbox** | `src/logic/outbox.ts` + `supabaseSync.ts` | Writes survive airplane mode and app restarts |
| **Last-write-wins merge** | `shouldApplyRemote` | Deterministic conflict resolution, never overwrites unsent local edits |
| **Observer** | `DocStore.subscribe` + `useSyncExternalStore` | Only the collections a screen uses re-render it |
| **Derived state** | `deriveStage`, `deriveDecisionState`, `computeConsensus` | Lifecycle stage and deadline state are computed from the clock, so two phones can't disagree |
| **Privacy by design** | `budgetCapService` (keystore only; ESLint bans Supabase and sync imports in that file), `comfortZone.publishTier`, anonymous needs tokens | The group sees aggregates, never individuals |

## Data model

Money is integer **cents**; calendar days are ISO `YYYY-MM-DD`; instants are epoch ms. Every synced
document has `id` and `updatedAt`. Full types: `src/models/index.ts`.

```
trips/{tripId}                          Trip (memberUids = the member_uids column that row level security checks)
trips/{tripId}/members/{uid}            Member (name + avatar, role, status)
trips/{tripId}/cards/{cardId}           SwipeCard (catalog, member-added, or TikTok/Instagram link)
trips/{tripId}/swipes/{uid}_{cardId}    Swipe — doc id = owner
trips/{tripId}/vetoes/{uid}_{1|2}       Veto — doc id enforces the 2-veto limit
trips/{tripId}/items/{itemId}           ItineraryItem (+ booking details, RSVPs)
trips/{tripId}/decisions/{id}           Decision (Ghost Prevention deadline)
trips/{tripId}/expenses/{id}            Expense (splitCents always sums to amountCents)
trips/{tripId}/payments/{id}            Payment (Settle Up "mark as paid")
trips/{tripId}/messages/{id}            Message (trip.pinnedMessageId = announcement)
trips/{tripId}/checklist/{id}           ChecklistItem
trips/{tripId}/posts/{id}               StoryItem (≤100 KB thumbnail; deleted on the server after expireAtMs)
trips/{tripId}/needs/{uid | anonToken}  PublishedNeeds (flags only)
trips/{tripId}/meta/comfort             ComfortZone {minTier, epoch, publishedCount} — no uid, no amount
invites/{code}                          { tripId } — the code is the capability
users/{uid}                             public profile (name, avatar, vibes)
local/…                                 device-only (photo originals) — never enters the outbox
(keystore)                              BudgetCap, Needs notes — no synced path exists
```

In Postgres each path is one row (`src/data/supabaseRows.ts`): `trips` (one row per trip),
`trip_docs` (everything under a trip, keyed by trip, collection and id), `invites` and `profiles`.
Tables, row level security, the `join_trip` function and the Trip Burn job:
[`supabase/migrations/`](../supabase/migrations). They are tested on real Postgres in
`__tests__/supabaseRls.test.ts`. Owner setup and what's protected: [`supabase-setup.md`](supabase-setup.md).

## Sync, step by step

```mermaid
sequenceDiagram
    participant UI as Screen
    participant S as Service
    participant D as DocStore
    participant Q as SQLite (docs + outbox)
    participant F as Supabase
    UI->>S: addExpense(draft)
    S->>S: Validator (syntactic + semantic)
    S->>D: set(path, doc)
    D-->>UI: subscribers re-render instantly
    D->>Q: persist doc + enqueue op (coalesced per path)
    Note over Q,F: offline? the op waits, banner shows "1 change waiting"
    Q->>F: upsert row when online (row level security checks it)
    F-->>Q: ack → op removed from outbox (a refused op is dropped, a network error retried)
    F-->>D: live update from other phones → applyRemote (last-write-wins)
    Note over F,D: full catch-up on start, on reconnect and every 2 minutes
```

## Modes

| | Demo mode (`EXPO_PUBLIC_FORCE_DEMO=1`, or no project settings) | Online mode (Supabase settings in `app.json`) |
|---|---|---|
| Accounts | On-device, salted SHA-256 passwords | Supabase Auth (email + password, hashed on the server); session in Keychain / Keystore |
| Data | One shared SQLite DB — several demo travelers on one phone can create and join each other's trips | Per-account SQLite cache + outbox, synced with Supabase |
| Network | Never needed (the venue backup plan) | Optional; everything works offline and syncs later |

## Quality gates

`npm test` (Jest, pure logic + seed + licenses) · `npm run typecheck` (strict TS, tests included) ·
`npm run lint` (ESLint 9 + Expo config + React Compiler rules) · `npx expo export --platform android`
(full Metro/Hermes bundle).
