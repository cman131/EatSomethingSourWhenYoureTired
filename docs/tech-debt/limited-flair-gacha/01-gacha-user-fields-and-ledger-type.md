# Gacha User Fields and Ledger Type

## State

InProgress

## Summary

The gacha introduces a second currency (tickets), a new way an owned item is acquired (a banner pull), and a new points-spend event that must appear in points history (PRD 4.3, 4.5, AC-12, AC-19). This plan adds the persistence for those three things: `User.ticketBalance`, a `gacha` ownership source that records which banner an item came from, and a `gacha_pull` ledger type with its history label. It sits in tier 01 because the services in tiers 03 and 04 write to all three.

## Problem Details

**File:** `server/src/models/User.js:154-162`

`pointsBalance` and `totalPointsEarned` exist; there is no ticket balance. Tickets must be a separate balance, never negative, never earnable any other way (PRD 4.5).

**File:** `server/src/models/User.js:169-178`

```js
source: {
  kind: { type: String, enum: ['tournament', 'ranked_season'] },
  refId: { type: mongoose.Schema.Types.ObjectId },
  label: { type: String },
},
```

Ownership `source` is only set for earned items and has no gacha kind, so the "show the banner they came from" requirement (PRD 4.6) has nowhere to be stored.

**File:** `server/src/models/PointTransaction.js:3-25` and `42-60`

The type list has `shop_purchase` but no gacha type, and the header comment on `metadata` notes that Mongoose strict mode silently drops undeclared keys, so a `bannerId` would be lost unless declared.

**File:** `server/src/utils/pointsReconciliation.js:9-34`

Reconciliation requires the ledger sum to equal `pointsBalance`. A paid pull that debits points without a ledger row would show up as permanent drift, so a ledger type is mandatory, not optional.

**File:** `client/src/pages/Points.tsx:26`

Points history labels come from a type-to-label map; an unlabelled `gacha_pull` row would render raw.

## Impact

- Without `ticketBalance`, duplicates and redemption (S4, S5) cannot be stored.
- Without a ledger type, paid pulls break AC-12 and trip the reconciliation job.
- Without the `gacha` source kind, owned gacha items cannot be marked or traced to their banner.

## Suggested Fix

1. Add `ticketBalance` (Number, default 0, min 0) next to `pointsBalance` in `User.js`. Do not add it to any public/profile payload field list (see `User.js:288-320`) unless the banner routes need it.
2. Add `'gacha'` to the `source.kind` enum; for gacha items `refId` is the banner id and `label` the banner name.
3. Add `'gacha_pull'` to `POINT_TRANSACTION_TYPES` and declare `metadata.bannerId` (ObjectId ref to the banner model from `02-gacha-banner-model-and-resolution.md`, default null). The pulled item is already recorded in `metadata.itemId`.
4. Add `gacha_pull: 'Gacha Pull'` to the label map in `Points.tsx`, and check `server/src/utils/pointsHistoryContext.js:11` so the history context links the item the way `shop_purchase` does.
5. Tests: `User` rejects a negative `ticketBalance`; `PointTransaction` accepts `gacha_pull` with `bannerId` and persists it; the Points page renders the "Gacha Pull" label; reconciliation treats a `gacha_pull` row like any other spend.

## Related Files

- `server/src/models/User.js`
- `server/src/models/PointTransaction.js`
- `server/src/models/PointTransaction.test.js`
- `server/src/utils/pointsHistoryContext.js`
- `client/src/pages/Points.tsx`
- `client/src/pages/__tests__/Points.test.tsx`
