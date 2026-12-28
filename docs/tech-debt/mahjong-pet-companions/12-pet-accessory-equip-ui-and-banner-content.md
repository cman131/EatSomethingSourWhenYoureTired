# Pet Accessory Equip UI and Banner Content

## State

New

## Summary

Members must see their owned accessories, equip them on any pet, and see them on the pet and the companion page, and the first accessories must actually be offered on a gacha banner (PRD 4.10, S11, AC-30, AC-31). **Prerequisite:** the full Limited Flair Gacha plan set must be `Complete`, since banner content is defined in its `09-gacha-first-banner-content-and-help.md`. It sits in tier 12 because it consumes `11-pet-accessory-item-and-equip-api.md`.

## Problem Details

**File:** `client/src/components/pets/PetAvatar.tsx` (from `08-pets-page-and-care-ui.md`)

The shared avatar renders species art and reactions only; it has no accessory layer, so accessories would not appear on the pets page or companion page (`09-companion-page.md`).

**File:** `docs/tech-debt/limited-flair-gacha/09-gacha-first-banner-content-and-help.md`

Defines the first banner's item list and help copy, which today contains profile flair only. Pet accessories need entries, with art, rarity and odds from the gacha economy config.

## Impact

- Without the UI, owned accessories are invisible and cannot be used.
- Without banner entries, no accessory can be won and Goal 6 is not delivered.
- Showing accessories on one screen but not the other breaks the "same everywhere" expectation.

## Suggested Fix

1. Add an accessory layer to `PetAvatar` and an `AccessoryPicker` section on `client/src/pages/Pets.tsx` listing owned accessories with equip and unequip, using `petsApi`'s accessory call (add it to `client/src/services/api.ts`).
2. Show equipped accessories on the companion page.
3. Add pet-accessory items to the first banner definition using the item shape from `11-pet-accessory-item-and-equip-api.md`. Decision needed: OQ-10 (shared banner slots versus a separate pet section; this also affects the banner page layout) and art ownership (OQ-2).
4. Tests: owned-only accessories listed, equip calls the API and the avatar shows it, accessory persists when switching which pet is the companion, banner seed includes accessories and remains idempotent.

## Related Files

- `client/src/components/pets/PetAvatar.tsx`
- `client/src/pages/Pets.tsx`
- `client/src/pages/Companion.tsx`
- `client/src/services/api.ts`
- `docs/tech-debt/limited-flair-gacha/09-gacha-first-banner-content-and-help.md`
