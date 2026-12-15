# UI polish pass — design (short)

**Intent.** Raise the look and feel of Together We Go for FBLA judging: the rating-sheet rows for UX
design (5), intuitive UI (5) and icons/graphics (5), plus first impressions. Keep the chosen
Editorial Sand direction (sand surfaces, espresso primary, serif display type, photo cards) and
perfect it rather than re-skin.

**Goals**
- A Figma board judges can see: design tokens (colour, type, spacing, radii), core components, and
  the key screens laid out as a user flow (welcome → home → trip page → Plan → Budget → recap).
- Clearer hierarchy on the weakest screens:
  - **Budget:** one row of summary cards, one action row, no repeated "Set your cap"/"Settle up"
    entry points.
  - **Plan cards:** the activity name leads; place name and times support it.
  - **Trip page:** shorter, calmer scroll — the current stage's action first, the rest grouped.
- Every changed screen checked at phone size (390×844) in the running app.

**Non-goals.** New visual direction, new features, navigation restructure, dark-mode redesign.

**Anti-goals.** Anything that breaks the demo flow in `docs/demo-script.md`, lowers contrast below
WCAG AA (enforced by `__tests__/contrast.test.ts`), or removes accessibility labels.

**Constraints.** Expo SDK 58 / React Native; existing theme tokens in `src/theme`; tests,
strict typecheck and lint stay green; Easy mode / large text must still lay out.

**Approaches considered**
1. *Refine Editorial Sand* (picked): low risk, builds on four rounds of style exploration already
   done, keeps all screens consistent.
2. *Switch to another explored style* (Bold Explorer, Night Map, Boarding Pass): big visual jump but
   touches ~50 screens close to competition.
3. *Figma-only deliverable, no code changes*: safe, but judges score the app they use.

**Left to the builder.** Exact spacing/hierarchy choices within the existing tokens; which
secondary Budget elements to merge or move; Figma file structure.
