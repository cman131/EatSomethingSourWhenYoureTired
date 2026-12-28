# Club-Day Timezone Helper

## State

InProgress

## Summary

The gacha free pull renews at midnight in one club-wide timezone (PRD 4.2, AC-6, AC-7, OQ-I). The codebase has no club-timezone concept, so there is nothing to compute "which club day is it" or "when does the free pull renew". This plan adds a small, pure helper that later plans (`02-gacha-pull-log-model.md`, `04-gacha-free-and-paid-pull-service.md`, `05-gacha-api-routes.md`) use to key the daily claim and to report the renewal time. It sits in tier 01 because it has no dependencies and several later plans need it.

## Problem Details

**File:** `server/src/utils/weekWindow.js:1-20`

All existing time-window math is UTC-only (`getWeekStart` uses `Date.UTC` and `getUTCDay`, lines 8-14). It computes weeks purely from the clock with no stored state, which is the convention to follow (`.claude/rules/context.md`: no background jobs). There is no daily equivalent and no timezone parameter.

**File:** `server/src/utils/pointsConfig.js:1-3`

`pointsConfig.js` is the existing single-source-of-truth config pattern, but it holds point amounts only. No timezone constant exists anywhere in `server/src` (the only `timeZone` use is `flairGrantService.js` formatting a season label in UTC).

## Impact

- Without a helper, each gacha plan would invent its own "today", so the free pull could renew at different moments on the server, in the claim log, and in the UI countdown.
- UTC midnight would renew the pull at an odd local hour for club members, contradicting AC-6.
- A day key computed inconsistently breaks the once-per-day uniqueness guarantee (AC-8).

## Suggested Fix

Decision needed (OQ-3): which IANA timezone is the club timezone. Keep it as one named constant so changing it is a one-line edit.

1. Add `server/src/utils/clubDay.js` exporting `CLUB_TIMEZONE`, `getClubDayKey(date)` (returns `YYYY-MM-DD` for the club-local calendar day), and `getNextClubMidnight(date)` (returns the instant the next club day begins, as a `Date`).
2. Implement with `Intl.DateTimeFormat` and the `timeZone` option; do not add a date library. Handle daylight-saving transitions, where a club day can be 23 or 25 hours long.
3. Tests in `server/src/utils/clubDay.test.js`: a time just before and after club midnight lands on different keys; a UTC date that is already "tomorrow" in UTC but still "today" in the club zone; spring-forward and fall-back days; `getNextClubMidnight` is strictly after its input and its key differs by one day.

## Related Files

- `server/src/utils/clubDay.js` (new)
- `server/src/utils/clubDay.test.js` (new)
- `server/src/utils/weekWindow.js` (pattern reference only)
