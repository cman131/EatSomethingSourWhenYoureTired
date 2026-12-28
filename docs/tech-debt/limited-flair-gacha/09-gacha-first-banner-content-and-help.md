# Gacha First Banner Content and Help

## State

InProgress

## Summary

The feature is inert until a developer seeds a real banner with real items (PRD 4.6, OQ-G, dependency on new art in section 6), and members need to understand the new currency and pulls. This plan adds the first banner definition and the help-modal explanation, and runs the seeding path from `02-gacha-banner-model-and-resolution.md` and `05-gacha-api-routes.md`. It is last because it needs everything else working to verify end to end.

## Problem Details

**File:** `server/src/data/shopCatalog.js:1-90`

Content is defined as a checked-in data file seeded by an admin route (`server/src/routes/shop.js:271-313`). No banner or gacha-exclusive item definitions exist, and no art has been produced (PRD section 6: "none exist today").

**File:** `client/src/components/PointsHelpModal.tsx:46-49,112-119`

The points help modal explains each earning path and the weekly streak, built from `GET /api/points/config`. It says nothing about spending points on pulls or about tickets.

## Impact

- With no banner seeded, the page always shows the no-banner state and the feature does nothing for members.
- Members will not know pulls cost points or that duplicates become tickets.

## Suggested Fix

Decisions needed: OQ-5 (who produces the gacha-exclusive items and how many a banner needs before launch) and OQ-4 (banner length and cadence). Do not invent items or art; use the real names and flair values the owner supplies, and keep the definition easy to extend with the next banner. OQ-8 (pet accessories) is out of scope here.

1. Add `server/src/data/gachaBanners.js` with the first banner definition (name, window, items with category, rarity, name, description, flair value), validated by tests against `gachaConfig` rarities and the flair category list.
2. Add a test that the definition seeds cleanly through `seedBanners` and that a second seed changes nothing.
3. Add a short "Gacha pulls and tickets" section to `PointsHelpModal.tsx` sourced from the public gacha config so the cost shown is never hardcoded, with a test.
4. Document the manual launch steps in the plan's completion notes: run the admin seed route, then verify the banner page, a free pull, a paid pull, a duplicate, and a redemption on a staging database.

## Related Files

- `server/src/data/gachaBanners.js` (new)
- `server/src/utils/gachaBannerService.js`
- `server/src/routes/gacha.js`
- `client/src/components/PointsHelpModal.tsx`
- `client/src/components/__tests__/PointsHelpModal.test.tsx`
