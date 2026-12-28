# Limited Flair Gacha with Daily Free Pull — Tech-Debt Plan Index

Source PRD: `plans/limited-flair-gacha/prd.md`

Run the plans in order. Plans that share a number are a tier: they do not depend on each other and can run in parallel. Every plan in a tier must be `Complete` before the next tier starts.

## Tiers

### Tier 01 — Foundations

No dependencies. Everything later reads from these helpers, config, and fields.

| Plan | Purpose |
|------|---------|
| `01-club-day-helper.md` | Club-timezone day key and renewal time (OQ-3) |
| `01-gacha-economy-config.md` | Single source for odds and costs (OQ-1, OQ-2) |
| `01-gacha-item-type-and-shop-exclusion.md` | `gacha` item type, rarity, excluded from shop list, purchase, and seed |
| `01-gacha-user-fields-and-ledger-type.md` | Ticket balance, gacha ownership source, `gacha_pull` ledger type and label |

### Tier 02 — Data models

Needs the gacha item type and ledger fields from tier 01.

| Plan | Purpose |
|------|---------|
| `02-gacha-banner-model-and-resolution.md` | Banner model, current-banner lookup, idempotent seeding |
| `02-gacha-pull-log-model.md` | Pull log with a unique free-pull-per-day index |

### Tier 03 — Core logic

Needs the models and config.

| Plan | Purpose |
|------|---------|
| `03-gacha-roll-and-grant-service.md` | Roll from odds; grant item or tickets atomically |
| `03-gacha-claim-stats-service.md` | Distinct daily and weekly claimers, guests excluded |

### Tier 04 — Pull flows

Needs the roll-and-grant service.

| Plan | Purpose |
|------|---------|
| `04-gacha-free-and-paid-pull-service.md` | Daily free claim and points-spend pulls, failure-safe |
| `04-gacha-ticket-redemption-service.md` | Spend tickets to choose a banner item |

### Tier 05 — HTTP API

| Plan | Purpose |
|------|---------|
| `05-gacha-api-routes.md` | Public banner read, authenticated pulls and redemption, admin stats and seed |

### Tier 06 — Client API

| Plan | Purpose |
|------|---------|
| `06-gacha-client-api-layer.md` | Typed `gachaApi` and updated item and ownership types |

### Tier 07 — Read-only UI

| Plan | Purpose |
|------|---------|
| `07-gacha-banner-page.md` | Public banner page with odds, countdown, balances, no-banner and signed-out states |
| `07-gacha-collection-markers.md` | Gacha-exclusive badge and source banner in the flair collection |

### Tier 08 — Interactive UI

| Plan | Purpose |
|------|---------|
| `08-gacha-pull-and-redeem-ui.md` | Free and paid pulls, result reveal, ticket redemption |
| `08-gacha-admin-claim-stats-page.md` | Admin view of daily and weekly claimers |

### Tier 09 — Launch

| Plan | Purpose |
|------|---------|
| `09-gacha-first-banner-content-and-help.md` | First banner definition, help-modal copy, seed and verify |

## PRD Coverage

| PRD item | Covered by |
|----------|------------|
| Goal 1 Daily reason to visit; S1; AC-5, AC-6, AC-7, AC-8 | `01-club-day-helper.md`, `02-gacha-pull-log-model.md`, `04-gacha-free-and-paid-pull-service.md`, `08-gacha-pull-and-redeem-ui.md` |
| Goal 2 Collectible limited flair; S6, S7; AC-1, AC-3, AC-21, AC-22, AC-23 | `01-gacha-item-type-and-shop-exclusion.md`, `02-gacha-banner-model-and-resolution.md`, `05-gacha-api-routes.md`, `07-gacha-banner-page.md`, `07-gacha-collection-markers.md`, `09-gacha-first-banner-content-and-help.md` |
| Goal 3 Fair luck; S2, S4, S5; AC-2, AC-15, AC-16, AC-17, AC-18, AC-19, AC-20; PRD 4.7 | `01-gacha-economy-config.md`, `03-gacha-roll-and-grant-service.md`, `04-gacha-ticket-redemption-service.md`, `07-gacha-banner-page.md`, `08-gacha-pull-and-redeem-ui.md` |
| Goal 4 Points have another use; S3; AC-9, AC-10, AC-11, AC-12 | `01-gacha-user-fields-and-ledger-type.md`, `04-gacha-free-and-paid-pull-service.md`, `08-gacha-pull-and-redeem-ui.md` |
| Goal 5 Visible engagement; S8; AC-24, AC-25, AC-27 | `03-gacha-claim-stats-service.md`, `05-gacha-api-routes.md`, `08-gacha-admin-claim-stats-page.md` |
| AC-4 Balances and free-pull status | `05-gacha-api-routes.md`, `07-gacha-banner-page.md` |
| AC-13, AC-14 Result shown; item added and equippable | `03-gacha-roll-and-grant-service.md`, `07-gacha-collection-markers.md`, `08-gacha-pull-and-redeem-ui.md` |
| AC-26 Signed-out and guest view only | `05-gacha-api-routes.md`, `07-gacha-banner-page.md` |
| PRD section 6 dependency: new gacha-exclusive art | `09-gacha-first-banner-content-and-help.md` |

## Open decisions

These are carried as "Decision needed" lines in the plans: OQ-1 and OQ-2 (`01-gacha-economy-config.md`), OQ-3 (`01-club-day-helper.md`), OQ-4 and OQ-5 (`09-gacha-first-banner-content-and-help.md`, OQ-4 also `02-gacha-banner-model-and-resolution.md`), OQ-6 (`04-gacha-ticket-redemption-service.md`), OQ-7 (`08-gacha-pull-and-redeem-ui.md`). OQ-8 (pet accessories) is out of scope for this PRD.

## Start

```
/execute-tech-debt-plan docs/tech-debt/limited-flair-gacha/01-club-day-helper.md
```
