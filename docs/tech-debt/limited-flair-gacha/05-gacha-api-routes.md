# Gacha API Routes

## State

InProgress

## Summary

Exposes the gacha services over HTTP and defines who can do what (PRD section 5; AC-1 to AC-4, AC-26, AC-27). The banner view must work for signed-out visitors and guests, while pulls, redemption, and claim counts require a signed-in non-guest or an admin. Today every shop route is behind a mount-level auth check, so this needs its own mount that is open for reads and authenticated per route. It depends on the services from tiers 03 and 04.

## Problem Details

**File:** `server/src/server.js:84-93`

```js
app.use('/api/tournaments', tournamentRoutes);
...
app.use('/api/shop', authenticateToken, shopRoutes);
```

Auth is applied per mount. Tournaments are mounted without `authenticateToken` so guests and signed-out visitors can read; the shop is mounted with it. Putting gacha under the shop mount would make the banner page 401 for visitors, which is exactly the guest-page failure recorded in project memory (guest pages must not call auth-required endpoints unconditionally).

**File:** `server/src/middleware/auth.js:75-92`

`optionalAuth` already exists: it attaches `req.user` when a valid token is present and otherwise continues. It is the right middleware for the read-only banner endpoint so the response can include the caller's balances when signed in.

**File:** `server/src/routes/points.js:14-19` and `121-146`

`requireAdmin` (a 403 for non-admins) and the `GET /config` route show the in-repo admin gate and config-exposure patterns to reuse. `server/src/routes/shop.js:271-278` shows the admin-only idempotent seed route to mirror for banners.

## Impact

- Mounting under the shop would block AC-26 (signed-out visitors and guests viewing the banner and odds).
- Missing guest checks on pulls would let guests accumulate items and tickets, contradicting OQ-L and AC-26.
- Missing admin gating would expose claim counts to every member (AC-27).

## Suggested Fix

1. Add `server/src/routes/gacha.js` and mount it at `/api/gacha` in `server.js` without a mount-level `authenticateToken`.
2. `GET /banner` (with `optionalAuth`): returns the current banner (name, dates, time remaining, items grouped by rarity), the public config subset from `getPublicGachaConfig()`, the next banner's start when none is running, and, only for a signed-in non-guest, `pointsBalance`, `ticketBalance`, `freePullAvailable`, and `nextFreePullAt`. When no banner is running, omit the pull options (AC-3).
3. `POST /pull/free`, `POST /pull/paid`, `POST /redeem` (body `{ itemId }`, validated with the existing mongo-id body validator): apply `authenticateToken` per route, reject guests with 403, and map service failures to status codes and messages (`AlreadyClaimed`, `InsufficientBalance` with the shortfall, `AlreadyOwned`, `NoBanner`) through a response table like `PURCHASE_FAILURE_RESPONSES` in `shop.js:31-35`. Responses use DTO-shaped objects, not raw models.
4. `GET /admin/claims` (`authenticateToken` plus admin check): returns `getClaimCounts` for a validated date range. `POST /admin/seed`: admin-only, calls `seedBanners`.
5. Tests in `server/src/routes/gacha.test.js` following `shop.test.js` (real test DB via `MONGO_URI`, an Express app built with the router): anonymous and guest requests can read the banner but get 401/403 on pulls and redemption; a signed-in member gets balances and `freePullAvailable`; each failure maps to its status; non-admin gets 403 on admin routes; the response never includes another user's data.

## Related Files

- `server/src/routes/gacha.js` (new)
- `server/src/routes/gacha.test.js` (new)
- `server/src/server.js`
- `server/src/middleware/auth.js`
- `server/src/middleware/validation.js`
- `server/src/utils/gachaPullService.js`
- `server/src/utils/gachaRedemptionService.js`
- `server/src/utils/gachaBannerService.js`
- `server/src/utils/gachaStatsService.js`
- `server/src/utils/gachaConfig.js`
