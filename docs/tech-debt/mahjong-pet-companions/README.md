# Mahjong Pet Companions — Tech-Debt Plan Index

Source PRD: `plans/mahjong-pet-companions/prd.md`

Run the plans in order. Plans that share a number are a tier: they do not depend on each other and can run in parallel. Every plan in a tier must be `Complete` before the next tier starts.

Tiers 01–10 do not depend on the Limited Flair Gacha (`docs/tech-debt/limited-flair-gacha/README.md`) and can ship first. Tiers 11–12 (accessories) require the gacha plans to be `Complete`.

## Tiers

### Tier 01 — Foundations

No dependencies. Config and ledger types are read by everything later.

| Plan | Purpose |
|------|---------|
| `01-pet-economy-config.md` | Single source for species, prices, condition thresholds, stats, cap |
| `01-pet-ledger-types.md` | `pet_purchase`, `pet_food`, `pet_medicine` ledger types and history labels |

### Tier 02 — Data models

Needs the config and the ledger `petId` key.

| Plan | Purpose |
|------|---------|
| `02-pet-model.md` | `Pet` model and `User.companionPet` |
| `02-pet-care-event-model.md` | Append-only care event log |

### Tier 03 — Core logic

Needs the models.

| Plan | Purpose |
|------|---------|
| `03-pet-condition-and-training-derivation.md` | Derive condition and training progress from timestamps, no background job |
| `03-pet-care-stats-service.md` | Owner and care-action counts, guests excluded |

### Tier 04 — Pet operations

Needs the derivation logic.

| Plan | Purpose |
|------|---------|
| `04-pet-adoption-service.md` | Atomic buy and name, failure-safe |
| `04-pet-care-actions-service.md` | Feed, medicine, weekly focus, companion choice |

### Tier 05 — HTTP API

| Plan | Purpose |
|------|---------|
| `05-pet-api-routes.md` | Public species read, authenticated pet routes, admin stats |

### Tier 06 — Client API

| Plan | Purpose |
|------|---------|
| `06-pet-client-api-layer.md` | Typed `petsApi` and pet types |

### Tier 07 — Pet shop

| Plan | Purpose |
|------|---------|
| `07-pet-shop-adoption-page.md` | Browse, buy, name, sign-in prompt, routes and nav |

### Tier 08 — Pets page

Reuses the routes and nav from tier 07.

| Plan | Purpose |
|------|---------|
| `08-pets-page-and-care-ui.md` | Pet list, petting, feeding, medicine, focus, stats |

### Tier 09 — Companion page

Reuses the shared pet components from tier 08.

| Plan | Purpose |
|------|---------|
| `09-companion-page.md` | Table page with tap reaction and idle animation |

### Tier 10 — Maintainer view

Sequenced after tier 09 because both edit `App.tsx`.

| Plan | Purpose |
|------|---------|
| `10-pet-admin-care-stats-page.md` | Admin counts of pet owners and care actions |

### Tier 11 — Accessories API (needs gacha)

| Plan | Purpose |
|------|---------|
| `11-pet-accessory-item-and-equip-api.md` | Accessory item kind, ownership checks, equip routes |

### Tier 12 — Accessories UI and content (needs gacha)

| Plan | Purpose |
|------|---------|
| `12-pet-accessory-equip-ui-and-banner-content.md` | Equip UI, accessory layer, first banner accessories |

## PRD Coverage

| PRD item | Covered by |
|----------|------------|
| Goal 1: Daily companion care (S2, S3; AC-7 to AC-11) | `04-pet-care-actions-service.md`, `05-pet-api-routes.md`, `08-pets-page-and-care-ui.md` |
| Goal 2: Pet collection (S1, S10; AC-1 to AC-6, AC-29) | `02-pet-model.md`, `04-pet-adoption-service.md`, `07-pet-shop-adoption-page.md`, `08-pets-page-and-care-ui.md` |
| Goal 3: Weekly training (S7, S8; AC-19 to AC-24) | `03-pet-condition-and-training-derivation.md`, `04-pet-care-actions-service.md`, `08-pets-page-and-care-ui.md` |
| Goal 4: Table companion page (S9; AC-25 to AC-28) | `09-companion-page.md` |
| Goal 5: Points with a purpose (AC-12, AC-16, AC-17) | `01-pet-ledger-types.md`, `04-pet-adoption-service.md`, `04-pet-care-actions-service.md` |
| Goal 6: Accessories from the gacha (S11; AC-30, AC-31) | `11-pet-accessory-item-and-equip-api.md`, `12-pet-accessory-equip-ui-and-banner-content.md` |
| Mood and recovery (S4, S5, S6; AC-13 to AC-18) | `03-pet-condition-and-training-derivation.md`, `04-pet-care-actions-service.md`, `08-pets-page-and-care-ui.md`, `09-companion-page.md` |
| Config and open numbers (OQ-1 to OQ-4, OQ-7) | `01-pet-economy-config.md` |
| Club visibility (S12; AC-32, AC-33, AC-35) | `02-pet-care-event-model.md`, `03-pet-care-stats-service.md`, `05-pet-api-routes.md`, `10-pet-admin-care-stats-page.md` |
| Permissions (AC-34) | `05-pet-api-routes.md`, `07-pet-shop-adoption-page.md`, `08-pets-page-and-care-ui.md` |

## Start

```
/execute-tech-debt-plan docs/tech-debt/mahjong-pet-companions/01-pet-economy-config.md
```
