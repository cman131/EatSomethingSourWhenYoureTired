---
name: prd-to-tech-debt-plan
description: Use when a PRD under plans/ needs to be broken into an ordered set of tech-debt plan documents under docs/tech-debt/<prd-slug>/ that /execute-tech-debt-plan can run one at a time to fully deliver the PRD.
---

# PRD to Tech-Debt Plans

Converts a PRD into a folder of numbered tech-debt plans. Executing every plan in order fully completes the PRD. Each plan follows the `author-tech-debt-plan` template, so `execute-tech-debt-plan` runs it unchanged.

## Input

`$ARGUMENTS` — optional path to a PRD, for example:

```
plans/limited-flair-gacha/prd.md
```

## Output

```
docs/tech-debt/<prd-slug>/
  README.md          index: tiers, purposes, ordering rationale, PRD coverage map
  01-<slug>.md       tech-debt plans, State: New
  02-<slug>.md
  02-<other-slug>.md   same number = tie (same tier, can run in parallel)
```

`<prd-slug>` is the name of the PRD's folder (`plans/limited-flair-gacha/prd.md` → `limited-flair-gacha`).

## Workflow

### Step 1 — Resolve the PRD

- **Path provided:** use it. If the file does not exist or cannot be read, stop and report.
- **No path:** glob `plans/*/prd.md` and present the results via `AskUserQuestion` (print a numbered list instead when there are more than 10).

Derive `<prd-slug>` and set the output folder to `docs/tech-debt/<prd-slug>/`.

If the output folder already exists, stop and ask via `AskUserQuestion`: **Extend** (new plans continue the numbering and are added to the README; existing files are never edited) or **Abort**. Never overwrite an existing plan.

### Step 2 — Read and extract

Read the whole PRD. List, internally:

- Goals and requirements (use the PRD's own ids or section numbers so they can be cited)
- User stories and acceptance criteria
- Non-goals (these are out of scope; no plan may cover them)
- Open questions

If any open question blocks decomposition (the answer would change which plans exist or their order), present those questions to the user and wait. Do not guess. Non-blocking open questions go into the relevant plan's `## Suggested Fix` as an explicit "Decision needed" line.

### Step 3 — Explore the code

Use `Grep`, `Glob`, and `Read` to find the models, routes, services, components, and tests each requirement touches. Record real `file:line` evidence. Every plan's `## Problem Details` must cite actual files, as in `author-tech-debt-plan`. For new capabilities, cite the existing code the new work attaches to (the model to extend, the route file to add to, the page to change) and state what is missing.

### Step 4 — Propose the outline (approval gate)

Present, in one message:

1. **Tiers.** Numbered `01`, `02`, … Plans that share a number are independent of each other. Order by dependency: schema and migrations first, backend before the frontend that consumes it, shared utilities before their callers.
2. **Per plan:** filename, title, and one line on what it delivers.
3. **Coverage map:** every PRD goal and requirement mapped to the plan(s) that satisfy it. Any uncovered item must be fixed before approval is requested. Non-goals must not appear.

Slicing rules for every plan:

- Independently shippable and testable once its tier's predecessors are complete.
- Small enough for one `execute-tech-debt-plan` run (roughly one reviewable branch).
- Includes its own tests in `## Suggested Fix`.

Wait for approval or edits. Re-present the outline after edits. Do not write files before approval.

### Step 5 — Write the files

After approval, write without further review stops.

For each plan, fill in `tech-debt-template.md` from the `author-tech-debt-plan` skill directory (`.claude/skills/author-tech-debt-plan/tech-debt-template.md`):

- **Filename:** `NN-<kebab-slug>.md`, `NN` zero-padded to two digits. Create `docs/tech-debt/<prd-slug>/` if needed.
- **Title:** short noun phrase with **no** numeric prefix.
- **State:** `New`.
- **Summary:** what this slice delivers, which PRD items it covers (cite ids), and why it sits in its tier.
- **Problem Details / Impact / Suggested Fix / Related Files:** as in `author-tech-debt-plan`. Reference other plans by filename (for example, "builds on `01-add-pull-model.md`") and keep those references consistent with the approved outline.

Then write `README.md` from `readme-template.md` in this skill directory, filled in from the approved outline.

Follow the `author-tech-debt-plan` rules: cite real file and line, do not prescribe implementation beyond what the code makes clear, and do not add or remove template sections.

### Step 6 — Report

```
✓ Created docs/tech-debt/<prd-slug>/ — <N> plans in <T> tiers
  Index: docs/tech-debt/<prd-slug>/README.md
  Start: /execute-tech-debt-plan docs/tech-debt/<prd-slug>/01-<slug>.md
```

## Common Mistakes

- **Writing before approval** — the outline gate is mandatory.
- **Uncovered PRD items** — every goal and requirement needs a covering plan in the coverage map.
- **Planning non-goals** — anything in the PRD's Non-Goals stays out.
- **Wrong ties** — give two plans the same number only if neither needs the other's output (including shared files that would conflict).
- **Numeric prefix in the title** — the number lives in the filename only.
- **Overwriting an existing folder** — extend or abort; never replace.
- **Vague Problem Details** — cite real code, even for new features.

## Non-Goals

- Does not implement or run any plan (`execute-tech-debt-plan` does that)
- Does not edit the PRD
- Does not add dependency fields or sections to plan documents
- Does not commit; the user reviews the folder in git first
