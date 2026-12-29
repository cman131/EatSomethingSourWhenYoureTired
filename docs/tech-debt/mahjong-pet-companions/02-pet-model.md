# Pet Model

## State

InProgress

## Summary

Members need to own several named pets, each with its own feeding time, illness state, stats, weekly training focus and equipped accessories (PRD 4.1, 4.9, S1, S10, AC-4, AC-5, AC-29, AC-31). No pet storage exists. This plan adds the `Pet` model and the member's chosen companion pet, storing only raw timestamps so condition can be derived on read (OQ-8). It sits in tier 02 because it needs the config from `01-pet-economy-config.md` and the ledger `petId` key from `01-pet-ledger-types.md`.

## Problem Details

**File:** `server/src/models/User.js:154-178`

`User` holds `pointsBalance`, `purchasedItems` and `equippedFlair`, and nothing for pets. Pets are many-per-member and separately named, so they do not fit `purchasedItems` (one entry per `ShopItem`, enforced by the `'purchasedItems.item': { $ne: item._id }` guard in `server/src/utils/shopService.js:15`).

**File:** `server/src/models/ShopItem.js:4-27`

Shows the model style to follow. There is no `Pet` model in `server/src/models/`.

**File:** `server/src/utils/weekWindow.js:5-21`

Weeks are Monday to Monday UTC and computed from the clock only, with no stored rollover. Training state should store the week it applies to and rely on this helper.

## Impact

- Without a model, no pet feature can be built.
- Storing a mutable "condition" field would require a background job to age pets, which the project does not have (`.claude/rules/context.md`: no background jobs or queues).
- Without a stored companion choice, the companion page cannot remember which pet to show (AC-29).

## Suggested Fix

1. Add `server/src/models/Pet.js` with: `owner` (indexed), `species` (validated against `PET_SPECIES` ids), `name` (trimmed, max length from config), `lastFedAt`, `lastCuredAt`, `adoptedAt`, `stats` (one numeric field per `PET_STATS` id, default 0), `training` (`weekStart`, `focus`, `progress`, `settledThrough`) and `equippedAccessories` (reserved, filled by `11-pet-accessory-item-and-equip-api.md`).
2. Add `User.companionPet` (ObjectId ref `Pet`, default null) in `server/src/models/User.js`.
3. Index `{ owner: 1, createdAt: 1 }`. Do not add any pet delete path (AC-17).
4. Tests in `server/src/models/Pet.test.js`: required fields, name length, invalid species rejected, stats default to zero.

## Related Files

- `server/src/models/Pet.js` (new)
- `server/src/models/User.js`
- `server/src/models/ShopItem.js`
- `server/src/utils/weekWindow.js`
- `server/src/utils/petConfig.js`
