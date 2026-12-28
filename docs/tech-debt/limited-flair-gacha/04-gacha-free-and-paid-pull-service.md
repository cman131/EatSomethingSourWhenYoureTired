# Gacha Free and Paid Pull Service

## State

InProgress

## Summary

Members claim one free pull per club day and may spend points on extra pulls (PRD 4.2, 4.3, S1, S3; AC-5 to AC-12). Both flows must be safe against double-clicks, concurrent devices, and failed pulls, and a paid pull must debit points and write a ledger row so reconciliation stays clean. This plan composes the roll-and-grant service from `03-gacha-roll-and-grant-service.md` with the pull log from `02-gacha-pull-log-model.md`, the club day from `01-club-day-helper.md`, and the cost config. It shares no files with `04-gacha-ticket-redemption-service.md`.

## Problem Details

**File:** `server/src/utils/shopService.js:10-50`

`debitAndGrantItem` debits with a `pointsBalance >= cost` guard in the same update that grants, and `recordPurchaseInLedger` writes the ledger row afterward, logging (not failing) if the insert errors. The gacha cannot copy that last part unchanged: a pull is not complete until its result is stored, and AC-11 requires that a failed pull costs nothing.

**File:** `server/src/utils/pointsService.js:59-66`

`spendPoints` reads the balance, writes the ledger row, then decrements, with no guard on the decrement and `shop_purchase` hard-coded. It is not safe to reuse for concurrent paid pulls and cannot record the `gacha_pull` type.

**File:** `server/src/utils/pointsLedger.js:23-34`

`recordAward` shows the ledger-then-balance ordering with cleanup on failure ("an error leaves the ledger and pointsBalance in agreement"). The spend path needs the mirror image: debit first with a guard, then undo the debit if the grant or log write fails.

## Impact

- A free pull claimed twice (double-click, two devices) would break AC-8 and inflate claim counts.
- A paid pull that charges and then fails to grant would cost points for nothing, violating AC-11.
- A spend without a ledger row would show as drift in `server/src/utils/pointsReconciliation.js`.

## Suggested Fix

Decision needed (OQ-1): the paid pull cost comes from `PAID_PULL_COST` in `01-gacha-economy-config.md`; this plan must not hardcode it.

1. Add `server/src/utils/gachaPullService.js` with `claimFreePull(userId, now)`. Resolve the current banner (none: return a `NoBanner` failure), compute `claimDay` with `getClubDayKey`, insert the `GachaPull` first (the unique index rejects a same-day repeat as `AlreadyClaimed`), then roll and grant. If the grant fails after the insert, delete the log row so the member can retry.
2. Add `buyPull(userId, now)`: guard-debit `pointsBalance` by the cost in one conditional update, write the `gacha_pull` ledger row (`amount: -cost`, `metadata.bannerId`, `metadata.itemId`), roll and grant, and write the `GachaPull`. On any failure after the debit, restore the points and remove the partial rows. Return an `InsufficientBalance` failure that includes how many more points are needed (AC-10).
3. Both functions return `{ item, rarity, isDuplicate, ticketsGranted, nextFreePullAt }` or a typed failure, in the style of `PurchaseFailure` in `shopService.js:4-8`. Reject guests.
4. Tests in `server/src/utils/gachaPullService.test.js`: free pull succeeds once per day and the second attempt returns `AlreadyClaimed` without a second grant; concurrent claims yield one success; an unclaimed pull is not carried over (a claim on day N+1 is independent); paid pull debits the exact cost and writes one ledger row; insufficient balance changes nothing and reports the shortfall; a forced grant failure restores points and leaves no log row; the ledger sum equals the balance afterward.

## Related Files

- `server/src/utils/gachaPullService.js` (new)
- `server/src/utils/gachaPullService.test.js` (new)
- `server/src/utils/gachaService.js`
- `server/src/utils/gachaBannerService.js`
- `server/src/utils/gachaConfig.js`
- `server/src/utils/clubDay.js`
- `server/src/models/GachaPull.js`
- `server/src/models/PointTransaction.js`
- `server/src/utils/shopService.js` (pattern reference)
