# 7-minute demo script

**Devices (exactly three):** Phone A (organizer), Phone B (traveler), laptop (README, source,
`docs/`, `npm test` output). No external speakers, no handouts, judges never scan anything.

## Setup checklist (≤ 3 minutes, before the clock)

1. Both phones at 100 % + power bank; Wi-Fi **and** hotspot available. Expo Go (or the EAS APK) installed.
2. Phone A: signed in as the organizer → **Profile → Display & accessibility → Reset sample trips**.
   This restarts every demo timer — the villa deadline expires **90 seconds** later, so do this
   right before walking in (or reopen it with a 1-minute deadline during the demo).
3. Phone B: signed in as a second traveler with sample trips loaded (same steps). In demo mode both
   phones hold identical sample trips, so the QR split works with **no network**.
4. Laptop: README, `docs/architecture.md`, and a terminal with `npm test` already run.
5. Turn on "Do not disturb" on both phones.
6. First-visit tips: on both phones open **Profile → Help & features**. If you will show the tour,
   leave tips on and walk every screen once beforehand; otherwise tap **Skip all tips** on the first
   tip so none appear mid-demo. (Help → **Replay the tour** brings the intro back on cue.)

## Script

| Time | Speaker | On screen | Say |
|---|---|---|---|
| 0:00–0:30 | A | Phone A: Trips home, chips All / Upcoming / Ongoing / Past | "Group trips fail in four ways: the loudest voice decides, money gets awkward, someone ghosts, and memories scatter. Together We Go is one trip that moves through four stages — Dream, Plan, Go, Remember — with a mechanism for each failure." |
| 0:30–1:15 | B | Laptop: `architecture.md` diagram, then `npm test` (green) | "MVVM with a Repository over an offline-first store. All algorithms are pure TypeScript with 150+ unit tests. Row level security in Postgres enforces membership, tested on a real database, and ownership is built into document ids." |
| 1:15–2:30 | A + B | Cappadocia → Swipe the deck on both phones. Phone B vetoes the Turkish night show. Plan → Group deck | "Everyone swipes privately. We only ever see totals. Two vetoes each, enforced by the database itself. The equity meter makes sure quieter travelers get their must-dos." Paste a TikTok link → it becomes a card. |
| 2:30–3:30 | A | Plan → Trip Copilot: speak “chill food trip, my grandma’s coming” with keyboard dictation → plan drafts in seconds. Then Rome → itinerary. Add an item at 7:30 PM on day 1 → overlap error. Day 4 villa → countdown → opted out → $150 → $200 | "Validation is semantic, not just 'is this a number': overlaps, trip dates, travel time between real coordinates. And deadlines resolve themselves — Zuri didn't answer, so she's opted out and the cost re-splits." |
| *(optional, if ahead of time)* | A | Rome → Getting there → AUS to FCO round trip → pick a fare → Review → Add to plan; Plan shows the flight and warns about a Day 1 plan before landing | "Flights and stays live in the plan, not five tabs. Times are local at each airport, and the app notices when a plan happens before you've landed. These are sample listings — a real provider plugs in behind one interface." |
| 3:30–4:30 | B | Budget tab → My cap: set $80; zone shows $$. Kyoto → Budget → Matcha café QR on Phone A, Phone B scans → joins | "My $80 never leaves my phone — only a tier goes into one shared minimum. Money is integer cents; splits always add up exactly. Airplane mode: everything still works and the banner counts what's waiting." |
| *(optional, installed app only)* | B | Budget → Add expense → **Scan a receipt** → photo of a real restaurant receipt → the sheet shows the total, “Adds up: subtotal + tax = total”, and the items → **Use it and split by item** | "Snap the receipt and the exact total fills in — read on the phone, never uploaded. It checks that subtotal and tax add up before you trust it, and you still confirm before anything is saved." |
| 4:30–5:30 | A | Amalfi → Share recap → Instagram Stories opens with the card (on iPhone in Expo Go, tap **WhatsApp** instead — it opens straight into a chat with the recap). Settle up. Trip Burn countdown | "Direct integration with Instagram Stories, WhatsApp and X, TikTok via the share sheet. Invites go straight into the group chat too. Settle Up guarantees at most N−1 payments — we don't claim 'fewest' because that's NP-hard. Location data deletes in 6 days, automatically." |
| *(optional, first launch)* | B | Profile → Help & features → **Replay the tour**: the screen dims around one button at a time, each stop with a looping mini-demo; Skip ends it | "New travelers get a 30-second tour right after sign-up, and the first time they open any feature a couple of tips point at the real buttons — always skippable, and Help brings them back." |
| 5:30–6:30 | B | Profile → Display & accessibility → **Easy mode** on (text grows, buttons grow, motion calms). Help screen. Laptop: `licenses.md`, `contrast.test.ts` | "Easy mode for grandparents: larger text, 56-point buttons, stronger contrast, calm motion — one tap, or each on its own. Every text colour passes WCAG AA and a test checks it. The tab bar shows names, not just icons. Every package, photo and font is credited, and a test fails if one is missing." |
| 6:30–7:00 | A | Trips home | "Collaboration, communication, scheduling, budgeting, organization, trip management — planning through completion. Questions?" |

## Q&A answer bank

- **Why not "fewest payments"?** Minimizing transfers is NP-hard (it contains subset-sum). Our greedy
  match clears at least one person per payment, so it's always ≤ N−1 — provably.
- **How private is the budget really?** The exact number is in the phone's keystore. The database holds
  only `{minTier, epoch, publishedCount}` with no uid; its rules refuse any other field. In a two-person
  trip the minimum reveals the lower tier, and the app says so.
- **What happens with no internet?** Every write lands in SQLite first plus a write-ahead outbox; the
  outbox drains when the connection returns. Demo mode needs no network at all.
- **What if two phones edit the same thing offline?** Last-write-wins by `updatedAt`, and a remote copy
  never overwrites a local change that hasn't uploaded yet.
- **Why cut NFC and Bluetooth?** They need a custom native build and behave differently across phones.
  QR scanning and the offline cache cover the same user needs reliably.
- **Are the flights real?** No — sample data generated on the phone (fictional airlines), so the demo works with no internet. The screens talk to a `BookingProvider` interface; a real one would call our own server, because partner API keys can't ship in an app and prices must be re-checked at booking.
- **How is it accessible?** Easy mode plus separate text size, bigger buttons, stronger contrast, reduce motion and haptics; WCAG AA contrast checked by a unit test; 16 pt body text; 48-point targets; VoiceOver/TalkBack names and states; never colour alone.
- **Where does data go after the trip?** Trip Burn: post locations are stripped after N days, personal
  data after M days; an hourly database job deletes expired posts server-side.
- **How do you stop someone from voting for others?** Swipe ids are `${uid}_${cardId}` and the rules
  require the id to start with the signed-in uid.
