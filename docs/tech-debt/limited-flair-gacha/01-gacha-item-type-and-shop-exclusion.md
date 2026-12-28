# Gacha Item Type and Shop Exclusion

## State

InProgress

## Summary

Gacha-exclusive flair needs its own kind of `ShopItem` that is never sold in the regular shop (PRD 4.6, AC-23) and keeps working for owners after its banner ends (AC-22). Today an item is either `shop` or `earned`; a new `gacha` acquisition type must be excluded from the shop list, the purchase route, and the catalog seed, and must carry a rarity so banners can group items (AC-1). It sits in tier 01 because the banner model (`02-gacha-banner-model-and-resolution.md`) and the grant service (`03-gacha-roll-and-grant-service.md`) build on it.

## Problem Details

**File:** `server/src/models/ShopItem.js:15-16`

```js
// 'earned' items are granted for achievements and are never purchasable.
acquisition: { type: String, enum: ['shop', 'earned'], default: 'shop' },
```

There is no `gacha` value and no `rarity` field.

**File:** `server/src/utils/shopService.js:59-73`

`isPurchasable` and `purchasableItemsFilter` exclude only `acquisition: 'earned'` (lines 60 and 67). A `gacha` item would currently be listed in `GET /api/shop` (`server/src/routes/shop.js:38-52`) and be buyable with points through `POST /api/shop/purchase` (`shop.js:77-96`), bypassing the gacha entirely.

**File:** `server/src/routes/shop.js:282-290`

The seed route deactivates every non-earned item missing from the catalog (`acquisition: { $ne: 'earned' }`, line 283) and upserts by name with the same filter (line 290). Gacha rows are not in `SHOP_CATALOG`, so an admin running the seed would silently set `isActive: false` on every gacha item.

## Impact

- Gacha items could be bought directly in the shop, defeating the limited-availability premise.
- A routine shop re-seed would retire all gacha items, and the equip route's inventory behavior would then treat them as retired.
- Without a rarity field the banner page cannot group items by rarity.

## Suggested Fix

1. Add `'gacha'` to the `acquisition` enum and a `rarity` field (validated against `RARITIES` from `01-gacha-economy-config.md`, so it is absent on non-gacha items) in `ShopItem.js`.
2. Make `isPurchasable` and `purchasableItemsFilter` exclude every acquisition other than `shop`, rather than naming `earned`, so future types are safe by default. Keep legacy rows without an `acquisition` field counting as `shop`.
3. Change the seed route's two `acquisition: { $ne: 'earned' }` filters to match only shop items (including legacy rows with no field).
4. Confirm owners can still equip a retired or expired gacha item through `GET /api/shop/inventory` and `POST /api/shop/equip` (`shop.js:57-74`, `99-137`); the existing "owners keep retired items" behavior should cover it, so add a test rather than new code.
5. Tests in `server/src/routes/shop.test.js` and `server/src/utils/shopService.test.js`: a gacha item is absent from the shop list, rejected by purchase with 404, and untouched by seed; legacy items without `acquisition` are still purchasable; an owned expired gacha item can be equipped.

## Related Files

- `server/src/models/ShopItem.js`
- `server/src/utils/shopService.js`
- `server/src/routes/shop.js`
- `server/src/routes/shop.test.js`
- `server/src/models/ShopItem.test.js`
- `server/src/utils/gachaConfig.js` (from `01-gacha-economy-config.md`)
