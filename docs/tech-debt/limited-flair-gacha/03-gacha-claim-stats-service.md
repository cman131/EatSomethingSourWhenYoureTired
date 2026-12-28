# Gacha Claim Stats Service

## State

InProgress

## Summary

Maintainers need to see how many distinct members claimed the free pull each day and each week, excluding guests (PRD 4.8, S8; AC-24, AC-25). The club has no per-day visit data today, so this aggregation over the claim log is the whole measurement. This plan adds that query as a service; the admin route and page follow in `05-gacha-api-routes.md` and `08-gacha-admin-claim-stats-page.md`. It depends only on the log model from `02-gacha-pull-log-model.md`.

## Problem Details

**File:** `server/src/middleware/auth.js:41-44`

Visits are recorded only as `lastActiveAt`, "at most once per calendar week", so no daily history exists and the PRD notes there is no baseline (PRD section 8).

**File:** `server/src/utils/weekWindow.js:8-18`

`getWeekStart` and `getWeekEnd` give the club's Monday-to-Monday UTC week definition. Weekly counts should reuse it so "week" means the same thing as in the streak and quiz-cap features. Daily counts use the club-day key from `01-club-day-helper.md`.

**File:** `server/src/utils/pointsReconciliation.js:9-27`

Shows the existing in-repo aggregation style (`$group` over a collection, results mapped into a lookup) to follow for the claim counts.

## Impact

- Without this service the club cannot tell whether the gacha brings members back (goal 5, success metrics in PRD section 8).
- Counting claims instead of distinct members, or including guests, would overstate engagement (AC-25).

## Suggested Fix

1. Add `server/src/utils/gachaStatsService.js` with `getClaimCounts({ from, to })` returning `{ daily: [{ day, claimers }], weekly: [{ weekStart, claimers }] }` for free pulls only, counting distinct users.
2. Exclude guest accounts by joining the user and filtering `isGuest: true` out, rather than relying on guests being unable to claim.
3. Keep the range bounded (cap the span in the service) so the maintainer view cannot trigger an unbounded scan on a small collection grown large.
4. Tests in `server/src/utils/gachaStatsService.test.js`: two claims by one user on different days count once per day and once per week; paid and ticket pulls are ignored; guest rows are excluded; days with no claims are present with zero (or documented as absent); week boundaries follow `getWeekStart`.

## Related Files

- `server/src/utils/gachaStatsService.js` (new)
- `server/src/utils/gachaStatsService.test.js` (new)
- `server/src/models/GachaPull.js`
- `server/src/utils/weekWindow.js`
- `server/src/utils/clubDay.js`
