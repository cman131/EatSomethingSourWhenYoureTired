# Pet Accessory Item and Equip API

## State

New

## Summary

Pet accessories must be a kind of gacha item that members own and can equip on any of their pets, staying with the member rather than a pet (PRD 4.10, S11, Goal 6, AC-30, AC-31). **Prerequisite:** the Limited Flair Gacha plans through `03-gacha-roll-and-grant-service.md` must be `Complete` (see `docs/tech-debt/limited-flair-gacha/README.md`). It sits in tier 11 after the core pet work so pets ship without waiting on the gacha.

## Problem Details

**File:** `server/src/models/ShopItem.js:11-13`

```js
category: { type: String, enum: FLAIR_CATEGORIES, required: true },
```

Every item has a profile-flair `category`. A pet accessory is not profile flair, and `User.equippedFlair` is built from `FLAIR_CATEGORIES` (`server/src/models/User.js:179-181`), so adding an accessory category there would add a profile slot. The gacha plan `01-gacha-item-type-and-shop-exclusion.md` adds the `gacha` acquisition type and rarity, which accessories reuse.

**File:** `server/src/utils/flairLoadoutService.js` and `equippedFlairAudit.js`

Existing equip and ownership auditing logic is built for profile flair slots and does not know about pets.

**File:** `server/src/models/Pet.js` (from `02-pet-model.md`)

`equippedAccessories` is reserved and unused. Because accessories belong to the member, equipping must check member ownership in `purchasedItems` and must not move or consume the item; the same accessory should be equippable on one pet at a time or many, per the decision below.

## Impact

- Reusing profile flair categories would leak accessories into profile slots.
- Without ownership checks, members could equip accessories they never won.
- Tying ownership to a pet would violate AC-31.

## Suggested Fix

1. Extend the gacha item model with a pet-accessory discriminator (for example an `itemKind` or accessory-only category) that is excluded from profile equip, flair loadouts and the flair audit.
2. Add `server/src/utils/petAccessoryService.js` with equip and unequip, verifying pet ownership and that the member owns the item, and storing it on `Pet.equippedAccessories` by item reference.
3. Add routes `PUT /api/pets/:petId/accessories` (in `server/src/routes/pets.js`) and include equipped accessories and owned accessories in the pet DTO.
4. Decision needed: OQ-10 (do accessories take banner slots from profile flair, or get a separate banner section) and whether one accessory can be on several pets at once.
5. Tests: equip requires ownership, unequip, accessory stays owned if a pet's companion status changes, accessory does not appear in profile equip or the flair audit, guests and non-owners refused.

## Related Files

- `server/src/models/ShopItem.js`
- `server/src/models/Pet.js`
- `server/src/models/User.js`
- `server/src/utils/petAccessoryService.js` (new)
- `server/src/routes/pets.js`
- `server/src/utils/flairLoadoutService.js`
- `server/src/utils/equippedFlairAudit.js`
- `docs/tech-debt/limited-flair-gacha/01-gacha-item-type-and-shop-exclusion.md`
