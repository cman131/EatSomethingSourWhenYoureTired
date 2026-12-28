# Pet Client API Layer

## State

New

## Summary

The frontend must reach the pet endpoints only through the typed service layer, with shared Pet and species types so every page reads the same shape (`.claude/rules/context.md`: HTTP only via `client/src/services/`). It covers the client side of PRD 4.1 to 4.11. It sits in tier 06 because it mirrors the routes in `05-pet-api-routes.md`.

## Problem Details

**File:** `client/src/services/api.ts:878-933`

```ts
export const shopApi = {
  getCatalog: async () => apiRequest<ApiResponse<ShopCatalog>>('/shop'),
  ...
  purchase: async (itemId: string) => ...
```

All HTTP calls live in grouped `*Api` objects with exported types above them (`ShopItem` at line 814, `ShopInventory` at 871). There is no `petsApi` and no Pet, species or condition type. The species list is public, but `apiRequest` is shared with authenticated calls; see how `authApi` (line 339) and the guest-view note in project memory (a guest-page fetch must be gated on `isAuthenticated`) apply to the species fetch.

## Impact

- Pages would otherwise build their own fetch calls, drifting from the server shapes.
- A condition type typed as a bare string would let screens disagree on the four states (AC-18).
- Gating errors for signed-out visitors would surface as failed requests.

## Suggested Fix

1. In `client/src/services/api.ts` add types: `PetCondition` (`'content' | 'hungry' | 'sad' | 'ill'`), `PetSpecies`, `PetStats`, `Pet` (id, name, species, condition, stats, training progress, accessories), `PetConfig`, `PetCareStats`.
2. Add `petsApi`: `getSpecies`, `getMyPets`, `adopt`, `feed`, `giveMedicine`, `setTrainingFocus`, `setCompanion`, `getAdminStats`.
3. Add service tests next to `client/src/services/__tests__/` asserting method, URL and body for each call.

## Related Files

- `client/src/services/api.ts`
- `client/src/services/__tests__/`
- `server/src/routes/pets.js`
