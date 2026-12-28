# {PRD Title} — Tech-Debt Plan Index

Source PRD: `plans/{prd-slug}/prd.md`

Run the plans in order. Plans that share a number are a tier: they do not depend on each other and can run in parallel. Every plan in a tier must be `Complete` before the next tier starts.

## Tiers

### Tier 01 — {tier theme}

{Why this tier comes first, one or two sentences.}

| Plan | Purpose |
|------|---------|
| `01-{slug}.md` | {one line} |

### Tier 02 — {tier theme}

{Why this tier depends on the previous one.}

| Plan | Purpose |
|------|---------|
| `02-{slug}.md` | {one line} |

## PRD Coverage

| PRD item | Covered by |
|----------|------------|
| {Goal 1 / requirement id} | `01-{slug}.md` |

## Start

```
/execute-tech-debt-plan docs/tech-debt/{prd-slug}/01-{slug}.md
```
