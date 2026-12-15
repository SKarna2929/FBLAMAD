# Guided Tour and First-Visit Tips Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a first sign-up, run a 6-stop spotlight tour. After that, run 2–4 spotlight tips the first time each feature screen opens. Each tip dims the screen around the real element and plays a looping animated mini-demo, and every tip can be skipped.

**Architecture:**
- **Pure logic** (`src/logic/tour.ts`): tip types, due/seen rules, card placement and cut-out geometry. It's unit-tested.
- **Content** (`src/logic/tourContent.ts`): one registry of every tip set and its copy. A content test checks it against the source code and against Help & features.
- **State** (`src/stores/tourStore.ts`, Zustand): persists per user id in AsyncStorage through a small service.
- **UI:**
  - `<TourTarget id>` wrappers register and measure real elements.
  - `useScreenTips(screenId)` starts a screen's set.
  - `<TourOverlay/>`, mounted once in `App.tsx`, draws the SVG dim with an animated cut-out and the tip card.
  - The tip card hosts a mini-demo from `src/components/tour/demos/`.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript strict, Reanimated (with `react-native-worklets`), react-native-svg, Zustand, AsyncStorage, Jest (`jest-expo`, `__tests__/**/*.test.ts` only).

**Spec:** `docs/superpowers/specs/2026-12-15-guided-tour-design.md`

## Global Constraints

- **No new dependencies.** Reanimated, react-native-svg, AsyncStorage and Zustand are already installed.
- **Theme tokens only** (`useTheme()`: colors, type, spacing, radii, shadows). No hex or rgba literals outside `src/theme/`.
- **Motion follows `src/theme/motion.ts`:** `SMOOTH` / `GLIDE` timing ("never springy"); under `isCalmMotion()`, fades only and demos hold still on a key frame.
- **UI-thread code calls only worklets** (see THREADING RULE in `motion.ts`). JS callbacks go through `scheduleOnRN` from `react-native-worklets`.
- **Easy mode** (`textScale > 1.1`): the tip card's text is never truncated; the demo shrinks or hides first.
- **Contrast:** text on the tip card is ≥ 4.5:1 in light, dark and both Stronger-contrast themes (`__tests__/contrast.test.ts`).
- **Platforms:** iOS, Android and web.
- **Copy:** short, plain, second person, in the app's voice; ≤ 60 characters for titles and ≤ 160 for bodies.
- **Storage key:** `tour_v1:<uid>` holding JSON `{ introDone: boolean, off: boolean, seen: string[] }`.
- **Timing:** the intro tour runs only after a successful sign-up (`SignupScreen`), never after a login. Screen tips run once per account per device, and never while another set is running.
- **Taps:** the dim layer swallows taps, and Android back means Skip.

## Review Focus

1. **A target scrolled off-screen or inside a FlatList row** should be scrolled into view, or the tip skipped, never pointed at empty space → Task 1 `targetVisible` tests + Task 3 manual check.
2. **A tip set starting while a modal, sheet or keyboard is up, or during a screen transition**, should wait (it must not mis-measure) → Task 2 `canStart` test.
3. **Sign up → sign out → log in as a different existing account** should not show the intro to the second account, and a brand-new account should get it → Task 2 per-uid tests.
4. **Easy mode on a short phone (390×667) with a tall card** should keep the card on screen and the text whole → Task 1 `placeCard` clamping tests.
5. **"Skip all tips" and then "Show all tips again"** should replay the intro on request but not auto-start it → Task 2 tests.

---

### Task 1: Tour logic (pure)

**Files:**
- Create: `src/logic/tour.ts`
- Test: `__tests__/tour.test.ts`

**Interfaces:**
- **Produces:**
  - `type Rect = { x: number; y: number; width: number; height: number }`
  - `type DemoId` — string union, defined in Task 4 and re-exported here as `string` until then; Task 4 narrows it.
  - `interface TipStep { target?: string; title: string; body: string; demo: DemoId }` (no `target` means a centered card with no cut-out)
  - `interface TipSet { id: string; steps: TipStep[]; covers: string[] }` (`covers` holds Help & features keywords)
  - `interface TourState { introDone: boolean; off: boolean; seen: string[] }`
  - `const EMPTY_TOUR: TourState`
  - `isDue(state: TourState, setId: string): boolean` — false if `off` or already seen; the `'intro'` set is due only via the explicit intro flag (see Task 2).
  - `markSeen(state, setId): TourState`
  - `skipAll(state): TourState` → `off: true`
  - `showAllAgain(state): TourState` → `{ introDone: true, off: false, seen: [] }`
  - `parseTourState(raw: string | null): TourState` — tolerant of junk, returning `EMPTY_TOUR`
  - `placeCard(target: Rect | null, screen: { width: number; height: number; top: number; bottom: number }, card: { width: number; height: number }, gap = 12): { x: number; y: number; side: 'above' | 'below' | 'center' }`
  - `cutout(target: Rect, pad = 8): Rect & { r: number }` — the radius is clamped to `min(16, h/2 + pad)`.
  - `targetVisible(target: Rect, screen): boolean` — at least 60% of the area is within the safe screen.

- [ ] **Step 1: Write the failing tests** in `__tests__/tour.test.ts`:
  - `isDue`:
    - true for an unseen set
    - false after `markSeen`
    - false for every set after `skipAll`
    - true again after `showAllAgain`
  - `markSeen`:
    - idempotent (no duplicate ids)
    - doesn't mutate its input
  - `parseTourState`:
    - `null` → `EMPTY_TOUR`
    - `'{bad'` → `EMPTY_TOUR`
    - `'{"seen":"x"}'` → `seen: []`
    - a valid JSON round-trips
  - `placeCard` with screen `{width:390,height:844,top:47,bottom:34}`:
    - target near the top `{x:20,y:100,width:100,height:44}`, card 360×300 → `side:'below'`, `y === 100+44+12`
    - target near the bottom `{y:760,…}` → `side:'above'`, `y === 760-12-300`
    - `null` target → `side:'center'`
    - card 360×520 on a 390×667 screen with a target at `y:300`: `y >= top` and `y + 520 <= 667 - bottom` (clamped)
    - x is centered on the target, clamped to `[16, 390-16-360]`
  - `cutout({x:10,y:10,width:40,height:40}, 8)` → `{x:2,y:2,width:56,height:56,r:16}`
  - `targetVisible`:
    - a rect fully below the screen → false
    - a rect 50% visible → false
    - a rect 70% visible → true
- [ ] **Step 2: Run** `npx jest __tests__/tour.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `src/logic/tour.ts` with the signatures above (pure, no RN imports).
- [ ] **Step 4: Run** `npx jest __tests__/tour.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** "Tour: pure rules for tips, placement and spotlight geometry".

### Task 2: Tour state store and persistence

**Files:**
- Create:
  - `src/services/tourPrefs.ts`
  - `src/stores/tourStore.ts`
- Modify:
  - `src/screens/auth/SignupScreen.tsx` (after a successful `signUp`)
- Test: `__tests__/tourStore.test.ts`

**Interfaces:**
- **Consumes:** Task 1.
- **Produces:**
  - `tourPrefs`:
    - `load(uid): Promise<TourState>`
    - `save(uid, s: TourState): Promise<void>` — AsyncStorage key `tour_v1:<uid>`
    - `setStorage(adapter: { getItem(k): Promise<string|null>; setItem(k,v): Promise<void> })` — for tests
  - `useTourStore` (Zustand) state:
    - `uid: string | null`
    - `state: TourState`
    - `introPending: boolean`
    - `active: { setId: string; index: number } | null`
    - `blockers: number`
  - `useTourStore` actions:
    - `hydrate(uid: string | null): Promise<void>` — loads the user's state; resets everything when the uid changes
    - `queueIntro(): void` — sets `introPending = true`; called by `SignupScreen` right after `signUp` resolves to a user
    - `start(setId: string): boolean` — returns false if `active`, `blockers > 0`, or not due; `'intro'` is due only when `introPending`
    - `next()`, `back()`
    - `finish()` — marks the set seen, saves, clears `active`; for `'intro'` it also sets `introDone` and clears `introPending`
    - `skip()` — same as `finish()`
    - `skipAll()` — off, saves, clears `active`
    - `showAllAgain()`
    - `replayIntro()` — `introPending = true`, clears `'intro'` from seen
    - `block(): () => void` — increments `blockers` and returns an unblock function; used by sheets/modals
  - `canStart(s): boolean` — exported pure selector
- Hydration: `App.tsx` calls `useTourStore.getState().hydrate(user?.uid ?? null)` whenever the auth user changes.

- [ ] **Step 1: Write the failing tests** with an in-memory storage adapter:
  - **Intro:**
    - after `hydrate('u1')` + `queueIntro()`, `start('intro')` is true
    - after `finish()`, the stored JSON for `tour_v1:u1` has `introDone:true` and `seen` includes `'intro'`
  - **Accounts:**
    - `hydrate('u2')` with no `queueIntro` → `start('intro')` is false (a login never shows the intro)
    - switching to `hydrate('u2')` clears `active` and `introPending`
  - **Running and blocking:**
    - `start('trips')` while `active` → false
    - `start` while `block()` is held → false; after unblock → true
  - **Seen:** `start('trips')` → `finish()` → `start('trips')` is false
  - **Skip all / show all:**
    - after `skipAll()`, `start` of any set is false and `active` is null
    - `showAllAgain()` makes screen sets due again, but `start('intro')` stays false until `replayIntro()`
  - **Steps:** `next()` past the last step behaves like `finish()`, and `back()` at 0 stays at 0
- [ ] **Step 2: Run** `npx jest __tests__/tourStore.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the service and the store, wire `queueIntro()` in `SignupScreen` after a non-null user, and add hydration in `App.tsx`.
- [ ] **Step 4: Run** `npx jest __tests__/tourStore.test.ts && npm run -s typecheck`. Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** "Tour: per-account tip state, intro only after sign-up".

### Task 3: Spotlight overlay, targets and the tip card

**Files:**
- Create:
  - `src/components/tour/TourTarget.tsx`
  - `src/components/tour/targets.ts` (registry)
  - `src/components/tour/useScreenTips.ts`
  - `src/components/tour/SpotlightMask.tsx`
  - `src/components/tour/TipCard.tsx`
  - `src/components/tour/TourOverlay.tsx`
- Modify:
  - `src/App.tsx` (mount `<TourOverlay/>` after `<RootNavigator/>` inside `NavigationContainer`, before `<ToastHost/>`)
  - `src/theme/colors.ts` (`scrim` token, plus `tipCard` if the surface needs it)
  - `__tests__/contrast.test.ts`

**Interfaces:**
- **Consumes:** Tasks 1–2; `TIP_SETS` / `tipSet(id)` from Task 5 (until Task 5 lands, use a one-set stub in `tourContent.ts`); `DEMOS` from Task 4 (stub `DemoPlaceholder` until then).
- **Produces:**
  - `<TourTarget id="trips.newTrip" style?>{children}</TourTarget>` — registers a measure function in `targets.ts` (`registerTarget(id, measure: () => Promise<Rect | null>, scrollIntoView?: () => void)`, `measureTarget(id)`), using `measureInWindow`; unregisters on unmount.
  - `useScreenTips(setId: string): void` — on focus (`useFocusEffect`), waits 400 ms, then calls `start(setId)` if all of the set's targets measure as `targetVisible` (retrying every 300 ms up to 3 s). It never marks a set seen when it gives up.
  - `SpotlightMask` props: shared values `x, y, w, h, r` and `visible`. It's a full-screen `Svg` `Path` with `fillRule="evenodd"` (outer rect + rounded inner rect) via `useAnimatedProps`, filled with `colors.scrim`.
  - `TipCard` layout:
    - demo slot on top
    - title (`type.h3`) and body (`type.bodySm`)
    - "n of m" dots
    - Back / Next (or "Got it") using `PrimaryButton`
    - Skip (`IconButton` close, `accessibilityLabel="Skip these tips"`) and a "Skip all tips" text button
  - `TipCard` accessibility: `accessibilityViewIsModal`, `accessibilityRole="alert"` on the title when it appears, and an `AccessibilityInfo.setAccessibilityFocus` call on the title.
  - `TourOverlay` behavior:
    - reads `active` from the store
    - measures the current step's target and animates the cut-out with `withTiming(v, GLIDE)` (`INSTANT` under calm motion)
    - fades the card in and places it with `placeCard`
    - swallows taps (`pointerEvents="auto"` on the dim layer)
    - handles Android back via `BackHandler` → `skip()`
    - on web, Escape → `skip()`
- Before writing the components, look up the current react-native-svg and Reanimated `useAnimatedProps` API with Context7.

- [ ] **Step 1: Write the failing contrast test.** In `contrast.test.ts`: in each theme, `text` and `subtle` on `c.surface` (the tip card) are ≥ 4.5 (already covered). Add `test('the tour dim leaves the spotlit part clearly brighter')`: `contrast(over(c.scrim, c.bg), c.bg) >= 3`. Run it; expected FAIL (`scrim` is undefined).
- [ ] **Step 2: Add `scrim`** to `ThemeColors`, light and dark (ink and night at 72% alpha), and to `boostContrast`. Rerun; expected PASS.
- [ ] **Step 3: Implement** the six files and the `App.tsx` mount. Wrap the Trips empty-state "Create a trip" button in `<TourTarget id="trips.newTrip">` and call `useScreenTips('trips')` with a stub set, to exercise the overlay end to end.
- [ ] **Step 4: Verify.**
  - Run `npm run -s typecheck && npm run -s lint && npx jest`. Expected: all pass.
  - Run `npx expo start --web --port 8099` and check at 390×844:
    - the stub tip dims everything but the button
    - the cut-out glides when the step changes
    - Skip closes it and it doesn't return on refocus
    - Reduce motion makes the cut-out and card appear without gliding
    - the card stays on screen in Easy mode
- [ ] **Step 5: Commit** "Tour: spotlight overlay, targets and tip card".

### Task 4: Mini-demos

**Files:**
- Create:
  - `src/components/tour/demos/index.ts` (`DEMOS: Record<DemoId, ComponentType<DemoProps>>`, `DEMO_IDS`, `type DemoId`)
  - one file per demo in `src/components/tour/demos/`
- Modify: `src/logic/tour.ts` (`DemoId` re-export)
- Test: `__tests__/tourDemos.test.ts`

**Interfaces:**
- **Consumes:** existing components (`AvatarStack`, `Avatar`, chips, `PrimaryButton`) and theme tokens.
- **Produces:**
  - `interface DemoProps { playing: boolean; still: boolean; size: 'full' | 'compact' }`
    - `still` (calm motion) renders the key frame with no animation
    - `playing=false` pauses (`cancelAnimation`)
  - `DemoId` = `'crew' | 'destination' | 'joinCode' | 'stages' | 'tabs' | 'replay' | 'swipe' | 'groupDeck' | 'copilot' | 'itinerary' | 'clash' | 'decision' | 'budget' | 'privateCap' | 'expenseSplit' | 'scanBill' | 'settleUp' | 'feed' | 'checklist' | 'booking' | 'flights' | 'memory' | 'recapShare' | 'roles' | 'invite' | 'easyMode' | 'needs'`
  - Each demo: a 3–5 s loop with `withRepeat(withSequence(...), -1)` and `SMOOTH` timing; height 140 (full) or 96 (compact); a `View` with `accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`, because the card's text already describes it.
  - Choreography is the builder's call within this: show the feature's key action happening, using real app pieces. Examples:
    - `swipe`: a card tilts right with a "Yes" stamp, then left with "No", then up with "Must-do"
    - `expenseSplit`: an expense row drops in and lines fly to four avatars showing equal shares
    - `settleUp`: six avatars with arrows collapse into five payments

- [ ] **Step 1: Write the failing test.** `__tests__/tourDemos.test.ts` imports `DEMO_IDS` from `src/components/tour/demos/ids.ts` (a plain `.ts` file holding the id list, so the test needn't render RN) and asserts there are 27 ids, all unique. Run it; expected FAIL.
- [ ] **Step 2: Create `ids.ts`, then implement the demos and the `index.ts` map** typed as `Record<DemoId, …>`, so a missing demo is a type error.
- [ ] **Step 3: Verify** with `npm run -s typecheck && npm run -s lint && npx jest`. Expected: pass. Then view each demo on web, using a temporary dev-only gallery route that is removed before the commit, or by stepping through tips after Task 6. Check the loops are smooth, there are no console errors, and `still` shows a sensible frame.
- [ ] **Step 4: Commit** "Tour: 27 looping mini-demos".

### Task 5: Tip content registry

**Files:**
- Create: `src/logic/tourContent.ts`
- Test: `__tests__/tourContent.test.ts`

**Interfaces:**
- **Consumes:** `TipSet` (Task 1) and `DEMO_IDS` (Task 4).
- **Produces:**
  - `TIP_SETS: TipSet[]` and `tipSet(id): TipSet | undefined`
  - Set ids:
    - `intro`
    - Trips: `trips`, `createTrip`, `joinTrip`, `tripOverview`, `tripSettings`
    - Planning: `deck`, `groupDeck`, `copilot`, `plan`, `itemEditor`, `decision`
    - Money: `budget`, `addExpense`, `scanReceipt`, `budgetCap`, `settleUp`
    - Feed and booking: `feed`, `checklist`, `book`, `flightResults`
    - Memories: `storyBoard`, `recap`
    - Profile: `profile`, `needs`, `editVibes`
  - Target ids follow `<setId>.<thing>`. The intro's targets:
    - `trips.newTrip`, `trips.join`, `trips.samples`
    - `tabs.bar`
    - `tabs.profile`
    - plus a first welcome step with no target
  - Step content follows the spec's "Tip content" list, 2–4 steps per screen set and 6 for the intro.

- [ ] **Step 1: Write the failing tests:**
  - set ids are unique; every set has 1–6 steps (intro = 6, others 2–4, except `deck`, `itemEditor`, `addExpense`, `scanReceipt`, `budgetCap`, `settleUp` and `checklist`, which may have 1)
  - every `demo` is in `DEMO_IDS`
  - titles ≤ 60 and bodies ≤ 160 characters, with no trailing spaces
  - every target id starts with its set id or `tabs.`
  - **Help coverage:** read `src/screens/help/HelpScreen.tsx` with `fs`, extract every `keyword: '…'` value, and assert each is in the union of `covers`
  - **Wiring (source scan):**
    - read every `src/**/*.tsx` with `fs`
    - collect `useScreenTips('x')` ids and `<TourTarget id="y"` ids
    - assert every set id except `intro` has exactly one `useScreenTips` call
    - assert every step `target` appears as a `TourTarget` id in the source
    - assert no `TourTarget` id goes unused

  The wiring assertions fail until Task 7. Mark them `test.todo` here, and Task 7 Step 1 turns them into real tests.
- [ ] **Step 2: Run** `npx jest __tests__/tourContent.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Write `tourContent.ts`** with all copy, in the app's voice.
- [ ] **Step 4: Run** it again. Expected: PASS (wiring assertions still todo).
- [ ] **Step 5: Commit** "Tour: tip content for every screen".

### Task 6: Intro tour and Help controls

**Files:**
- Modify:
  - `src/screens/trips/TripsScreen.tsx`
  - `src/navigation/FloatingTabBar.tsx`
  - `src/screens/help/HelpScreen.tsx`

**Interfaces:**
- **Consumes:** Tasks 2, 3 and 5.

- [ ] **Step 1: Wire the intro.**
  - **Trips:** add `useScreenTips('intro')` before `useScreenTips('trips')`; the store's single-active rule orders them.
  - **Targets on Trips:** wrap the empty-state "Create a trip", "Join with a code" and "Explore 4 sample trips" buttons. When the user already has trips, the header's New trip, Join (key) and Menu buttons carry the same ids instead.
  - **Targets on the tab bar:** wrap the whole bar in `tabs.bar` and the Profile tab in `tabs.profile`.
  - **Help:** add a "Take the tour" card at the top with "Replay the tour" (`replayIntro()`, then navigate to Trips) and "Show all tips again" (`showAllAgain()` plus a toast "Tips are back on"). Add a Help & features row "Guided tour · first-visit tips".
- [ ] **Step 2: Verify.**
  - Run `npm run -s typecheck && npm run -s lint && npx jest`.
  - On web at 390×844:
    - sign up a test account (`*@example.test`) and confirm the 6 stops run in order with the cut-out gliding between them
    - Skip ends it
    - after logging out and back in, there's no intro
    - Replay from Help brings it back
- [ ] **Step 3: Commit** "Tour: intro after sign-up, replay from Help".

### Task 7: First-visit tips on every screen

**Files:**
- Modify the screens behind every set id in Task 5:
  - Trips:
    - `TripsScreen`
    - `CreateTripScreen`
    - `JoinTripScreen`
    - `TripOverviewScreen`
    - `TripSettingsScreen`
  - Planning:
    - `DeckScreen`
    - `GroupDeckScreen`
    - `CopilotScreen`
    - `PlanScreen`
    - `ItemEditorScreen`
    - `DecisionScreen`
  - Money:
    - `BudgetScreen`
    - `AddExpenseScreen`
    - `ScanReceiptScreen`
    - `BudgetCapScreen`
    - `SettleUpScreen`
  - Feed and booking:
    - `FeedScreen`
    - `ChecklistScreen`
    - the booking screens (the `Book` route's navigator and `FlightResultsScreen`)
  - Memories:
    - `StoryBoardScreen`
    - `RecapScreen`
  - Profile:
    - `ProfileScreen`
    - `NeedsScreen`
    - `EditVibesScreen`
- Modify: `__tests__/tourContent.test.ts` (turn the todos into tests)
- Modify: any bottom sheet or modal component that can cover a screen (e.g. `StaySheet`, menus) — call `useTourStore.getState().block()` while open.

- [ ] **Step 1: Turn the wiring `test.todo`s into real tests** and run them. Expected: FAIL, listing the unwired sets and targets.
- [ ] **Step 2: Wire the screens.** For each screen, add `useScreenTips('<setId>')` and wrap each step's real element in `<TourTarget id>`. Targets inside scroll views pass `scrollIntoView` (`scrollRef.current?.scrollTo` or `scrollToIndex`) so `useScreenTips` can bring them on screen. Sheets and modals register `block()` / unblock.
- [ ] **Step 3: Run** `npm run -s typecheck && npm run -s lint && npx jest`. Expected: all pass, wiring tests included.
- [ ] **Step 4: Manual walk on web at 390×844.** Open every screen once, using sample trips for the stage-specific screens, and check:
  - each set runs once
  - targets are framed correctly
  - no tip shows over a sheet or keyboard
  - "Skip all tips" stops them all
  - "Show all tips again" brings them back
  - Easy mode, dark mode and Reduce motion all work
  - the console has 0 errors
- [ ] **Step 5: Commit** "Tour: first-visit tips on every feature screen".

### Task 8: Docs and final pass

**Files:**
- Modify:
  - `README.md`
  - `docs/fbla-checklist.md`
  - `docs/demo-script.md`
  - `docs/architecture.md`
  - `docs/test-report.md` (regenerated)
  - the test counts in docs

- [ ] **Step 1: Run the full gate.** `npm run -s typecheck && npm run -s lint && npx jest && npx expo export --platform android --output-dir ../twg-export-check`, then delete that output folder. Expected: all exit 0.
- [ ] **Step 2: Update the docs.**
  - The README features list and the checklist UX row mention the guided tour and first-visit tips.
  - The demo script gets a "first launch" beat.
  - Architecture gets a short section on the tour (store, overlay, content registry).
  - Regenerate the test report with `npm run -s test:report` and update the counts.
- [ ] **Step 3: Commit** "Docs: guided tour".
