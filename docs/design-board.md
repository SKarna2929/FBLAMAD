# Design board (Figma)

**File:** [Together We Go — Design System & Flow](https://www.figma.com/design/VaG63bPZbSuSJnhbBFDiX6)

The board is the visual planning document for the app: the path a new organiser takes, the tokens every
screen is built from, and the shared components. It is kept in step with the code. The screens are
captured from the running app (`npm run web`, 390 × 844, the iPhone 14 size, demo data), and the tokens
are copied from `src/theme`.

The board was made on December 14, 2026, before the app was renamed Atlas, so the file still has the old name. Home and
Budget were redesigned on December 22; the app is the current design for those two screens.

The file sits in the team's Figma workspace. Open it with an account that has access, or show it from a
laptop during the presentation.

## Pages

### 1. User flow

Nine screens left to right, joined by arrows, each with a one-line caption saying what the person does
there:

| # | Screen | What it shows |
|---|--------|---------------|
| 1 | Home | Every trip at a glance, filtered by stage |
| 2 | Where to? | Starting a trip from a search or a popular pick |
| 3 | Trip page | Stage card, open decisions, travel & stay, the crew |
| 4 | Plan | Day-by-day schedule with travel-time checks |
| 5 | Group deck | Swiping on ideas; the crew decides together |
| 6 | Budget | Your share, the group total, settling up |
| 7 | Feed | Photos and updates from the trip |
| 8 | Recap | Sharing the trip to Instagram, WhatsApp or X |
| 9 | Display & accessibility | Easy mode, larger text, high contrast |

These are captures, not redrawn mock-ups, so they show exactly what the app renders. Text is live
(Plus Jakarta Sans and Instrument Serif) and every icon is an editable vector taken from the Ionicons
font the app uses.

### 2. Design system

| Section | Source in code | In Figma |
|---------|----------------|----------|
| Colour, light and dark (17 semantic tokens each) | `src/theme/colors.ts` → `lightColors`, `darkColors` | Variable collections `TWG Color · Light` and `TWG Color · Dark` |
| Brand colours and the Sunrise gradient | `brand`, `sunrise` | Collection `TWG Brand` |
| Type scale (13 roles, hero → mono) | `src/theme/typography.ts` → `buildScale` | Text styles `TWG/hero` … `TWG/mono` |
| Spacing (8 pt grid) and corner radii | `src/theme/spacing.ts` → `spacing`, `radii` | Collection `TWG Dimension` (`space/*`, `radius/*`) |
| BrandMark at 32, 44, 64 and 120 pt | `src/components/BrandMark.tsx` | Vector, imported from the component's SVG |

Each swatch shows the token name, its hex value and what it is for. The contrast rules on the page are the
ones `__tests__/contrast.test.ts` enforces.

### 3. Components

Figma components with variants. Their fills are bound to the colour variables and their text uses the
text styles above:

| Component | Variants | Source |
|-----------|----------|--------|
| PrimaryButton | primary, accent, light, secondary, ghost, danger; plus the trailing-chip form | `src/components/PrimaryButton.tsx` |
| Chip | rest / selected × md / sm | `src/components/Chip.tsx` |
| IconButton | surface, accent, photo | `src/components/IconButton.tsx` |
| CountdownPill | open, warning, autoOptOut, locked | `src/components/CountdownPill.tsx` |
| Card | surface, raised, sunken | `src/components/Card.tsx` |
| TripCard | taken from the Home capture | `src/components/TripCard.tsx` (since replaced by `src/components/home/TripPost.tsx`) |

An **In use** example puts instances together the way the Trip page shows an open decision.

## Keeping it in sync

The code is the source of truth. If a token changes in `src/theme`, change the matching variable or text
style; every swatch and component on the board updates with it. To refresh a screen, run the app on web
at 390 × 844 and capture it again in place of the old frame.
