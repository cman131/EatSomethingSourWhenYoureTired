# Gacha Roll and Grant Service

## State

InProgress

## Summary

The core of the feature: choosing which item a pull yields from the published odds, then granting the item or, for a duplicate, tickets (PRD 4.4, S4; AC-13, AC-14, AC-15, AC-16). The grant must be atomic so concurrent pulls cannot double-grant an item or lose tickets. This plan builds the shared roll-and-grant service used by free, paid, and ticket flows in tier 04. It depends on the config, item type, and user fields from tier 01 and the banner model from tier 02.

## Problem Details

**File:** `server/src/utils/flairGrantService.js:49-56`

```js
function addOwnership(userId, item, source) {
  return User.findOneAndUpdate(
    { _id: userId, isGuest: { $ne: true }, 'purchasedItems.item': { $ne: item._id } },
    { $push: { purchasedItems: { item: item._id, source } } },
    ...
```

This is the existing conditional-update grant: a repeat grant matches nothing and is a no-op, and guests are excluded. It does not tell the caller whether the item was newly granted, and it never grants anything else on a repeat. The gacha needs to distinguish "new item" from "already owned" and give tickets in the second case.

**File:** `server/src/utils/shopService.js:10-25`

`debitAndGrantItem` shows the atomic single-update pattern ("concurrent requests cannot overspend the balance or buy the same item twice"). The gacha grant must preserve that property for both outcomes.

**File:** `server/src/utils/gachaConfig.js` (from `01-gacha-economy-config.md`)

Odds and duplicate-ticket amounts come from here; the roll must use exactly these values (AC-16).

## Impact

- A non-atomic grant lets two simultaneous pulls both hand out the same item or double-credit tickets.
- A roll that does not read the shared odds config lets displayed and actual odds diverge (AC-16).
- Duplicates that silently grant nothing would break the "bad luck still moves me forward" promise (S4).

## Suggested Fix

1. Add `server/src/utils/gachaService.js` with `rollPull(banner, rng = Math.random)` that picks a rarity by `RARITY_ODDS` then a uniformly random item of that rarity on the banner. Inject the RNG so tests are deterministic. If a rarity has no items on the banner, reroll within the remaining rarities proportionally rather than erroring.
2. Add `grantPullResult(userId, banner, item)` that tries the conditional ownership push (recording `source: { kind: 'gacha', refId: banner._id, label: banner.name }`); if it matched nothing because the item is owned, increments `ticketBalance` by `DUPLICATE_TICKETS_BY_RARITY[rarity]` instead. Return `{ item, rarity, isDuplicate, ticketsGranted }`. Reject guests (no grant, no tickets).
3. Export a `grantItemOrTickets` function that the ticket redemption service in `04-gacha-ticket-redemption-service.md` can reuse for the new-item case.
4. Tests in `server/src/utils/gachaService.test.js`: with a stubbed RNG each rarity band maps to the expected item; empirical distribution over many seeded rolls is within tolerance of `RARITY_ODDS`; a new item is added and equippable; a duplicate grants the configured tickets and no second copy; two concurrent grants of one item yield exactly one ownership and one ticket grant; guests receive nothing.

## Related Files

- `server/src/utils/gachaService.js` (new)
- `server/src/utils/gachaService.test.js` (new)
- `server/src/utils/flairGrantService.js` (pattern reference)
- `server/src/utils/shopService.js` (pattern reference)
- `server/src/utils/gachaConfig.js`
- `server/src/models/GachaBanner.js`
- `server/src/models/User.js`
