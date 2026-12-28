# Gacha Ticket Redemption Service

## State

InProgress

## Summary

Tickets let a member choose any unowned item on the current banner, which is the guarantee behind the odds (PRD 4.5, S5, OQ-D; AC-17 to AC-20). Redemption must atomically spend tickets and grant the item, refuse items the member already owns, and refuse anything outside the current banner (AC-21). This plan adds that service on top of the grant logic from `03-gacha-roll-and-grant-service.md`. It shares no files with `04-gacha-free-and-paid-pull-service.md`.

## Problem Details

**File:** `server/src/utils/shopService.js:10-25`

`debitAndGrantItem` is the model to follow: one conditional `findOneAndUpdate` that checks the balance guard and `'purchasedItems.item': { $ne: item._id }` while debiting and pushing ownership, so concurrent requests cannot overspend or double-buy. Redemption is the same shape with `ticketBalance` as the currency.

**File:** `server/src/utils/shopService.js:28-35`

`diagnosePurchaseFailure` runs only after a guarded update matched nothing and reports which guard failed (owned vs insufficient). Redemption needs the same distinction because AC-20 requires telling the member why an owned item cannot be chosen, and AC-18 requires refusing over-spend.

**File:** `server/src/utils/gachaBannerService.js` (from `02-gacha-banner-model-and-resolution.md`)

`getCurrentBanner(now)` defines which items are eligible; an item on an ended or future banner must be rejected (AC-21).

## Impact

- Without the owned-item guard, a member could burn tickets on a duplicate and receive nothing.
- Without an atomic debit, two concurrent redemptions could spend the same tickets twice.
- Without the current-banner check, tickets could buy items from ended banners, defeating limited availability.

## Suggested Fix

Decision needed (OQ-6, with OQ-1 for the cost): whether the ticket price or a ticket cap must change so a free daily pull plus carried-over tickets cannot complete banners too easily. The cost comes from `TICKET_REDEMPTION_COST_BY_RARITY` in `01-gacha-economy-config.md`; any cap would also live in that file.

1. Add `server/src/utils/gachaRedemptionService.js` with `redeemItem(userId, itemId, now)`. Resolve the current banner and verify the item is on it; otherwise return `ItemNotAvailable`.
2. Perform one conditional update: `ticketBalance >= cost` and not already owning the item, decrementing tickets and pushing ownership with `source: { kind: 'gacha', refId: banner._id, label: banner.name }`.
3. On a miss, diagnose with a follow-up read and return `AlreadyOwned` or `InsufficientTickets` (include the shortfall), mirroring `shopService.js:28-35`. Reject guests.
4. Record a `GachaPull` row with `source: 'ticket'` and `ticketsSpent`.
5. Tests in `server/src/utils/gachaRedemptionService.test.js`: redeeming an unowned banner item spends exactly the cost and grants it; an owned item returns `AlreadyOwned` and spends nothing; insufficient tickets spends nothing; an item on an ended or other banner is rejected; two concurrent redemptions with tickets for one result in one grant; unspent tickets carry over untouched when a new banner starts.

## Related Files

- `server/src/utils/gachaRedemptionService.js` (new)
- `server/src/utils/gachaRedemptionService.test.js` (new)
- `server/src/utils/gachaService.js`
- `server/src/utils/gachaBannerService.js`
- `server/src/utils/gachaConfig.js`
- `server/src/models/GachaPull.js`
- `server/src/utils/shopService.js` (pattern reference)
