---
name: execute-tech-debt-plan
description: Use when working on a specific tech-debt plan document under docs/tech-debt/ and wanting to run it end-to-end with automatic state management (New → InProgress → Complete).
---

# Execute Tech-Debt Plan

Drives a tech-debt plan document from `New` to `Complete` while managing the `## State` field, then delegates implementation to `superpowers:using-superpowers`.

## Input

`$ARGUMENTS` — optional path to a doc under `docs/tech-debt/`. Example:

```
docs/tech-debt/ranked-season-hardcoded-90-days.md
```

If no path is given, the skill finds one for you.

## Completed destination

Compute `<completed-path>` once, from the resolved path, and use it everywhere below:

- Plan directly in `docs/tech-debt/` (flat) → `docs/completed-tech-debt/<filename>`
- Plan inside a subfolder, `docs/tech-debt/<folder>/<filename>` (a PRD folder from `/prd-to-tech-debt-plan`, or a legacy area folder) → `docs/completed-tech-debt/<folder>/<filename>`, creating the folder if needed. The folder name is preserved so grouping and the numeric prefix survive and filenames cannot collide.

## Workflow

### Step 1 — Resolve target document

**Path provided:** Use it directly.

**No path provided:**
1. Glob `docs/tech-debt/**/*.md` (plans live flat in `docs/tech-debt/`; the recursive glob also catches any legacy plans still in subfolders)
2. Read `## State` from each file
3. Collect all docs where state is `New`, sorted by folder then numeric filename prefix (`01-`, `02-`, …); plans without a prefix sort after prefixed ones
4. If ≤10 results: present them via `AskUserQuestion` as selectable options
5. If >10 results: print a numbered list and ask the user to name one
6. If zero results: tell the user there are no `New` plans and exit

**Order check (applies to a provided path too):** if the resolved plan's filename starts with a number `NN-` and its folder contains plans with a lower number whose state is not `Complete` (also check `docs/completed-tech-debt/<folder>/` — a plan found there counts as `Complete`), warn which earlier plans are outstanding and ask via `AskUserQuestion`: **Run anyway** or **Pick an earlier plan**. Plans that share the same number do not block each other. The order is advisory, never blocking.

### Step 2 — Read and validate

Read the resolved document. Confirm it has a `## State` section. If not, stop and tell the user the file doesn't match the expected format — they may need to run `/author-tech-debt-plan` first.

### Step 3 — State guard

| Current state | Action |
|---------------|--------|
| `New` | Proceed |
| `InProgress` | Warn that a prior run may have been interrupted. Ask (via `AskUserQuestion`): **Resume from where it left off** or **Restart from scratch**. Either choice proceeds. |
| `Complete` | Warn that this plan is already marked done. Ask for explicit confirmation before continuing — it may have regressed. Only proceed if confirmed. |

### Step 4 — Flip to InProgress

Edit the document: replace the state line under `## State` from its current value to `InProgress`.

```
## State

InProgress
```

This single-line edit is the only modification made to the document before implementation begins.

Then commit and push it **before continuing**, so the `InProgress` claim is visible on the remote and is part of `HEAD` when the worktree is created in Step 5:

```bash
git add <resolved-path>
git commit -m "docs: start tech-debt <filename>"
git push
```

- Stage only the plan document — never `git add -A` or `git add .`.
- If the state was already `InProgress` (Resume/Restart from Step 3) there is nothing to commit — skip the commit and push.
- If the push fails (no upstream, rejected, offline), stop and report the error rather than continuing. If the branch has no upstream, use `git push -u origin <current-branch>`.

### Step 5 — Delegate to superpowers

Invoke `superpowers:using-superpowers` via the `Skill` tool with this prompt:

> **Before doing anything else, invoke `superpowers:using-git-worktrees` to create an isolated workspace for this tech-debt fix.**
>
> Implement the tech-debt plan at `<resolved-path>`. Its `## State` has been set to `InProgress` and that change is already committed and pushed. Read the full document — pay particular attention to `## Problem Details`, `## Suggested Fix`, and `## Related Files`. Use whatever superpowers apply (brainstorming, TDD, systematic-debugging, etc.) to complete the fix described in `## Suggested Fix`. **When `superpowers:finishing-a-development-branch` asks how to integrate the work, always choose: merge locally to master (do not open a PR, and do not push the implementation or completion commits — only the initial `InProgress` commit has been pushed). After the merge, remove the worktree using `git worktree remove <worktree-path>` (or `ExitWorktree` if the native tool is available). Your final four actions after all work is complete must be: (1) edit `<resolved-path>` and change `## State` from `InProgress` to `Complete`; (2) move `<resolved-path>` to `<completed-path>` (computed per the "Completed destination" rule: same filename, preserving any `docs/tech-debt/<folder>/` subfolder), creating the destination directory if it doesn't exist; (3) commit the document state change and file relocation with a message like `docs: complete tech-debt <filename>` (prefix the filename with `<folder>/` for plans inside a subfolder); (4) remove the worktree with `git worktree remove <worktree-path>` (or `ExitWorktree` if the native tool is available) — do this last so the worktree branch is merged and all commits are preserved before cleanup.**

> **Why this matters:** The `execute-tech-debt-plan` wrapper that set the state to `InProgress` cannot resume after a multi-turn workflow — this delegation is not a coroutine. You are responsible for the final state update, file move, and worktree removal.

### Step 6 — Verify state and location (safety net)

This step runs only if the implementation did not complete the final actions itself (e.g., the workflow was interrupted mid-run).

1. **State check:** Read the current `## State` value in the document (check both the original path and `<completed-path>`):
   - If already `Complete`: proceed to location check.
   - If still `InProgress`: edit the document to replace `InProgress` → `Complete`.

2. **Location check:** If the file is still under `docs/tech-debt/`, move it to `<completed-path>`, creating the destination directory if it doesn't exist:
   ```bash
   mkdir -p "$(dirname <completed-path>)"
   mv <resolved-path> <completed-path>
   ```

3. **Commit check:** If the state change and/or file move have not already been committed, stage and commit them:
   ```bash
   git add <resolved-path> <completed-path>
   git commit -m "docs: complete tech-debt <filename>"
   ```

**On abort or unrecoverable failure:** Leave `State` as `InProgress` and the file in place. Report what was done and what remains so the plan can be resumed later with `/execute-tech-debt-plan <path>`.

### Step 7 — Report

One-line summary:

```
✓ <completed-path> → Complete
  Changed: <brief description of what was fixed>
```

Or, if aborted:

```
⚠ <resolved-path> → InProgress (incomplete)
  Done: <what was completed>
  Remaining: <what was not completed>
```

## Document Format Reference

The expected format for a valid tech-debt plan:

```markdown
# Title

## State

New

## Summary

...

## Problem Details

...

## Impact

...

## Suggested Fix

...

## Related Files   ← optional

...
```

The `## State` section must contain exactly one of: `New`, `InProgress`, `Complete` (on the line immediately after `## State`, with a blank line above and below).

## Non-Goals

- Does not implement the fix itself — `superpowers:using-superpowers` does that
- Does not open PRs
- Does not modify any section of the document other than `## State`
- Does not move docs to `docs/completed-tech-debt/` until `## State` reaches `Complete`
- Does not block on plan order; the order check only warns
