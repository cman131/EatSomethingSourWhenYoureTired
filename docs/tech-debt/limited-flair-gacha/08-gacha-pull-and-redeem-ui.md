# Gacha Pull and Redeem UI

## State

InProgress

## Summary

Adds the actions to the banner page: claim the free pull, buy extra pulls with points after confirming the cost, reveal the result including duplicate tickets, and redeem tickets for a chosen item (PRD 4.2 to 4.5, S1 to S5; AC-5, AC-6, AC-9, AC-10, AC-13, AC-15, AC-17 to AC-20). It builds on the read-only page from `07-gacha-banner-page.md`. It shares no files with `08-gacha-admin-claim-stats-page.md`.

## Problem Details

**File:** `client/src/components/shop/PurchaseConfirmDialog.tsx:1-40`

The existing confirm dialog is tied to a `ShopItem` purchase (props `item`, `pointsBalance`, `isPurchasing`; copy "Buy this item? Purchases are permanent"). A paid pull has no chosen item, and the PRD requires showing the cost and the balance after the pull before confirming (PRD 4.3, AC-9). The dialog can be a pattern reference, but its props and copy do not fit.

**File:** `client/src/pages/Shop.tsx:25` and `client/src/hooks/useApi.ts:130`

`PURCHASE_FAILED_MESSAGE` and the `useMutation` hook show the established error-handling and mutation pattern, including showing a failure and letting the member retry (AC-11).

**File:** `client/src/pages/Gacha.tsx` (from `07-gacha-banner-page.md`)

Currently read-only; no controls, result view, or redeem list.

## Impact

- Without a cost confirmation a member could spend points unintentionally (AC-9).
- A double-click on a pull button could fire two requests; the server is safe (`04-gacha-free-and-paid-pull-service.md`), but the UI should not present two results.
- A missing duplicate message leaves the member thinking nothing happened (AC-15).

## Suggested Fix

Decision needed (OQ-7): what to show when a member already owns every item on the banner and keeps earning tickets. The redeem list should disable owned items with the reason (AC-20); pick the message for the all-owned case.

1. Add components under `client/src/components/gacha/`: `PullConfirmDialog` (cost, current balance, balance after), `PullResult` (item, rarity, new-item or "duplicate: +N tickets"), and `TicketRedeemList` (banner items with cost, owned items disabled with the reason).
2. Wire the free pull button (disabled with a renewal countdown once claimed, AC-6), the paid pull button (disabled with "N more points needed" when unaffordable, AC-10), and redeem into `Gacha.tsx`. Disable controls while a request is in flight and show only one result per request.
3. On a failed request show the server message, leave balances unchanged, and allow a retry (AC-11). Refresh balances after every success.
4. Tests: free pull flow reveals a result and then shows the renewal state; paid pull requires confirming and shows cost and balance-after; unaffordable state shows the shortfall; duplicate result shows tickets granted; redeem list disables owned items with a reason; a failed pull shows an error and can be retried; controls are disabled in flight.

## Related Files

- `client/src/pages/Gacha.tsx`
- `client/src/pages/__tests__/Gacha.test.tsx`
- `client/src/components/gacha/PullConfirmDialog.tsx` (new)
- `client/src/components/gacha/PullResult.tsx` (new)
- `client/src/components/gacha/TicketRedeemList.tsx` (new)
- `client/src/components/shop/PurchaseConfirmDialog.tsx` (pattern reference)
- `client/src/hooks/useApi.ts`
