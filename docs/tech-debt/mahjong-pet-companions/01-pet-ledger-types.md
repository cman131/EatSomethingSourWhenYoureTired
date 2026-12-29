# Pet Ledger Types

## State

InProgress

## Summary

Buying pets, food and medicine must show up in the member's points history as distinct, readable rows (PRD 4.3, AC-12, Goal 5). Today the ledger only has one spend type, `shop_purchase`, and the history page has no labels for pet spending. It sits in tier 01 so the adoption and care services (`04-pet-adoption-service.md`, `04-pet-care-actions-service.md`) can write rows the history page already understands.

## Problem Details

**File:** `server/src/models/PointTransaction.js:3-25`

```js
const POINT_TRANSACTION_TYPES = [
  ...
  'shop_purchase',
  'admin_adjustment',
  'quiz_completed',
  'weekly_streak_bonus',
];
```

Only `shop_purchase` represents spending. `type` is an enum (line 35), so writing an unknown type fails validation. The metadata block (lines 43-60) declares every allowed key and notes that Mongoose silently drops undeclared keys, so a `petId` key must be declared.

**File:** `server/src/utils/pointsService.js:58-65`

`spendPoints` hard-codes `type: 'shop_purchase'` and writes the ledger row before debiting with an unguarded `$inc`, which is not safe for concurrent spends. The pet services need the guarded pattern in `server/src/utils/shopService.js:9-25` instead.

**File:** `client/src/pages/Points.tsx:15-27`

The label map has no entries for pet types, so history rows for them would render with no readable name. `server/src/utils/pointsHistoryContext.js:11` maps ledger rows to context links (`kind: 'shopItem'`) and has no pet kind.

## Impact

- Pet spending would be invisible or mislabeled in the points history, failing AC-12.
- Without a `petId` metadata key, rows cannot say which pet the spend was for.
- Food and medicine spend could not be measured separately for the success metrics in PRD 8.

## Suggested Fix

1. Add `pet_purchase`, `pet_food` and `pet_medicine` to `POINT_TRANSACTION_TYPES`, and a declared `metadata.petId` (ObjectId ref `Pet`, default null).
2. Add labels for the three types in `client/src/pages/Points.tsx`, and an optional context kind for a pet in `server/src/utils/pointsHistoryContext.js` and the client `CONTEXT_KIND_NAMES` map (`Points.tsx:29`).
3. Check `server/src/utils/pointsReconciliation.js` still treats the new negative-amount types correctly.
4. Tests: extend `server/src/models/PointTransaction.test.js` (new types accepted, `petId` persisted) and `client/src/pages/__tests__/Points.test.tsx` (labels render).

## Related Files

- `server/src/models/PointTransaction.js`
- `server/src/utils/pointsService.js`
- `server/src/utils/pointsHistoryContext.js`
- `server/src/utils/pointsReconciliation.js`
- `client/src/pages/Points.tsx`
- `client/src/pages/__tests__/Points.test.tsx`
