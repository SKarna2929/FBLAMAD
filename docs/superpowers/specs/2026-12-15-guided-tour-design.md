# Guided tour and in-context tips — design

## Intent

Human testers should be able to pick up Together We Go with no one explaining it. Right after someone creates an account, a short tour shows them around. After that, every screen explains its own features the first time they open it. Each explanation points at the real part of the screen, dims everything else, and plays a small looping demo of the feature. Anyone can skip any of it.

The tour is for the FBLA human testers first; the same mechanism should feel natural to a real first-time user.

## Goals

- **A short tour after a first sign-up** (about 6 stops) that orients the person: where trips live, how to start or join one, the sample trips, the tab bar, and where to replay the tour.
- **First-visit tips on every feature screen.** The first time a person opens a screen, it runs 2–4 spotlight tips for that screen's features, so every feature in Help & features gets explained at the moment it's in front of them.
- **The spotlight.** The rest of the screen dims, and a clear, rounded "window" frames the part being explained. Between tips the window glides and resizes smoothly to the next part.
- **A looping animated mini-demo in every tip,** built from the app's own components (for example a card swiping itself right, or an expense dropping in and splitting between faces). It plays like a short video clip.
- **Easy to leave.** Every tip has Skip (ends this screen's tips) and Skip all tips (turns tips off). Help gets "Replay the tour" and "Show all tips again".
- **Silky smooth.** Every animation runs on the UI thread at 60 fps (Reanimated). Spring motion for the spotlight and card, with no layout jank.

## Non-goals

- No real video files, and no video player dependency.
- No tips on the sign-up and login screens themselves; the existing pre-sign-up slides stay as they are.
- No analytics or tracking of tip completion.
- No server sync. "Tips seen" is per account and per device, stored locally.

## Anti-goals (failure even if it works)

- A tip blocks the app with no visible way out.
- A tip points at the wrong place, or at something off-screen, or appears on top of a sheet or keyboard.
- Tips fire on every visit, or fire again after "Skip all tips".
- It becomes unusable in Easy mode (large text), with a screen reader, or with Reduce motion on.
- It stutters on a mid-range Android phone.

## Constraints

- Expo SDK 58, React Native 0.88, TypeScript strict; Reanimated and react-native-svg are already installed — **no new dependencies**.
- Use only the theme's tokens (colours, type, spacing, radii). Text on the tip card meets WCAG AA in light, dark and Stronger contrast; the contrast test is extended to cover it.
- Reduce motion (the app's setting and the phone's, as today in `App.tsx` via `setCalmMotion`) and Easy mode, which turns Reduce motion on, mean: demos show a still key frame, and the spotlight and card fade instead of gliding.
- Works on iOS, Android and web (judges may use the web build).
- Copy follows the app's voice: short, plain, second person.

## Approaches considered

1. **One long tour after sign-up.** A ~35-stop guided drive through a sample trip. Covers everything in one sitting, but it's 5+ minutes, people forget the early stops before they need them, and Skip throws all of it away.
2. **A short tour, then first-visit tips on each screen** — **chosen.** Explains each feature at the moment the person is looking at it, keeps every run to 2–4 tips, and covers every screen. Its cost: someone who never opens a screen never sees that screen's tips (they can still replay from Help).
3. **A tour library in Help** with chapters. Gives full coverage on demand, but people rarely open it, so most features would go unexplained.

The user picked 2.

## How it works

### When tips run

- **Intro tour:** runs once, on the Trips screen, right after a *successful sign-up* (not after a login, and not in an account that has already seen it).
- **Screen tips:** the first time a screen that has tips is focused and its spotlight targets are laid out, its tips run once. A short settle delay (~400 ms after focus and after any entering animation) prevents measuring mid-transition.
- **No more than one set at a time.** If the intro tour is still running, screen tips wait until it ends.
- **Never on top of a sheet, modal or keyboard.** A tip set that can't find its targets waits, and is skipped silently (not marked seen) if they don't appear within a few seconds.
- **"Skip all tips"** turns every tip off for this account. "Show all tips again" in Help clears the seen list and turns them back on; "Replay the tour" replays the intro tour now.
- **Storage:** AsyncStorage, keyed by the signed-in user's id, so a new account on the same phone gets the tour, and an existing account doesn't get it twice.
- **Demo / sample accounts:** the intro tour runs after sign-up as normal. Screen tips run the first time each screen is opened, inside sample trips too.

### The spotlight overlay

- **Placement:** a single overlay at the app's root (above the tab bar, below toasts).
- **The dimming:** a dimmed layer (ink at ~72%) with a rounded cut-out around the target. The cut-out is drawn with react-native-svg (a full-screen path with an even-odd hole), and its x, y, width, height and radius are animated shared values, so it glides and resizes between targets on a spring.
- **Ring:** a soft accent ring around the cut-out pulses once when a tip arrives. It stays still under Reduce motion.
- **Measuring targets:** targets are registered by wrapping the real element in `<TourTarget id="…">`, which measures it in window coordinates when the tip starts. If the target sits inside a scroll view, the screen scrolls it into view first.
- **The tip card** sits above or below the cut-out, whichever has more room, and never covers the target. It contains:
  - the mini-demo (about 120–160 pt tall)
  - a short title and one or two sentences of body text
  - step dots ("2 of 4")
  - **Back** and **Next** buttons (the last tip says **Got it**)
  - **Skip** at the top right of the card, and a small **Skip all tips** link
- **Taps:** tapping the dimmed area does nothing, so a tester can't tap through by accident. The spotlighted part is not tappable during the tip. Android's hardware back button acts as Skip.
- **Accessibility:**
  - Screen readers: the card is announced as a dialog, focus moves to its title, and the card's text names the target ("This is the New trip button. …").
  - Easy mode: the card scales with the text and stays inside the screen. The demo shrinks first, so the text is never cut off.

### Mini-demos

- **What they are:** small, self-contained, looping animations (3–5 s per loop), each a React component built from the app's own pieces: AvatarStack, the plan ticket, the expense row, the budget hero, chips and the swipe card.
- **How they run:** Reanimated `withRepeat`/`withSequence` on the UI thread. They pause when the tip isn't visible.
- **Reduce motion:** each demo has a "still frame" that shows the key moment.
- **Reuse:** one demo can serve several tips. About 15 demos are expected.

### Tip content (screen by screen)

Each line is a spotlight target and what its demo shows. The final copy is for the builder to write in the app's voice; every feature in Help & features must be covered.

- **Intro tour (Trips, after sign-up):**
  1. Welcome card (no cut-out): the crew coming together, as avatars joining a trip card.
  2. New trip: a destination search filling in, with photos.
  3. Join with a code: a code typed in and a friend joining.
  4. Sample trips: chips moving through Dream → Plan → Go → Remember.
  5. Tab bar: the highlight moves across Trips, Plan, Budget, Feed and Profile in turn.
  6. Profile: "Replay this tour anytime in Help & features."
- **Trips home:**
  - the stage chips (Upcoming / Ongoing / Past)
  - the trip card
- **Create trip:**
  - destination search with photos
  - dates
  - the vibe or budget choices on the form
- **Join trip:**
  - code entry
  - the QR scan
- **Trip page:**
  - the stage card (Dream / Plan / Go / Remember)
  - Coming up
  - open decisions, with deadlines
  - Travel & stay
  - the invite card (copy, share, WhatsApp, X)
  - the settings gear (roles)
- **Trip settings:**
  - roles
  - closing the deck (for organizers)
- **Swipe deck:** the gestures No / Yes / Must-do / Veto, one tip with a card performing each.
- **Group deck:**
  - paste a link
  - the consensus map
- **Trip Copilot:**
  - describe it
  - the quiz
- **Plan tab:**
  - days
  - an item card (price, status)
  - the overlap warning ("can't be impossible")
  - add an item
- **Item editor:** time clashes caught as you type.
- **Decision:**
  - the deadline pill
  - how silence becomes an opt-out
- **Budget tab:**
  - the summary card
  - the private cap (only you see it)
  - Add / Scan bill
  - the balance and Settle up
- **Add expense:** splitting between people.
- **Scan receipt:** pointing the camera at a bill.
- **Budget cap:** "private", the comfort zone.
- **Settle up:** the fewest payments to settle everyone.
- **Feed:**
  - messages
  - deadline pills (ghost prevention)
  - pinned news
  - the checklist entry
- **Checklist:** packing items and booking details.
- **Book:**
  - the Flights, Stays, Explore and Saved tabs
  - the map
  - saving a place
- **Flight results / review:**
  - comparing flights
  - adding a flight to the plan
- **Story board / Add memory:**
  - posting a memory
- **Recap:**
  - the recap itself
  - Share to Instagram / TikTok / WhatsApp / X
  - Trip Burn
- **Profile:**
  - Display & accessibility (Easy mode)
  - needs and vibes
  - Help & features (replay)
- **Needs / Edit vibes:** what they're for and who sees them.

### Testing

- **Unit tests (Jest) for the pure logic:**
  - which tip set is due for a screen
  - seen and skip bookkeeping per user
  - "skip all" and "show all again"
  - choosing card placement (above or below, clamped to the screen) given the target rect, the screen size and the card height, in normal and Easy-mode sizes
- **Content test:**
  - every screen that wraps a `TourTarget` has a tip set
  - every tip's target id exists in the tip registry
  - every Help & features area is covered by at least one tip
- **Contrast test:** extended for the tip card and the dim layer.
- **Manual walk at phone size (390×844):**
  - sign up, the intro tour, then open every screen once
  - Skip
  - Skip all
  - Show all again
  - Easy mode
  - dark mode
  - Reduce motion

## Left to the builder

- **Copy and design:** exact copy, the exact demo choreography, card visuals within the theme, and spring constants.
- **Code organization:** how the tip registry is organized (one file per area, or one table).
- **Off-screen targets:** how to scroll a target into view on each screen.
