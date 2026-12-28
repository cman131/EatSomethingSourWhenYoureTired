---
name: author-tech-debt-plan
description: Use when writing a new tech-debt plan document for the mahjong-site project under docs/tech-debt/ — guides discovery, code exploration, and structured writing.
---

# Author Tech-Debt Plan

Guides creation of a new tech-debt plan document that conforms to the format expected by `execute-tech-debt-plan`. Explores the code to ground the write-up rather than writing from assumptions.

## Workflow

### Step 1 — Get the description

Ask the user for a brief description of the debt, bug, or UX gap. One sentence or a paragraph is fine — you will explore the code to fill in specifics.

If the user has already described it in the message that triggered this skill, skip this step and use what they provided.

### Step 2 — Explore the code

Use `Grep`, `Glob`, and `Read` to locate the affected files and understand the problem concretely. Target:

- The specific file(s) and line numbers where the issue lives
- The exact code pattern causing the problem
- Related files that a fix would touch

Do not rely on assumptions — every `## Problem Details` entry must cite an actual file and line number.

### Step 3 — Draft the document

Fill in `tech-debt-template.md` from this skill directory:

- **Title**: Short, descriptive noun phrase. No numeric prefix.
- **State**: Always `New` for a newly authored plan.
- **Summary**: One clear paragraph — what the debt is, where it is, why it matters.
- **Problem Details**: The concrete code-level evidence. Include the file path, relevant line number, and a code snippet.
- **Impact**: Bullet list of real effects on users or developers.
- **Suggested Fix**: Actionable numbered steps or a code diff sketch. Don't prescribe implementation details that aren't clear from the code.
- **Related Files**: Every file the fix will likely touch, based on what you found in Step 2.

Present the draft to the user before writing.

### Step 4 — Write the file

Derive a kebab-case slug from the title (match the style of existing filenames in `docs/tech-debt/` — e.g. `game-verification-race-condition.md`, `ranked-season-hardcoded-90-days.md`).

Write directly to: `docs/tech-debt/<slug>.md` — single plans live flat; do not create subdirectories. The only exception is plans generated from a PRD, which `/prd-to-tech-debt-plan` places in `docs/tech-debt/<prd-slug>/NN-<slug>.md`. If the work is a slice of a whole PRD, suggest that skill instead.

### Step 5 — Report

```
✓ Created docs/tech-debt/<slug>.md
  Run /execute-tech-debt-plan docs/tech-debt/<slug>.md to implement it.
```

## Template

The full template is at `tech-debt-template.md` in this skill directory. Use it as the structural skeleton — do not add or remove sections without user input.

## Common Mistakes

- **Writing from assumptions** — always read the actual code before filling in `## Problem Details`
- **Vague Summary** — "the UI is bad" is not a summary; name the specific component, behavior, and consequence
- **Missing file:line references** — every claim in `## Problem Details` needs a real file path and line
- **Overly prescriptive Suggested Fix** — describe what to change, not how to build it from scratch; leave room for implementation judgment
- **Creating subfolders** — single plans live flat in `docs/tech-debt/`; do not categorize into subdirectories. PRD-derived folders are created only by `/prd-to-tech-debt-plan`
