# Gacha Client API Layer

## State

InProgress

## Summary

The client talks to the backend only through `client/src/services/api.ts` (`.claude/rules/context.md`). The gacha UI plans in tiers 07 and 08 need typed access to the routes from `05-gacha-api-routes.md`, and owned items need to expose where they came from. This plan adds those types and the `gachaApi` object in one place so the page and component plans do not each edit `api.ts`, which keeps them tie-safe. It depends on the routes in tier 05.

## Problem Details

**File:** `client/src/services/api.ts:878-931`

`shopApi` is the established shape: a plain object of async functions wrapping `apiRequest<ApiResponse<T>>` with the path and body. There is no `gachaApi` and no gacha types.

**File:** `client/src/services/api.ts:814-827` and `851-854`

`ShopItem` has `acquisition?: 'shop' | 'earned'` and no `rarity`; `PurchasedItem` is `{ item, purchasedAt }` with no `source`. The server already stores and returns `source` for earned items (`server/src/models/User.js:173-177`, and `shop.js:62-67` returns whole `purchasedItems`), but the client type drops it, so the "gacha-exclusive, from banner X" marker in `07-gacha-collection-markers.md` cannot type-check.

**File:** `client/src/services/api.ts:38`

`isGuest?: boolean` is on the user type, which is how pages decide a guest cannot pull.

## Impact

- Without shared types each UI plan would declare its own shapes, risking drift from the server DTOs.
- Concurrent edits to `api.ts` from several UI plans would conflict, which is why this is a single plan.

## Suggested Fix

1. Extend `ShopItem` with `'gacha'` in `acquisition` and an optional `rarity`; add an optional `source` (`kind`, `refId`, `label`) to `PurchasedItem`.
2. Add types for the banner payload (banner, items grouped by rarity, public config, balances, `freePullAvailable`, `nextFreePullAt`, next banner start), the pull result (`item`, `rarity`, `isDuplicate`, `ticketsGranted`), and claim-count rows.
3. Add `gachaApi` with `getBanner`, `claimFreePull`, `buyPull`, `redeem(itemId)`, `getClaimCounts(range)`, following `shopApi`. `getBanner` must work without a token; do not add any redirect-on-401 behavior (see project memory on page-driven auth).
4. Tests in `client/src/services/__tests__/`: each method calls the expected path, method, and body; a failed response surfaces the server message.

## Related Files

- `client/src/services/api.ts`
- `client/src/services/__tests__/`
