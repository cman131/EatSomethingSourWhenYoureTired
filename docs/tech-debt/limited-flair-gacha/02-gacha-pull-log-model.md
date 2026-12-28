# Gacha Pull Log Model

## State

InProgress

## Summary

Every pull must be recorded, and the free-pull claim doubles as the club's only visit measure (PRD 4.8, OQ-J; AC-8, AC-24). There is no pull log today. This plan adds a `GachaPull` model whose unique index makes "one free pull per member per club day" a database guarantee rather than application logic, which is what makes double-clicks and two-device claims safe. It uses the day key from `01-club-day-helper.md` and shares no files with `02-gacha-banner-model-and-resolution.md`.

## Problem Details

**File:** `server/src/models/PointTransaction.js:68-96`

The ledger already uses partial unique indexes so "a repeated or concurrent trigger hits a duplicate-key error instead of paying twice" (line 68), e.g. the weekly streak index on `{ user, type, metadata.weekStart }` (lines 93-96). That is the pattern to copy, but free pulls are not points transactions, so they cannot live there.

**File:** `server/src/utils/pointsLedger.js:36-46`

`recordAwardOnce` treats a duplicate-key error (code 11000) as "already done". The free-pull claim needs the same idempotent handling.

**File:** `server/src/middleware/auth.js:41-44`

The only visit signal today is `lastActiveAt`, updated at most once per calendar week. It cannot answer per-day questions, which is why PRD OQ-J makes the claim log the measure.

## Impact

- Without a database-level uniqueness guarantee, concurrent claims can grant two free pulls (AC-8).
- Without a log there is no per-day or per-week claim count for maintainers (S8, AC-24).
- Paid and ticket pulls also need records so results, duplicates, and banner history can be audited.

## Suggested Fix

1. Add `server/src/models/GachaPull.js` with `user`, `banner`, `source` (`free` | `paid` | `ticket`), `item`, `rarity`, `isDuplicate`, `ticketsGranted`, `ticketsSpent`, `pointsSpent`, `claimDay` (club-day key string, set only when `source` is `free`), and timestamps.
2. Add a partial unique index on `{ user, claimDay }` where `claimDay` is a string, so only free pulls are constrained, following the partial-index form in `PointTransaction.js:93-96`.
3. Add an index on `{ source, claimDay }` (or `createdAt`) to support the claim-count aggregation in `03-gacha-claim-stats-service.md`.
4. Tests: a second free pull for the same user and `claimDay` fails with a duplicate-key error; the same user on a different day and a different user on the same day both succeed; paid and ticket pulls on the same day are unrestricted; `claimDay` is not required for paid or ticket rows.

## Related Files

- `server/src/models/GachaPull.js` (new)
- `server/src/models/GachaPull.test.js` (new)
- `server/src/models/PointTransaction.js` (pattern reference)
- `server/src/utils/clubDay.js` (from `01-club-day-helper.md`)
