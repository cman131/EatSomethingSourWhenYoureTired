# Pet Economy Config

## State

InProgress

## Summary

Every number in the pet feature (species and prices, feed and medicine cost, hungry/sad/ill thresholds, stat list, weekly gain, pet cap) must live in one config file so the server, the client and the tests cannot drift apart. This covers the PRD's pricing, species, stat and timing items (PRD 4.1, 4.4, 4.7, OQ-1, OQ-2, OQ-3, OQ-4, OQ-7) and the "single source of truth" rule in `.claude/rules/rules.md`. It sits in tier 01 because the pet model, the derivation logic and the shop all read from it.

## Problem Details

**File:** `server/src/utils/pointsConfig.js:1-3`

```js
// Single source of truth for point award amounts. Both the server (pointsService.js) and the
// client (via GET /api/points/config, see routes/points.js) read from this file ...
```

This is the existing pattern for economy numbers. There is no equivalent for pets: no species catalog, no prices, no condition thresholds, no stat definitions. Without one, the thresholds in AC-14 and the prices in AC-1/AC-2/AC-9 would end up hard-coded in several places.

**File:** `server/src/data/shopCatalog.js`

The flair catalog is a plain data module. Species are a similar small fixed catalog, but they are not `ShopItem` rows (a pet is bought many times; a `ShopItem` is owned once, see `server/src/utils/shopService.js:15`).

## Impact

- Thresholds duplicated between the server derivation and the client display would make a pet's condition differ between screens, breaking AC-18.
- Prices hard-coded in routes make the economy hard to tune (OQ-1).
- Tests need one place to import values so they do not hard-code magic numbers.

## Suggested Fix

1. Add `server/src/utils/petConfig.js`, exporting frozen constants: `PET_SPECIES` (id, display name, price), `PET_FEED_COST`, `PET_MEDICINE_COST`, `HUNGRY_AFTER_MS`, `SAD_AFTER_MS`, `ILL_AFTER_MS`, `PET_STATS` (stat ids and labels), `DAILY_TRAINING_PROGRESS`, `MAX_PETS_PER_MEMBER` (or `null` for no cap), `PET_NAME_MAX_LENGTH`.
2. Expose the client-safe subset through a read-only endpoint added in `05-pet-api-routes.md`, following how `server/src/routes/points.js` serves `pointsConfig`.
3. Decision needed: OQ-1 (prices and size of the points sink), OQ-2 (species list at launch and art ownership), OQ-3 (pet cap), OQ-4 (stat list, gain per week, maximum), OQ-7 (exact day counts for hungry, sad, ill). Use clearly marked placeholder values until Product answers, and note the PRD's "about a day / four to five days / about eight days" as the starting point.
4. Tests: a config test asserting thresholds are strictly increasing (hungry < sad < ill), prices are positive integers, species ids are unique, and every stat id has a label.

## Related Files

- `server/src/utils/pointsConfig.js`
- `server/src/routes/points.js`
- `server/src/data/shopCatalog.js`
- `plans/mahjong-pet-companions/prd.md`
