# Companion Page

## State

New

## Summary

Members who prop a phone beside the board need a page that shows their chosen pet with its name, condition and stats, reacts to taps, and idles with a small animation, usable in portrait and landscape (PRD 4.8, S9, Goal 4, AC-25 to AC-29). It sits in tier 09 because it reuses the shared components from `08-pets-page-and-care-ui.md`.

## Problem Details

**File:** `client/src/App.tsx:36-37`

```tsx
<Route path="/round-timer" element={<RoundTimer />} />
<Route path="*" element={ ... Layout ... } />
```

`/round-timer` is mounted outside the `Layout` wrapper, which is the precedent for a table-friendly full-screen page. `client/src/pages/RoundTimer.tsx` is the closest existing example of a page built to sit beside the board.

There is no companion page. Condition must match the pets page (AC-18), so use `PetConditionBadge` and `PetStats` from `client/src/components/pets/`. Table tools (dice, timers) are out of scope (PRD Non-Goals).

## Impact

- Without this page the headline use of the feature, a pet next to the board, does not exist.
- A layout designed only for portrait would fail landscape use (AC-28).
- An animation that never stops can drain a phone battery during a long game.

## Suggested Fix

1. Add `client/src/pages/Companion.tsx` at `/companion`, outside `Layout` like `/round-timer`. Show the chosen pet (`companionPet`, falling back to the first pet), name, condition, stats.
2. Tapping the pet shows a reaction with no network call (AC-26). When not being petted, run a CSS idle animation (AC-27) that respects `prefers-reduced-motion`.
3. Responsive layout for portrait and landscape (AC-28). Include a small pet switcher so a member with several pets can change which one shows (AC-29), via `petsApi.setCompanion`.
4. Handle loading, error and no-pet states (link to `/pets/shop`). Signed-out visitors are sent to sign in.
5. Decision needed: OQ-9 (whether feeding from this page is needed). Default: no feeding here; link to `/pets`.
6. Tests: renders name, condition and stats, tap triggers reaction state, switcher changes the shown pet, empty state, reduced-motion disables the idle animation class.

## Related Files

- `client/src/pages/Companion.tsx` (new)
- `client/src/components/pets/`
- `client/src/pages/RoundTimer.tsx`
- `client/src/App.tsx`
- `client/src/services/api.ts`
