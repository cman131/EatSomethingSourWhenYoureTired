# /prd-to-tech-debt-plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/prd-to-tech-debt-plan` skill that turns a PRD into a numbered folder of tech-debt plans, and amend the two existing tech-debt skills so they support that folder layout.

**Architecture:** The deliverables are markdown skill files, not application code, so "tests" are structural checks (grep/ls) plus a dry run of the skill against a real PRD. The new skill lives in `.claude/skills/prd-to-tech-debt-plan/` and reuses `author-tech-debt-plan`'s template by reference. `author-tech-debt-plan` and `execute-tech-debt-plan` get small, targeted edits.

**Tech Stack:** Claude Code skills (SKILL.md with YAML frontmatter), Git Bash for verification commands.

**Spec:** `docs/superpowers/specs/2026-12-27-prd-to-tech-debt-plan-design.md`

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `.claude/skills/prd-to-tech-debt-plan/SKILL.md` | Create | Workflow: resolve PRD, extract, explore, outline gate, write plans, report |
| `.claude/skills/prd-to-tech-debt-plan/readme-template.md` | Create | Skeleton for the generated `README.md` index |
| `.claude/skills/author-tech-debt-plan/SKILL.md` | Modify | Allow PRD-derived subfolders; point to the new skill |
| `.claude/skills/execute-tech-debt-plan/SKILL.md` | Modify | Order-aware selection and warning; preserve PRD subfolder on completion |

## Pre-flight: pre-existing uncommitted edits

`author-tech-debt-plan/SKILL.md` and `execute-tech-debt-plan/SKILL.md` already carry the user's **uncommitted** "flatten the layout" edits (removal of the `<area>` subfolders). Committing either file in Tasks 2 or 3 would bundle those edits into the commit.

- [ ] **Step 1: Check status**

Run: `cd /c/Users/conor/workbench/mahjong-site && git status --short`
Expected: ` M .claude/skills/author-tech-debt-plan/SKILL.md`, ` M .claude/skills/execute-tech-debt-plan/SKILL.md`, `?? plans/` (plus anything new).

- [ ] **Step 2: Ask the user how to handle them**

Ask whether to (a) commit the flatten edits first as `docs: flatten tech-debt plan layout` and then proceed, or (b) let them ride along in the Task 2/3 commits. Do not commit them without an answer. Default recommendation: (a), so the history stays clean.

---

### Task 1: Create the prd-to-tech-debt-plan skill

**Files:**
- Create: `.claude/skills/prd-to-tech-debt-plan/SKILL.md`
- Create: `.claude/skills/prd-to-tech-debt-plan/readme-template.md`

- [ ] **Step 1: Confirm the skill does not exist yet (the "failing test")**

Run: `ls /c/Users/conor/workbench/mahjong-site/.claude/skills/prd-to-tech-debt-plan 2>&1`
Expected: `No such file or directory`

- [ ] **Step 2: Create `readme-template.md`**

Write `.claude/skills/prd-to-tech-debt-plan/readme-template.md` with exactly:

````markdown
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
````

- [ ] **Step 3: Create `SKILL.md`**

Write `.claude/skills/prd-to-tech-debt-plan/SKILL.md` with exactly:

````markdown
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
````

- [ ] **Step 4: Verify structure**

Run: `cd /c/Users/conor/workbench/mahjong-site && head -4 .claude/skills/prd-to-tech-debt-plan/SKILL.md && grep -c '^### Step' .claude/skills/prd-to-tech-debt-plan/SKILL.md && ls .claude/skills/prd-to-tech-debt-plan`
Expected: frontmatter with `name: prd-to-tech-debt-plan`, step count `6`, and both `SKILL.md` and `readme-template.md` listed.

- [ ] **Step 5: Verify no placeholders leaked**

Run: `grep -nE 'TBD|TODO|FIXME' .claude/skills/prd-to-tech-debt-plan/*.md || echo clean`
Expected: `clean`

- [ ] **Step 6: Commit**

```bash
git add .claude/skills/prd-to-tech-debt-plan/SKILL.md .claude/skills/prd-to-tech-debt-plan/readme-template.md
git commit -m "feat: add prd-to-tech-debt-plan skill

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Amend author-tech-debt-plan

**Files:**
- Modify: `.claude/skills/author-tech-debt-plan/SKILL.md` (Step 4 and Common Mistakes)

Read the file first; line numbers shift with the pre-flight decision.

- [ ] **Step 1: Confirm the old rule is present (the "failing test")**

Run: `grep -n 'do not create subdirectories\|Creating subfolders' .claude/skills/author-tech-debt-plan/SKILL.md`
Expected: two matches (Step 4 and Common Mistakes).

- [ ] **Step 2: Edit Step 4**

Replace

```
Write directly to: `docs/tech-debt/<slug>.md` — do not create subdirectories.
```

with

```
Write directly to: `docs/tech-debt/<slug>.md` — single plans live flat; do not create subdirectories. The only exception is plans generated from a PRD, which `/prd-to-tech-debt-plan` places in `docs/tech-debt/<prd-slug>/NN-<slug>.md`. If the work is a slice of a whole PRD, suggest that skill instead.
```

- [ ] **Step 3: Edit Common Mistakes**

Replace

```
- **Creating subfolders** — plans live flat in `docs/tech-debt/`; do not categorize into subdirectories
```

with

```
- **Creating subfolders** — single plans live flat in `docs/tech-debt/`; do not categorize into subdirectories. PRD-derived folders are created only by `/prd-to-tech-debt-plan`
```

- [ ] **Step 4: Verify**

Run: `grep -n 'prd-to-tech-debt-plan' .claude/skills/author-tech-debt-plan/SKILL.md`
Expected: two matches (Step 4 and Common Mistakes).

- [ ] **Step 5: Commit (see Pre-flight for what this includes)**

```bash
git add .claude/skills/author-tech-debt-plan/SKILL.md
git commit -m "docs: allow PRD-derived plan folders in author-tech-debt-plan

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Amend execute-tech-debt-plan

**Files:**
- Modify: `.claude/skills/execute-tech-debt-plan/SKILL.md` (Step 1, Step 5 prompt, Step 6, Non-Goals)

Read the file first, then apply each edit with exact-string replacement.

- [ ] **Step 1: Confirm the current behavior (the "failing test")**

Run: `grep -c 'completed-tech-debt/<filename>' .claude/skills/execute-tech-debt-plan/SKILL.md; grep -c 'numeric prefix' .claude/skills/execute-tech-debt-plan/SKILL.md`
Expected: a count of at least 3 for the first, `0` for the second.

- [ ] **Step 2: Add a destination rule after the "Input" section**

Insert this section immediately before `## Workflow`:

```markdown
## Completed destination

Compute `<completed-path>` once, from the resolved path, and use it everywhere below:

- Plan directly in `docs/tech-debt/` (flat) → `docs/completed-tech-debt/<filename>`
- Plan inside a subfolder, `docs/tech-debt/<folder>/<filename>` (a PRD folder from `/prd-to-tech-debt-plan`, or a legacy area folder) → `docs/completed-tech-debt/<folder>/<filename>`, creating the folder if needed. The folder name is preserved so grouping and the numeric prefix survive and filenames cannot collide.
```

- [ ] **Step 3: Make selection order-aware (Step 1)**

In Step 1, under "No path provided", replace

```
3. Collect all docs where state is `New`
```

with

```
3. Collect all docs where state is `New`, sorted by folder then numeric filename prefix (`01-`, `02-`, …); plans without a prefix sort after prefixed ones
```

Then, after the numbered list in Step 1 (before `### Step 2`), add:

```markdown
**Order check (applies to a provided path too):** if the resolved plan's filename starts with a number `NN-` and its folder contains plans with a lower number whose state is not `Complete` (also check `docs/completed-tech-debt/<folder>/` — a plan found there counts as `Complete`), warn which earlier plans are outstanding and ask via `AskUserQuestion`: **Run anyway** or **Pick an earlier plan**. Plans that share the same number do not block each other. The order is advisory, never blocking.
```

- [ ] **Step 4: Update the Step 5 delegated prompt**

In the Step 5 quoted prompt, replace the text

```
(2) move `<resolved-path>` to `docs/completed-tech-debt/<filename>` (same filename, no subdirectory), creating `docs/completed-tech-debt/` if it doesn't exist;
```

with

```
(2) move `<resolved-path>` to `<completed-path>` (computed per the "Completed destination" rule: same filename, preserving any `docs/tech-debt/<folder>/` subfolder), creating the destination directory if it doesn't exist;
```

and in the same prompt replace `docs: complete tech-debt <filename>` with `docs: complete tech-debt <folder>/<filename>` when a folder applies (keep `<filename>` alone for flat plans) by changing the phrase

```
with a message like `docs: complete tech-debt <filename>`
```

to

```
with a message like `docs: complete tech-debt <filename>` (prefix the filename with `<folder>/` for plans inside a subfolder)
```

- [ ] **Step 5: Update Step 6 (safety net)**

Replace the location-check block

```
2. **Location check:** If the file is still under `docs/tech-debt/`, move it to `docs/completed-tech-debt/<filename>`, creating the destination directory if it doesn't exist:
   ```bash
   mkdir -p docs/completed-tech-debt
   mv <resolved-path> docs/completed-tech-debt/<filename>
   ```
```

with

```
2. **Location check:** If the file is still under `docs/tech-debt/`, move it to `<completed-path>`, creating the destination directory if it doesn't exist:
   ```bash
   mkdir -p "$(dirname <completed-path>)"
   mv <resolved-path> <completed-path>
   ```
```

Replace the commit-check line

```
   git add <resolved-path> docs/completed-tech-debt/<filename>
```

with

```
   git add <resolved-path> <completed-path>
```

Also change the State-check parenthetical `(check both `docs/tech-debt/` and `docs/completed-tech-debt/` locations)` to `(check both the original path and `<completed-path>`)`, and the Step 7 success line `✓ docs/completed-tech-debt/<file>.md → Complete` to `✓ <completed-path> → Complete`.

- [ ] **Step 6: Extend Non-Goals**

Replace

```
- Does not move docs to `docs/completed-tech-debt/` until `## State` reaches `Complete`
```

with

```
- Does not move docs to `docs/completed-tech-debt/` until `## State` reaches `Complete`
- Does not block on plan order; the order check only warns
```

- [ ] **Step 7: Verify**

Run:

```bash
cd /c/Users/conor/workbench/mahjong-site
grep -c '<completed-path>' .claude/skills/execute-tech-debt-plan/SKILL.md
grep -n 'Completed destination\|Order check' .claude/skills/execute-tech-debt-plan/SKILL.md
grep -n 'docs/completed-tech-debt/<filename>' .claude/skills/execute-tech-debt-plan/SKILL.md
```

Expected: first count at least 6; both new headings found; the third command matches only inside the "Completed destination" rule (the flat-case bullet), nowhere else.

- [ ] **Step 8: Commit (see Pre-flight for what this includes)**

```bash
git add .claude/skills/execute-tech-debt-plan/SKILL.md
git commit -m "docs: make execute-tech-debt-plan order-aware and preserve PRD folders

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Dry-run the new skill

**Files:** none created; this validates Tasks 1–3 against a real PRD without writing plan files.

- [ ] **Step 1: Confirm the skill is discoverable**

Start a fresh session in the repo (skills load at session start) and check that `prd-to-tech-debt-plan` appears in the skill list. If it does not, check that `SKILL.md` frontmatter `name` matches the folder.

- [ ] **Step 2: Run to the outline gate**

Run: `/prd-to-tech-debt-plan plans/limited-flair-gacha/prd.md`

Expected behavior, checked off one by one:
- It derives `limited-flair-gacha` as the slug and finds no existing `docs/tech-debt/limited-flair-gacha/`.
- It surfaces any blocking open questions from the PRD instead of guessing.
- It explores real code and presents an outline with tiers, per-plan one-liners, and a coverage map covering every goal in PRD section 2.
- No PRD Non-Goal (pets, quests, real-money purchases, sell-back, banner admin screen, multi-pull) appears in any plan.
- It stops and waits for approval.

- [ ] **Step 3: Reject the outline**

Reply with a change (for example, "merge the first two plans"). Expected: it re-presents the outline and still writes nothing.

- [ ] **Step 4: Approve and inspect the output**

Approve. Then run:

```bash
cd /c/Users/conor/workbench/mahjong-site
ls docs/tech-debt/limited-flair-gacha
grep -L '^## State' docs/tech-debt/limited-flair-gacha/[0-9]*.md || echo "all plans have State"
grep -A2 '^## State' docs/tech-debt/limited-flair-gacha/[0-9]*.md | grep -c '^.*New$'
```

Expected: `README.md` plus `NN-*.md` files; every plan has `## State` with `New`; at least one tie (two files with the same prefix) if the PRD has independent slices.

- [ ] **Step 5: Verify execute-tech-debt-plan order handling (no implementation)**

Run `/execute-tech-debt-plan` with the path of a tier-02 plan while tier-01 is still `New`. Expected: the order-check warning appears with **Run anyway** / **Pick an earlier plan**. Choose **Pick an earlier plan** and stop there; do not run an implementation.

- [ ] **Step 6: Clean up the dry-run output**

The generated folder is a test artifact unless the user wants to keep it. Ask the user: keep `docs/tech-debt/limited-flair-gacha/` for real use, or delete it. If deleting: `rm -r docs/tech-debt/limited-flair-gacha`. Do not commit it either way unless they say so.

---

## Self-Review

**Spec coverage**

| Spec requirement | Task |
|------------------|------|
| Output `docs/tech-debt/<prd-slug>/NN-<slug>.md` + `README.md` | Task 1 Step 3 (Output, Step 5) |
| Same number = tie | Task 1 Step 3 (Step 4, Common Mistakes) |
| README with tiers, purposes, rationale, coverage map | Task 1 Step 2 |
| Single outline approval gate, then write all | Task 1 Step 3 (Steps 4–5) |
| Inline, reuse author template by reference | Task 1 Step 3 (Step 5) |
| Resolve PRD, extend/abort on existing folder, never overwrite | Task 1 Step 3 (Step 1) |
| Flag blocking open questions | Task 1 Step 3 (Step 2) |
| Coverage-map block on uncovered items | Task 1 Step 3 (Step 4) |
| Report with first command | Task 1 Step 3 (Step 6) |
| Amend author-tech-debt-plan | Task 2 |
| Execute: completed path preserves PRD folder (prompt + Step 6) | Task 3 Steps 2, 4, 5 |
| Execute: sort by prefix, advisory warning | Task 3 Step 3 |
| Non-goals (no run, no PRD edit, no dependency fields) | Task 1 Step 3 (Non-Goals) |

**Placeholder scan:** the only brace-style placeholders (`{slug}`, `{prd-slug}`) are inside `readme-template.md`, which is intentionally a template.

**Consistency:** `<completed-path>` is defined once (Task 3 Step 2) and used in Steps 4–5. The filename pattern `NN-<slug>.md` and slug `<prd-slug>` match across the skill, README template, and spec. The skill intentionally does not commit its output, matching the spec's "user reviews in git first".
