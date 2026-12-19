# User journey & UX rationale

## Persona

**Maya, 17, organizing a 5-day spring trip to Rome with three friends.**
She's done this before and it went badly: the group chat had 400 messages and no decisions, Leo picked
every activity, Zuri never said the hotel was too expensive (and quietly skipped half the dinners), and
the photos ended up across four camera rolls. She wants the trip planned *together* without becoming
the trip's unpaid project manager.

Secondary personas: **Zuri** (budget-conscious, won't say so out loud), **Kenji** (slow to reply —
the "ghost"), **Aisha's grandmother** (joins family trips; needs larger text and fewer stairs).

## Journey map

| Stage | Maya's goal | Pain point today | What the app does | Screen |
|---|---|---|---|---|
| Start | Get everyone in one place | Links get lost, people join late | 6-character invite code (no 0/O/1/I), shareable to any app | Create Trip → Trip Overview |
| **Dream** | Decide what to do | Loudest voice wins | Private swiping (yes / no / must-do), 2 vetoes each, totals only, equity meter | Plan → Deck / Consensus |
| Dream | Agree on a budget | Nobody says "too expensive" | Quiet Budget: private cap → shared comfort-zone tier only | Money → Budget |
| **Plan** | Turn ideas into a schedule | Impossible plans (overlaps, no travel time) | Matches become ideas; semantic validation blocks overlaps and impossible travel | Plan → Itinerary |
| Plan | Get there and somewhere to sleep | Flights and hotels live in five tabs and a group chat; nobody knows which one was picked | Flight search (round trip, fares, layovers in local times) and stay search on a map; picks go on the plan as proposals everyone sees, with a warning if a flight clashes with plans | Trip page → Getting there · Where you'll stay |
| Plan | Get answers | Someone never replies | Ghost Prevention deadlines; silence auto-opts out after the deadline | Decision sheet |
| **Go** | Know what's next; pay fairly | Lost receipts, awkward IOUs | "Now / Next" card, expenses in cents, QR join for shared bills, offline banner | Trip Overview · Money |
| **Remember** | Keep the memories; settle up | Photos scattered; money drags on | Story Board by day + place, recap card to Instagram Stories / TikTok, Settle Up in ≤ N−1 payments | Story Board · Recap · Settle up |
| After | Not leave data lying around | Location history forever | Trip Burn: places and personal data delete on a visible countdown | Trip Settings |

## Design rationale

- **One trip, four stages.** The home screen and the trip page change with the calendar
  (`deriveStage`), so the app always shows the *next* useful action instead of every feature at once.
- **Mechanisms instead of chat.** Each social failure has a mechanism: privacy for honesty (swipes,
  budgets, needs), deadlines for silence, aggregates for fairness.
- **Privacy as UX copy.** "Only you can see this number", "Votes are shown as totals only",
  "Counts only" are visible promises, backed by the data model (no path exists for a budget cap).
- **Never a network spinner.** Writes are instant (local first); the banner says in words what is still
  uploading ("Offline — 2 changes waiting").
- **Instructions inside the app.** A 4-slide introduction, a permanent Help screen that maps every part of the FBLA prompt to a
  feature and where it lives, "?" explainers, and empty states that say what to do next.
- **One look, everywhere.** White canvas, near-black buttons, photos for colour, the same journey card for plans and flights,
  so learning one screen teaches the next. The Atlas globe-and-plane app icon reappears as the in-app logo.
- **Undo over confirm.** Destructive actions confirm once and then offer a 5-second Undo toast; swipes
  have an Undo button; vetoes can be taken back.

## Accessibility

**Settings (Profile → Display & accessibility).** *Easy mode* turns on the first four at once, for grandparents, kids and sunny
streets; each can also be chosen alone, and switching Easy mode off restores the individual choices.
- **Text size** — Standard, Large (×1.15) or Larger (×1.3), with a live preview; on top of the phone's own text size.
- **Bigger buttons** — every control at least 56 points.
- **Stronger contrast** — darker secondary text (10:1) and an outline around every card and control.
- **Reduce motion** — things fade in place instead of sliding, zooming or pulsing; the phone's Reduce Motion is followed too.
- **Haptic feedback** — can be switched off.

**Always on.**
- **Readable by default:** body text 16 pt with 1.5× line spacing; nothing smaller than 12 pt. Containers grow with the text,
  so large text wraps instead of being cut off.
- **Contrast:** every text colour is at least 4.5:1 (WCAG 2.2 AA) on every background it can sit on, in light, dark and Stronger
  contrast; outlines at least 3:1. A unit test checks every pairing.
- **Touch targets:** at least 44 points drawn and 48 points to tap (56 with Bigger buttons), including map pins and links.
- **Screen readers (VoiceOver / TalkBack):** every control has a name; selected tabs, chips and options say they are selected or
  checked; "who paid" reads as a single choice; switches read "on/off"; sheets are named dialogs; decorative photos are hidden;
  results, errors and confirmations are announced as they appear. Toasts stay 4.5 s (10 s with Undo), twice as long with a screen
  reader on.
- **Never colour alone:** status pills pair icon + text, the tab bar shows names under its icons, hotel and rental pins differ by
  icon, consensus bars print numbers, countdowns say "Closes in 2 d 4 h · 3/4 answered".
- **Gestures have twins:** every swipe has visible Yes / No / Must-do buttons and screen-reader actions.
- **Errors are kind:** validation messages appear next to the field with an icon, are announced, and never block typing.
- **Checked:** an axe-core audit of 23 screens of the web build reports no text under 12 pt and no touch target under 44 pt, at
  standard size and with Easy mode on.

## Wireframe → build

The design went through three rounds of reference boards (a dark photo-first concept, a blue travel concept, and the final
white, monochrome bus-travel concept the team chose). The final layout — round icon buttons, a large two-line title, a search
pill, icon-and-name filter pills, journey cards with a dotted route — is built as the component library in `src/components`:
`TripCard`, `DayStrip`, `Dashes`, `FlightCard`, `StatusPill`, `AvatarStack`, `PrimaryButton`, `FloatingTabBar`.
The design tokens and their contrast ratios are in `docs/product-spec.md` §6.
