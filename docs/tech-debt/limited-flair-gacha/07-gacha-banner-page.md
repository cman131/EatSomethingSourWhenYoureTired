# Gacha Banner Page

## State

InProgress

## Summary

Adds the member-facing banner page: the banner's name, dates, time remaining, items grouped by rarity, the odds, and the member's balances (PRD 4.1, 4.7, S2, S7; AC-1 to AC-4, AC-26). It must render for signed-out visitors and guests with a sign-in prompt and a clear no-banner state. This plan delivers the read-only page, route, and nav link; pulling is added in `08-gacha-pull-and-redeem-ui.md`. It depends on `06-gacha-client-api-layer.md` and shares no files with `07-gacha-collection-markers.md`.

## Problem Details

**File:** `client/src/App.tsx:54-55`

Routes are registered inline (`/admin/points`, `/shop`); there is no gacha route. Pages that require sign-in call `useRequireAuth` (`client/src/hooks/useRequireAuth.ts:12-30`), which redirects signed-out visitors to `/login`.

**File:** `client/src/components/Layout.tsx:40-46`

Nav links are built in `playLinks`, with `Flair Shop` shown only when `isAuthenticated`. A gacha link needs to appear there, and for signed-out visitors if the page is public.

**File:** `client/src/pages/Home.tsx:20,40,53`

`Home` gates its background fetches on `isAuthenticated` so guests are not bounced. The banner page must follow this rule: it must not use `useRequireAuth`, and any call that needs a token must be conditional on `isAuthenticated`. Only the banner read is public.

**File:** `client/src/pages/Shop.tsx:122-132`

Shows the data-loading pattern (`useApi` with a keyed fetcher) and explicit loading/error states required by `.claude/rules/rules.md` (never leave an empty component while fetching).

## Impact

- Using `useRequireAuth` here would hide the page from signed-out visitors, breaking AC-26 and S7.
- Missing the odds on the page before the first pull would violate AC-2 and the transparency goal (PRD 4.7).
- A missing no-banner state would show a broken page between banners (AC-3).

## Suggested Fix

1. Add `client/src/pages/Gacha.tsx` and a `/gacha` route in `App.tsx`; add a nav entry in `Layout.tsx` (visible to everyone).
2. Fetch with `gachaApi.getBanner` and render loading, error, and empty states. Show name, start and end dates, a live time-remaining countdown, and items grouped by rarity using the existing `FlairItemPreview` component (`client/src/components/shop/FlairItemPreview.tsx`).
3. Show the odds table from the response's config before any pull control (AC-2).
4. For a signed-in non-guest, show points balance, ticket balance, and whether today's free pull is available with a countdown to renewal (AC-4, AC-6). For signed-out visitors and guests, show a sign-in/register prompt instead and no pull or redeem controls.
5. When no banner is running, say so, show the next start if known, and render no pull or redeem controls (AC-3).
6. Tests in `client/src/pages/__tests__/Gacha.test.tsx` using role/label queries: loaded banner shows items by rarity and odds; signed-out and guest views show the prompt and no controls; no banner shows the message and next start; the page does not redirect when signed out; loading and error states render.

## Related Files

- `client/src/pages/Gacha.tsx` (new)
- `client/src/pages/__tests__/Gacha.test.tsx` (new)
- `client/src/App.tsx`
- `client/src/components/Layout.tsx`
- `client/src/components/shop/FlairItemPreview.tsx`
- `client/src/services/api.ts`
