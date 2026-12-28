# Pet API Routes

## State

New

## Summary

The client needs HTTP endpoints for the species list, a member's pets, adoption, care actions, and the maintainer stats (PRD 4.1 to 4.11, Section 5, AC-34, AC-35). No pet routes exist. This plan adds `/api/pets`, with a public species read and authenticated everything else. It sits in tier 05 because it composes the adoption service (`04-pet-adoption-service.md`), care service (`04-pet-care-actions-service.md`), derivation (`03-pet-condition-and-training-derivation.md`) and stats service (`03-pet-care-stats-service.md`).

## Problem Details

**File:** `server/src/server.js:81-93`

```js
app.use('/api/auth', authRoutes);
...
app.use('/api/points', authenticateToken, pointsRoutes);
app.use('/api/shop', authenticateToken, shopRoutes);
```

Everything except `/api/auth` and `/api/tournaments` is mounted behind `authenticateToken`, and that middleware rejects guests outright (`server/src/middleware/auth.js:29-35`). AC-34 says signed-out visitors and guests can browse species, so the species list cannot sit behind it.

**File:** `server/src/routes/shop.js:77-96` and `:272-276`

The purchase route shows the route style (validation middleware, failure-to-response map) and the inline admin check (`req.user.isAdmin`) to reuse for the stats route. `server/src/routes/points.js:17` uses the same admin pattern.

Business logic must stay out of route handlers where services exist, and errors must go to `next(err)` per `.claude/rules/rules.md`. Per the same rules, responses use dedicated DTO shapes, not raw Mongoose documents.

## Impact

- Without a public species route, signed-out visitors cannot browse (AC-34).
- Returning raw `Pet` documents would leak storage fields and a stored condition that disagrees with the derived one (AC-18).
- An unprotected stats route would expose care counts beyond maintainers (AC-35).

## Suggested Fix

1. Add `server/src/routes/pets.js` and mount it in `server.js`. Mount the public `GET /species` (also returns the client-safe config subset from `01-pet-economy-config.md`) before authentication, and the rest behind `authenticateToken`.
2. Routes: `GET /` (my pets, each with derived condition and training progress), `POST /` (adopt: species, name), `POST /:petId/feed`, `POST /:petId/medicine`, `PUT /:petId/training-focus`, `PUT /companion`, `GET /admin/stats` (admin only, 403 otherwise).
3. Validate ids and bodies with `server/src/middleware/validation.js` helpers. Map failure reasons to 400/403/404 as `PURCHASE_FAILURE_RESPONSES` does (`shop.js:30-34`).
4. Run `settleTraining` when a pet is read so stats are current, idempotently.
5. Tests with supertest: species public, other routes 401 unauthenticated, ownership enforced, admin stats 403 for non-admins, insufficient points returns the shortfall, response shape has no raw storage fields.

## Related Files

- `server/src/routes/pets.js` (new)
- `server/src/server.js`
- `server/src/routes/shop.js`
- `server/src/routes/points.js`
- `server/src/middleware/auth.js`
- `server/src/middleware/validation.js`
