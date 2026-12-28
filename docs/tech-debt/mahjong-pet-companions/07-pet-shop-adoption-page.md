# Pet Shop Adoption Page

## State

New

## Summary

Members need a pet shop to browse species, see prices, buy a pet with the cost confirmed first, and name it; signed-out visitors can browse but get a sign-in prompt (PRD 4.1, Section 5, S1, AC-1 to AC-5, AC-34). It sits in tier 07 because it consumes `petsApi` from `06-pet-client-api-layer.md`, and it registers the pet routes and nav link that `08-pets-page-and-care-ui.md` and later plans reuse.

## Problem Details

**File:** `client/src/pages/Shop.tsx:112-122` and `:266-280`

The flair shop uses tabs, a confirm dialog (`itemToConfirm`, `isPurchasing`) and refetches inventory after buying. The pet shop must "follow the same purchase experience" (PRD Section 6). `client/src/components/shop/PurchaseConfirmDialog.tsx` already shows a purchase confirmation and should be reused or generalized rather than duplicated.

**File:** `client/src/App.tsx:55` and `client/src/components/Layout.tsx:42-44`

```tsx
<Route path="/shop" element={<Shop />} />
```

Routes are declared in `App.tsx`, and the "Flair Shop" nav entry only appears when `isAuthenticated`. There is no pet route or nav entry. Per project memory, `apiRequest` no longer redirects on 401 and new guest-view fetches must be gated on `isAuthenticated`; the species list is public, but the pets and balance fetches are not.

## Impact

- Without a page, no member can adopt a pet.
- Showing buy buttons to signed-out visitors would produce failing requests instead of the sign-in prompt (AC-34).
- Skipping the shortfall message would fail AC-3.

## Suggested Fix

1. Add `client/src/pages/PetShop.tsx` listing species with art placeholders and price (AC-1). Signed-out and guest visitors see browse-only with a sign-in or register prompt.
2. Signed-in flow: select species, confirm dialog showing cost and resulting balance (AC-2), disabled buy with "N more points needed" when short (AC-3), then a naming step; the pet is created with its name in one call (AC-4). Handle loading and error states explicitly.
3. Register `/pets/shop` (and the parent `/pets` entry for the next plan) in `App.tsx`, and add a nav link in `Layout.tsx`.
4. Decision needed: OQ-2 (species art and animations are a launch dependency; use placeholders until supplied).
5. Tests with React Testing Library in `client/src/pages/__tests__/PetShop.test.tsx`, querying by role and label: species and prices listed, shortfall shown, signed-out prompt, confirm shows cost, name required, failed purchase shows an error and the balance is unchanged.

## Related Files

- `client/src/pages/PetShop.tsx` (new)
- `client/src/pages/Shop.tsx`
- `client/src/components/shop/PurchaseConfirmDialog.tsx`
- `client/src/App.tsx`
- `client/src/components/Layout.tsx`
- `client/src/services/api.ts`
