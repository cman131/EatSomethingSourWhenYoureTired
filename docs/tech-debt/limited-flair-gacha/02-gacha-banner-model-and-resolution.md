# Gacha Banner Model and Resolution

## State

InProgress

## Summary

A banner is a named, dated set of gacha-exclusive items that a developer seeds ahead of time (PRD 4.1, 4.6, OQ-G; AC-1, AC-3, AC-21). Nothing models banners today. This plan adds the `GachaBanner` model, a way to resolve "the banner running right now", and an idempotent seeding utility that the admin seed route in `05-gacha-api-routes.md` and the first-banner content in `09-gacha-first-banner-content-and-help.md` will call. It builds on `01-gacha-item-type-and-shop-exclusion.md` because banners reference `gacha` items, and shares no files with `02-gacha-pull-log-model.md`.

## Problem Details

**File:** `server/src/models/ShopItem.js:17-19`

Availability windows live on individual items (`availableFrom`/`availableUntil`), which fits shop items but not a banner: all items on a banner open and close together, and the page needs the banner's own name and dates (AC-1). There is no banner collection.

**File:** `server/src/routes/shop.js:271-313` and `server/src/data/shopCatalog.js`

The existing pattern for developer-controlled content is a checked-in data file plus an idempotent admin-only seed route that upserts by name. Banners should follow it rather than add an admin screen (non-goal 5).

**File:** `server/src/utils/shopService.js:52-56`

`isWithinWindow` shows the established open/closed rule (`from <= now`, `until > now`). The banner window must use the same boundary semantics so item and banner never disagree at the end instant (AC-21).

## Impact

- Without a banner model the page cannot show a name, dates, or time remaining, and "no banner running" (AC-3) has no source of truth.
- Without idempotent seeding, re-running setup would duplicate banners or reset items.

## Suggested Fix

Decision needed (OQ-4): banner length and cadence. The model must not assume a fixed length; it only stores `startsAt` and `endsAt`.

1. Add `server/src/models/GachaBanner.js` with `name`, `startsAt`, `endsAt`, `items` (array of `ShopItem` ids, all `acquisition: 'gacha'`), and `isActive`, plus a unique index on `name` for idempotent seeding. Validate `endsAt > startsAt`.
2. Add `server/src/utils/gachaBannerService.js` with `getCurrentBanner(now)` (active banner whose window contains `now`, items populated and grouped by rarity), `getNextBanner(now)` (earliest future start, for the "next one starts" message), and `seedBanners(definitions)` which upserts banners and their gacha items by stable key, never deactivating owned items.
3. Overlapping banners are a data error: `seedBanners` should reject overlapping windows rather than pick one silently.
4. Tests: current banner resolves inside its window and not before the start or at the end instant; no banner returns null and `getNextBanner` returns the next one; seeding twice is a no-op; overlapping windows are rejected; items are grouped by rarity in config order.

## Related Files

- `server/src/models/GachaBanner.js` (new)
- `server/src/utils/gachaBannerService.js` (new)
- `server/src/utils/gachaBannerService.test.js` (new)
- `server/src/models/ShopItem.js`
- `server/src/utils/shopService.js` (boundary semantics reference)
- `server/src/data/shopCatalog.js` (pattern reference)
