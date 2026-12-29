# Pet Care Event Model

## State

InProgress

## Summary

A club maintainer needs to see how many care actions members took per day and week (PRD 4.11, S12, AC-32). Care state on a pet only holds the latest feed time, so past actions are lost. This plan adds an append-only `PetCareEvent` log that the care services write to and the stats service reads. It sits in tier 02 alongside `02-pet-model.md`; neither needs the other's output.

## Problem Details

**File:** `server/src/models/PointTransaction.js:62-82`

The points ledger has per-user, per-time indexes and is the closest precedent for an append-only log. Feeding and medicine are in the ledger, but training-focus picks are not (they cost nothing), and ledger rows cannot distinguish a care action from other spending cleanly enough for AC-32.

**File:** `server/src/utils/weeklyStreakService.js`

Shows how weekly activity is already counted from stored rows with no background job. Care counts should follow the same read-time approach.

There is no care-event store anywhere in `server/src/models/`.

## Impact

- Without a log, "care actions per day and week" cannot be computed after the fact.
- Counting from the ledger alone would miss free actions and mix pet spend with other spend.
- Guests must be excluded (AC-33), so the log must make the acting member identifiable.

## Suggested Fix

1. Add `server/src/models/PetCareEvent.js` with `user`, `pet`, `kind` (`feed`, `medicine`, `train_focus`), `createdAt`. Do not log petting (free, client-only).
2. Index `{ createdAt: 1, kind: 1 }` and `{ user: 1, createdAt: -1 }` for daily and weekly counts.
3. Add a small `recordCareEvent` helper in the same file's module or a new `server/src/utils/petCareEventLog.js` that never throws into the caller: failure is logged, as in `recordPurchaseInLedger` (`server/src/utils/shopService.js:36-47`).
4. Tests: valid kinds accepted, unknown kind rejected, helper swallows and logs a write error.

## Related Files

- `server/src/models/PetCareEvent.js` (new)
- `server/src/models/PointTransaction.js`
- `server/src/utils/shopService.js`
- `server/src/utils/weeklyStreakService.js`
