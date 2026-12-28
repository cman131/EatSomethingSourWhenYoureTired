# Gacha Collection Markers

## State

InProgress

## Summary

Gacha-exclusive items appear in the member's flair collection, equip like other flair, and are marked as gacha-exclusive with the banner they came from (PRD 4.6; AC-14, AC-22). Owned items already flow through the shop inventory; what is missing is the marker. This plan adds it in the existing collection UI. It depends on `06-gacha-client-api-layer.md` for the `source` type and shares no files with `07-gacha-banner-page.md`.

## Problem Details

**File:** `client/src/pages/Shop.tsx:135-179`

The page builds `ownedItems` from the inventory and splits them into `earnedItems` (`acquisition === 'earned'`, line 178) and `retiredItems` (non-earned items missing from the catalog, line 179). A `gacha` item is not in the catalog (`01-gacha-item-type-and-shop-exclusion.md` removes it from the shop list), so it would fall into `retiredItems` and be labelled as a retired shop item, which is wrong.

**File:** `client/src/pages/Shop.tsx:36-100`

`FlairItemCard` renders owned/equipped state with no way to show an item's origin.

**File:** `server/src/routes/shop.js:57-74`

The inventory endpoint already returns `purchasedItems` including each entry's `source`, and returns retired items so owners can still equip them (AC-22). No server change is needed.

## Impact

- Gacha items would be shown under "retired" with a misleading label, hiding that they are limited-time exclusives.
- Members cannot tell which banner an item came from (PRD 4.6).

## Suggested Fix

1. In `Shop.tsx`, partition owned items into earned, gacha (`acquisition === 'gacha'`), and retired shop items so gacha items get their own labelled group.
2. Show a gacha-exclusive badge and the source banner name (from the owned entry's `source.label`) on those cards. Equip and unequip must behave exactly like other flair, including when the banner has ended.
3. Tests in `client/src/pages/__tests__/Shop.test.tsx`: an owned gacha item shows the badge and banner name and is not listed as retired; an expired-banner gacha item can still be equipped; gacha items never show a Buy button.

## Related Files

- `client/src/pages/Shop.tsx`
- `client/src/pages/__tests__/Shop.test.tsx`
- `client/src/components/shop/FlairItemPreview.tsx`
- `client/src/services/api.ts` (types from `06-gacha-client-api-layer.md`)
