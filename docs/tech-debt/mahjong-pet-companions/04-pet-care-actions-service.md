# Pet Care Actions Service

## State

New

## Summary

Members must be able to feed a pet, buy medicine for an ill pet, pick a weekly training focus, and choose which pet the companion page shows (PRD 4.3, 4.5, 4.6, 4.9, S3, S5, S6, S7, S10, AC-9 to AC-12, AC-15, AC-16, AC-19, AC-29). No care operations exist. This plan adds them with guarded debits and care-event logging. It sits in tier 04 because it needs the models, ledger types and derivation from earlier tiers, and it is independent of `04-pet-adoption-service.md`. Petting (AC-7, AC-8) has no server operation; it is a client-only reaction handled in `08-pets-page-and-care-ui.md`.

## Problem Details

**File:** `server/src/utils/shopService.js:9-25`

The guarded debit pattern (`pointsBalance: { $gte: cost }` in the filter, `$inc` in the update) is the model for feed and medicine. As with `pointsService.js:58-65`, a read-then-write spend can overspend under concurrent requests.

**File:** `server/src/utils/petCondition.js` (from `03-pet-condition-and-training-derivation.md`)

Feeding must not cure illness (AC-16): an ill pet fed still has `lastCuredAt` unchanged and stays ill. Medicine on a non-ill pet should be refused rather than charged. Feeding must restart the time since last fed (AC-11) and return a sad pet to content (AC-15).

**File:** `server/src/utils/petTraining.js` (from `03-pet-condition-and-training-derivation.md`)

Changing the focus mid-week and picking no focus (AC-24) need defined behavior; settlement must run before a new week's focus is applied so earlier weeks are not lost.

## Impact

- A non-atomic debit lets members get free food or negative balances.
- Charging for medicine on a healthy pet, or letting food cure illness, breaks the stated care loop.
- Without settlement before a focus change, finished weeks could be dropped.

## Suggested Fix

1. Add `server/src/utils/petCareService.js` with `feedPet`, `giveMedicine`, `setTrainingFocus` and `setCompanionPet`, each verifying ownership and returning a result object with a failure reason, as `purchaseItem` does.
2. `feedPet`: guarded debit of `PET_FEED_COST`, then set `lastFedAt`; refund on update failure. `giveMedicine`: allowed only when ill, sets `lastCuredAt` and counts as fed for time-since-fed purposes only if the PRD resolves it (Decision needed: OQ-7). Both write `pet_food` or `pet_medicine` ledger rows with `metadata.petId` and a `PetCareEvent`.
3. `setTrainingFocus`: settle finished weeks first, then store the focus for the current week. Never allow it to be set retroactively.
4. Decision needed: OQ-5 (stuck with no points and an ill pet) and OQ-6 (free first cure) are recorded in the PRD as a chosen design; implement no free route unless Product changes this.
5. Tests: feed success and shortfall, feeding an ill pet leaves it ill, medicine cures, medicine on a healthy pet refused and uncharged, concurrent feeds cannot overspend, another member's pet is refused, focus change settles first, companion pet must belong to the caller.

## Related Files

- `server/src/utils/petCareService.js` (new)
- `server/src/utils/petCondition.js`
- `server/src/utils/petTraining.js`
- `server/src/utils/petCareEventLog.js`
- `server/src/models/Pet.js`
- `server/src/models/User.js`
- `server/src/utils/shopService.js`
