# Gacha First Banner Content and Help

## State

Complete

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

## Completion Notes

Decision (OQ-5 / OQ-4): the owner chose "placeholder structure only". No real items, art, window or cadence exist yet, so `server/src/data/gachaBanners.js` holds a single clearly marked `PLACEHOLDER Banner` with `isActive: false`. It cannot go live by accident, and a test fails if any banner or item containing "PLACEHOLDER" is active.

What shipped:

- `server/src/data/gachaBanners.js`: `GACHA_BANNERS`, extended by appending an entry. `gachaBanners.test.js` checks fields, categories against `FLAIR_CATEGORIES`, rarities against `gachaConfig`, unique names and values, every rarity present per banner, no overlapping active windows, and that the list seeds cleanly through `seedBanners` with a no-op second seed.
- `PointsHelpModal.tsx`: a "Gacha pulls and tickets" section built from the public gacha config (via `gachaApi.getBanner`), covering the free daily pull, paid-pull cost, duplicate tickets and redemption cost. It is omitted while loading or on error so it never blocks the points help.

Manual launch steps (still to do, once real content exists):

1. Replace the placeholder entry in `gachaBanners.js` with the real banner: real name, window, and items (category, rarity, name, description, flair value, plus any new CSS for the art). Remove the `PLACEHOLDER` wording and set `isActive: true`. Run the server and client tests.
2. On a staging database, seed as an admin: `POST /api/gacha/admin/seed` with body `{ "banners": [...] }`. Generate the body with `node -e "console.log(JSON.stringify({ banners: require('./src/data/gachaBanners').GACHA_BANNERS }))"` from `server/`. Run it twice and confirm the second run changes nothing.
3. On staging, verify: the banner page shows the banner and its items by rarity; a free pull; a paid pull (with the confirmation); a duplicate pull granting tickets; and a ticket redemption. Also check the points help modal shows the right numbers.
4. Repeat the seed against production. Re-seeding a live banner changes its item pool and therefore its odds, so only do it between banners or deliberately.

Update: the real first banner, "Winter Lanterns" (4 Jan to 18 Jan 2027, midnight America/New_York), replaced the placeholder. It has 8 items: 3 common, 3 rare and 2 epic, with the epic border and backdrop styled in `flair.css`. Items are registered in `flairUtils.ts`, and `gachaBannerFlair.test.ts` checks that every live banner item is registered and styled. Launch steps 2 to 4 above still apply: seed staging twice, verify the flows, then seed production before 4 Jan 2027.
