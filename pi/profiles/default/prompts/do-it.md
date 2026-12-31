---
description: Complete a plan in its task worktree, archive and commit it, then merge unless disabled
argument-hint: "[--no-merge] [plan-path]"
---

Execute only the selected plan; no new planning or review phase.

Invocation: $ARGUMENTS

Accept optional `--no-merge` before or after one plan path or spec name. Resolve relative paths from invocation cwd and spec names from the owning repository's `.specs/`; no selector means the conversation's plan. Ask if missing, ambiguous or invalid.

This invocation authorizes implementation, local task commits and, unless `--no-merge`, local integration. Deployment requires authorization from the conversation or plan. Follow Working preferences for push authorization. Do not change settled intent, scope or acceptance. Ask before resolving consequential choices the plan leaves open.

1. Use matching runtime-issued task and origin coordinates without creating another worktree. Otherwise create/resume the dedicated task worktree/branch and record/use its originating checkout and branch. Resolve unknown targets; do not assume `main`. Preparation does not initialize or implement submodules. Preserve each module's independent ownership and commit/integration boundary.
2. Finish settled tasks and agreed checks. Record remaining blockers in the plan; operator manual/live checks are a verification limit, not a closeout blocker. Move the entire spec to `.specs/archive/<stub>/`, fix links and commit the archive with the task changes. Do not mark completed yet.
3. With `--no-merge`, retain the committed task worktree and skip all mutating Integrator closeout. Otherwise dispatch one Integrator after the task commit, from the recorded target checkout. Use `closeout_successor` action `launch` only for a runtime-issued prepared Herdr run; otherwise use ordinary role dispatch. Supply exactly one JSON object in `<pi-closeout-manifest>...</pi-closeout-manifest>` with `repositoryRoot`, `targetCheckout`, `targetBranch`, `taskWorktree`, `taskBranch`, `taskCommit`, `archivedPlanPath`, `activeSpecStub`, `noMerge`, `completedDate`, and `integrationEvidence`; add `targetStartingCommit` when known. Paths are absolute except `archivedPlanPath` (`.specs/archive/<activeSpecStub>/plan.md`). Commit IDs may be unique hex abbreviations of at least seven characters. The runtime consumes the envelope.
4. Ordinary closeout returns to the parent for questions, authorized push/deployment, and final reporting. In prepared Herdr closeout, use `closeout_successor inspect` for readiness and `message` for assignment facts. `INTEGRATION READY` is not whole-run completion. Finish authorized orchestrator obligations before `release` for the exact originating session. The same-tab successor owns questions, cleanup after observed retirement and the final report. Do not duplicate its report, manually stop panes or mutate its target concurrently. Blocked integration preserves both panes and the worktree. Post-integration retirement/removal failure is cleanup pending, not rollback.

Lead with exactly one outcome label; use the stated color symbol plus text, never color alone:

- Green circle, **COMPLETED**: agreed checks passed, target integration and completion metadata committed, worktree cleanup verified.
- Red circle, **NOT COMPLETE: MERGE BLOCKED**.
- Red circle, **NOT COMPLETE: USER INPUT REQUIRED**.
- Blue circle, **IMPLEMENTED: MERGE SKIPPED AS REQUESTED**: committed task worktree intentionally retained.
- Yellow circle, **CLEANUP PENDING**: changes are on the target; identify the retained path.

For blocked or pending outcomes put **Reason** and **Action needed** before successes. Report verification, spec path, task/target commits and integration state. These labels are not plan-frontmatter states.
