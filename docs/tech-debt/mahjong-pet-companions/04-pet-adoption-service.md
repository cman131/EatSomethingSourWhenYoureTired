# Pet Adoption Service

## State

New

## Summary

Members must be able to buy a pet with points, name it, and own several, with a failed purchase never costing points (PRD 4.1, S1, AC-2 to AC-6, AC-12). The only purchase code today sells one-off flair. This plan adds an atomic adopt operation. It sits in tier 04 because it needs the `Pet` model, the ledger types, the config and the condition logic, and it is independent of `04-pet-care-actions-service.md`.

## Problem Details

**File:** `server/src/utils/shopService.js:9-25`

```js
async function debitAndGrantItem(userId, item) {
  return User.findOneAndUpdate(
    { _id: userId, pointsBalance: { $gte: item.cost }, 'purchasedItems.item': { $ne: item._id } },
    { $inc: { pointsBalance: -item.cost }, $push: { purchasedItems: { item: item._id } } },
    ...
```

This guarded conditional update is the pattern to follow, but it rejects owning the same item twice, which pets must allow (AC-5). Pets are separate documents, so the debit and the pet creation are two writes and need an ordering that leaves no lost points.

**File:** `server/src/utils/pointsService.js:58-65`

`spendPoints` reads the balance, writes the ledger row, then does an unguarded `$inc`, so it can overspend under concurrency. Do not reuse it.

**File:** `server/src/utils/shopService.js:72-79`

`purchaseItem` returns `{ purchased, reason }` using a failure enum. Adoption should expose the same style of result.

## Impact

- A debit followed by a failed pet insert would take points and give nothing (AC-6).
- Concurrent requests could overspend the balance or exceed a pet cap.
- A missing ledger row would leave pet spending out of the points history (AC-12).

## Suggested Fix

1. Add `server/src/utils/petAdoptionService.js` with `adoptPet(userId, speciesId, name)` returning `{ adopted, pet }` or `{ adopted: false, reason }` (unknown species, invalid name, cap reached, insufficient balance with the shortfall for AC-3).
2. Order the writes so a failure restores state: debit with the guarded conditional update, create the `Pet`, and on insert failure refund the debit. Write the `pet_purchase` ledger row with `metadata.petId` after success, logged on failure as in `shopService.js:36-47`.
3. Validate and trim the name before charging. The pet only appears once named (AC-4), so name is required on the call.
4. Decision needed: OQ-3 (cap on pets per member). Enforce `MAX_PETS_PER_MEMBER` from config when set.
5. Tests: success, insufficient points reports the shortfall and charges nothing, two of the same species allowed, insert failure refunds, concurrent adopts cannot overspend, cap enforced.

## Related Files

- `server/src/utils/petAdoptionService.js` (new)
- `server/src/utils/shopService.js`
- `server/src/utils/pointsService.js`
- `server/src/models/Pet.js`
- `server/src/models/PointTransaction.js`
- `server/src/utils/petConfig.js`
