# Pet Admin Care Stats Page

## State

New

## Summary

Club maintainers need a page showing how many members have pets and how many care actions were taken per day and per week, visible to maintainers only (PRD 4.11, S12, AC-32, AC-33, AC-35). The server endpoint exists after `05-pet-api-routes.md`; this plan adds the screen. It sits in tier 10 and follows `09-companion-page.md` only because both edit `App.tsx` and would conflict if run in parallel.

## Problem Details

**File:** `client/src/pages/AdminPointsAdjustment.tsx:83`

```tsx
if (!user?.isAdmin) {
```

The existing admin page gates on `user.isAdmin` client-side (the server enforces it at `server/src/routes/points.js:17`). The pet stats page must do the same and rely on the server's 403 for real protection. `App.tsx:54` registers `/admin/points`; no pet stats route exists.

## Impact

- Without it the maintainer cannot judge whether pets work or what they do to the economy (PRD 1, S12).
- Showing care counts to non-admins breaks AC-35.

## Suggested Fix

1. Add `client/src/pages/AdminPetStats.tsx` at `/admin/pets`, calling `petsApi.getAdminStats`. Show members with at least one pet and per-day and per-week care counts as plain counts (PRD 8: percentages are not meaningful under 30 members).
2. Non-admins see a not-authorized state without fetching. Handle loading and error states.
3. Register the route in `App.tsx` and add an admin-only link next to the existing admin links in `Layout.tsx`.
4. Tests in `client/src/pages/__tests__/AdminPetStats.test.tsx`: non-admin blocked and no request made, counts render, empty data renders zeros, error state.

## Related Files

- `client/src/pages/AdminPetStats.tsx` (new)
- `client/src/pages/AdminPointsAdjustment.tsx`
- `client/src/App.tsx`
- `client/src/components/Layout.tsx`
- `client/src/services/api.ts`
