# Gacha Economy Config

## State

InProgress

## Summary

Rarity odds, the paid-pull cost, duplicate ticket amounts, and the ticket redemption cost are all undecided (OQ-1, OQ-2) and must be the same numbers the system rolls with and the banner page displays (PRD 4.7, AC-2, AC-16). This plan creates a single config module for them, mirroring how point amounts are already centralized, so the pull logic and the odds display can never drift. It sits in tier 01 because later plans (`03-gacha-roll-and-grant-service.md`, `04-gacha-free-and-paid-pull-service.md`, `04-gacha-ticket-redemption-service.md`, `05-gacha-api-routes.md`) read from it.

## Problem Details

**File:** `server/src/utils/pointsConfig.js:1-4`

The header states the pattern: "Single source of truth for point award amounts. Both the server (pointsService.js) and the client (via GET /api/points/config...) read from this file so the help modal can never drift out of sync with what actually gets paid." There is no equivalent for gacha values.

**File:** `server/src/routes/points.js:121-146`

`GET /api/points/config` exposes the amounts to the client so the client never hardcodes them. The gacha odds need the same treatment, but through the public banner route in `05-gacha-api-routes.md` because signed-out visitors must see odds (AC-26).

## Impact

- Hardcoding odds in both the roll code and the UI would make AC-16 ("odds used match odds shown") a matter of discipline instead of structure.
- The economy numbers are the highest-risk open decisions (OQ-1, OQ-6); keeping them in one file makes tuning a single reviewable change.

## Suggested Fix

Decisions needed before values are final (they do not block the structure): OQ-1 (paid pull cost, tickets per duplicate, tickets per redemption) and OQ-2 (rarity tiers and odds). Ship clearly named placeholder values with a comment pointing to those open questions; AC-15 allows a placeholder duplicate-ticket amount.

1. Add `server/src/utils/gachaConfig.js` exporting `RARITIES` (ordered), `RARITY_ODDS` (a map that sums to 1), `PAID_PULL_COST`, `DUPLICATE_TICKETS_BY_RARITY`, and `TICKET_REDEMPTION_COST_BY_RARITY`. State in a comment that there is no separate pity guarantee because ticket redemption is the guarantee (OQ-D).
2. Add a `getPublicGachaConfig()` function returning only the display-safe subset (rarities, odds, costs) for the banner route to embed.
3. Tests in `server/src/utils/gachaConfig.test.js`: odds sum to 1 within floating-point tolerance; every rarity has a duplicate-ticket amount and a redemption cost; every cost is a positive integer; `getPublicGachaConfig` exposes no field not intended for clients.

## Related Files

- `server/src/utils/gachaConfig.js` (new)
- `server/src/utils/gachaConfig.test.js` (new)
- `server/src/utils/pointsConfig.js` (pattern reference only)
