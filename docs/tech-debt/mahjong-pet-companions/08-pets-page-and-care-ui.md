# Pets Page and Care UI

## State

New

## Summary

Members need a page listing all their pets with condition at a glance, free petting, feeding and medicine with the cost shown first, a weekly training focus picker, and stats with this week's progress (PRD 4.2 to 4.7, 4.9, S2 to S8, S10, AC-7 to AC-13, AC-15, AC-16, AC-18, AC-19, AC-23, AC-29). It sits in tier 08 because it builds on the client layer and routes from `06-pet-client-api-layer.md` and `07-pet-shop-adoption-page.md`, and it produces the pet display components that `09-companion-page.md` reuses.

## Problem Details

**File:** `client/src/pages/Shop.tsx:112-122`

Shows the established page pattern: local state for the item being confirmed, an in-flight flag, and a refetch key. Pet care needs the same confirm-with-cost behavior (PRD 4.3: "the page shows the cost and the points balance after feeding").

**File:** `client/src/components/shop/PurchaseConfirmDialog.tsx`

The existing confirm dialog to reuse for feed and medicine.

No pet page, pet card, condition badge or stat display exists. Condition must render identically wherever it appears (AC-18), so it needs one shared component. Petting must be free, unlimited and must not call a purchase or change condition (AC-7, AC-8), so it is a purely visual reaction with no network request.

## Impact

- Without a shared condition component, the pets page and the companion page will drift (AC-18).
- Feed buttons that hide cost or balance-after fail AC-9 and AC-10.
- A per-pet focus picker must show this week's progress, or training gives no feedback (AC-23).

## Suggested Fix

1. Add shared components under `client/src/components/pets/`: `PetConditionBadge`, `PetStats`, `PetAvatar` (species art placeholder plus reaction state), `PetCard`.
2. Add `client/src/pages/Pets.tsx` at `/pets`: list every pet with condition, feed button, medicine button (only when ill), focus picker, stats and progress, a "pet" interaction with a reaction, and "show on companion page" selection. Empty state links to `/pets/shop`.
3. Feed and medicine open the confirm dialog with cost and balance after; shortfall disables the action and states points needed. Refetch after each action. Show loading and error states.
4. Tests in `client/src/pages/__tests__/Pets.test.tsx`: condition per pet, medicine only for ill pets, feeding an ill pet leaves it ill after refetch, petting makes no API call, shortfall message, focus selection calls the API, empty state.

## Related Files

- `client/src/pages/Pets.tsx` (new)
- `client/src/components/pets/` (new)
- `client/src/components/shop/PurchaseConfirmDialog.tsx`
- `client/src/App.tsx`
- `client/src/services/api.ts`
