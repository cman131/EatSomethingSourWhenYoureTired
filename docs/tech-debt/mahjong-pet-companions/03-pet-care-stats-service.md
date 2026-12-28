# Pet Care Stats Service

## State

New

## Summary

Maintainers need the number of members with at least one pet and the number of care actions per day and week, excluding guests (PRD 4.11, S12, AC-32, AC-33). Nothing computes this today. This plan adds a read-only stats service over `Pet` and `PetCareEvent`. It sits in tier 03 because it needs both models from tier 02 and is independent of `03-pet-condition-and-training-derivation.md`.

## Problem Details

**File:** `server/src/utils/pointsService.js:25` and `:188-190`

Existing code already filters out guests with `User.find({ ..., isGuest: true })` before counting or awarding. The stats service needs the same exclusion. Note that guests cannot authenticate at all (`server/src/middleware/auth.js:29-35`), so guest rows should be rare, but existing guest-created accounts and any future change must not skew counts.

**File:** `server/src/utils/weekWindow.js:5-21`

`getWeekStart` and `getWeekEnd` already define the week window used by other weekly counts.

No pet statistics code exists.

## Impact

- Without it the maintainer cannot judge whether pets are used or how they affect the economy.
- Counting guests would overstate engagement (AC-33).
- Per-user percentages are not meaningful for a club under 30 active members (PRD 8), so the service returns plain counts.

## Suggested Fix

1. Add `server/src/utils/petCareStatsService.js` with `getPetCareStats({ days, weeks, now })` returning `ownersWithPets` and per-day and per-week counts of care events, plus distinct caring members.
2. Resolve guest ids and exclude them (as in `pointsService.js:188-190`). Use aggregation, not per-user loops.
3. Tests: guests excluded from owner count and care counts, a member with several pets counts once, empty data returns zeros, week boundaries land on the right day.

## Related Files

- `server/src/utils/petCareStatsService.js` (new)
- `server/src/models/Pet.js`
- `server/src/models/PetCareEvent.js`
- `server/src/utils/weekWindow.js`
- `server/src/utils/pointsService.js`
