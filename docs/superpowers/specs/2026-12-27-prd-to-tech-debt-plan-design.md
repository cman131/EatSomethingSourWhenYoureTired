# /prd-to-tech-debt-plan — Design

## Purpose

A skill that turns a PRD (`plans/<prd-slug>/prd.md`) into a folder of ordered tech-debt plan documents under `docs/tech-debt/<prd-slug>/`. Executing every plan in order fully completes the PRD. Each plan follows the `author-tech-debt-plan` template so `/execute-tech-debt-plan` can run it unchanged.

## Decisions

| Topic | Decision |
|-------|----------|
| Output layout | `docs/tech-debt/<prd-slug>/NN-<slug>.md` plus `README.md` |
| Ordering | Numeric filename prefix. The same number is a tie (tier); tied plans can run in parallel. |
| Index | `README.md` lists tiers, a one-line purpose per plan, ordering rationale, and a PRD-requirement coverage map. It has no `## State`, so execute's state scan skips it. |
| Approval | One gate: the outline. After approval, all plans and the README are written without per-plan review. |
| Writing approach | Inline and template-driven, reusing `author-tech-debt-plan`'s `tech-debt-template.md` and rules by reference. No subagents, so cross-plan references stay consistent. |

## Workflow

1. **Resolve PRD.** Use the path argument. With none, list `plans/*/prd.md` and ask. Derive `<prd-slug>` from the PRD's folder name. If `docs/tech-debt/<prd-slug>/` already exists, stop and ask whether to extend or abort. Never overwrite.
2. **Read and extract.** Read goals, requirements, user stories, and open questions. If unresolved open questions block decomposition, flag them to the user instead of guessing.
3. **Explore the code.** Find the models, routes, services, and components each requirement touches, with `file:line` evidence.
4. **Propose the outline (gate).** Show tiers (same number = tie), a title and one-liner per plan, and a coverage map from every PRD goal/requirement to the plan that satisfies it. Slicing rules: each plan is independently shippable and testable; schema/migrations first; backend before the frontend that consumes it. Wait for approval or edits.
5. **Write.** One file per plan at `docs/tech-debt/<prd-slug>/NN-<slug>.md` using the template, State `New`. Titles carry no numeric prefix; `NN-` appears only in the filename. Zero-pad to two digits. Then write `README.md`.
6. **Report.** Print the folder, the plan and tier counts, and the first command: `/execute-tech-debt-plan docs/tech-debt/<prd-slug>/01-<slug>.md`.

## Changes to existing skills

- **`author-tech-debt-plan`**: replace "do not create subdirectories" with: single plans go flat in `docs/tech-debt/`; plans derived from a PRD go in `docs/tech-debt/<prd-slug>/` via `/prd-to-tech-debt-plan`.
- **`execute-tech-debt-plan`**:
  - When the resolved path is inside a PRD subfolder, move it on completion to `docs/completed-tech-debt/<prd-slug>/<filename>` rather than flat (keeps grouping, avoids filename collisions). This applies to the delegated prompt and to Step 6.
  - When choosing from the `New` list, sort by numeric prefix. If a lower-numbered plan in the same folder is not `Complete`, warn the user. The order is advisory, not blocking.

## Non-goals

- Does not implement or run any plan.
- Does not edit the PRD.
- Does not add dependency fields or new sections to plan docs.

## Error handling

- PRD missing or unreadable: stop and report.
- Output folder exists: ask extend or abort.
- Blocking open questions in the PRD: surface them before the outline.
- A requirement with no covering plan: the outline gate blocks until the coverage map is complete.
