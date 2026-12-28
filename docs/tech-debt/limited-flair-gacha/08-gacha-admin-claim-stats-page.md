# Gacha Admin Claim Stats Page

## State

InProgress

## Summary

Gives club maintainers a view of how many distinct members claimed the free pull each day and each week, the club's only daily-visit measure (PRD 4.8, S8; AC-24, AC-25, AC-27). It consumes the admin claims route from `05-gacha-api-routes.md` through the client API from `06-gacha-client-api-layer.md`. It shares no files with `08-gacha-pull-and-redeem-ui.md`.

## Problem Details

**File:** `client/src/pages/AdminPointsAdjustment.tsx:83-85`

```tsx
if (!user?.isAdmin) {
  return <Navigate to="/" replace />;
}
```

This is the existing admin-page gate. The route is registered inline at `client/src/App.tsx:54` (`/admin/points`). There is no claim-stats page or route.

**File:** `server/src/routes/points.js:14-19`

The server-side `requireAdmin` check is what actually enforces AC-27; the client gate is only a convenience, so the page must also handle a 403 gracefully.

## Impact

- Without this view the claim log is invisible and the club cannot judge whether the gacha works (PRD goal 5, section 8).
- A page reachable by non-admins would expose engagement data beyond maintainers (AC-27).

## Suggested Fix

1. Add `client/src/pages/AdminGachaClaims.tsx` with the admin redirect from `AdminPointsAdjustment.tsx`, a date-range control with a sensible default (for example the last 8 weeks), and two tables: daily distinct claimers and weekly distinct claimers. Counts, not percentages, per PRD OQ-K.
2. Register `/admin/gacha-claims` in `App.tsx` and link it from wherever the admin points page is linked.
3. Handle loading, error, 403, and empty states explicitly.
4. Tests in `client/src/pages/__tests__/AdminGachaClaims.test.tsx`: non-admin is redirected; admin sees both tables for a mocked response; empty range shows an empty state; a 403 shows an error; changing the range refetches.

## Related Files

- `client/src/pages/AdminGachaClaims.tsx` (new)
- `client/src/pages/__tests__/AdminGachaClaims.test.tsx` (new)
- `client/src/App.tsx`
- `client/src/pages/AdminPointsAdjustment.tsx` (pattern reference)
- `client/src/services/api.ts`
