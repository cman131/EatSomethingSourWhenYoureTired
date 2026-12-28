# Pet Condition and Training Derivation

## State

New

## Summary

A pet's condition (content, hungry, sad, ill) and its weekly training progress must be worked out from stored timestamps at read time, with no background process (PRD 4.4, 4.5, 4.6, OQ-8, AC-13 to AC-18, AC-20 to AC-22, AC-24). One pure module must be the only place that logic lives so every screen shows the same condition (AC-18). It sits in tier 03 because it needs the `Pet` fields from `02-pet-model.md` and the thresholds from `01-pet-economy-config.md`.

## Problem Details

**File:** `server/src/utils/weekWindow.js:5-21`

Week boundaries are derived from the clock alone, "so there is no scheduler or stored week-rollover state to keep in sync". Pet condition and training must follow this approach, since `.claude/rules/context.md` states there are no background jobs or queues.

**File:** `server/src/utils/weeklyStreakService.js`

Precedent for evaluating a past week lazily from stored data. No equivalent for per-day training exists.

Rules that must be encoded (from the PRD):
- Condition comes from time since the later of `lastFedAt` and `lastCuredAt`. Illness is cleared only by medicine (AC-16), so "ill" must persist after feeding until `lastCuredAt` moves.
- Feeding a sad pet returns it to content immediately (AC-15).
- A pet earns progress on each day it is content or hungry, none on sad or ill days, and earned progress is kept (AC-20, AC-21).
- With no focus chosen for a week, no progress is earned (AC-24).
- At week end the chosen stat rises by the earned progress (AC-22).

## Impact

- Duplicated condition logic would show different states on the pets page and companion page (AC-18).
- Settling training only when a member visits could skip weeks or double-apply gains unless settlement is idempotent.
- Day-level progress needs an explicit rule for a day in which condition changed; wrong handling silently over- or under-pays stats.

## Suggested Fix

1. Add `server/src/utils/petCondition.js` exporting `getPetCondition(pet, now)`, using thresholds from `petConfig.js`.
2. Add `server/src/utils/petTraining.js` exporting `getTrainingProgress(pet, now)` (current-week progress, derived) and `settleTraining(pet, now)` returning the stat increments for completed, unsettled weeks. Settlement must be idempotent, tracked by `training.settledThrough`, and safe if called twice.
3. Decision needed: OQ-4 (gain per week, maximum stat) and OQ-7 (exact day counts; whether feeding a sad pet resets everything at once). Also decide how a "day" is bucketed (UTC like `weekWindow.js`, or the club day helper from `limited-flair-gacha/01-club-day-helper.md`).
4. Tests: boundary timestamps for every transition, feeding while ill, medicine then feeding, a skipped multi-week gap settles every week once, repeated settlement is a no-op, no-focus week earns nothing, sad days keep earned progress.

## Related Files

- `server/src/utils/petCondition.js` (new)
- `server/src/utils/petTraining.js` (new)
- `server/src/utils/petConfig.js`
- `server/src/utils/weekWindow.js`
- `server/src/models/Pet.js`
