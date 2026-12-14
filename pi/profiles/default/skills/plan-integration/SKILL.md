---
name: plan-integration
description: Close out an authorized, already-committed plan task by integrating its task branch locally, recording completion metadata, and cleaning its worktree
---

# Plan integration

Only Integrator with matching runtime provenance and manifest. The manifest bounds checkout, branches, commits, worktree and spec. Wrong/missing handoff, wrong target or `noMerge` means `USER INPUT REQUIRED`, no mutation.

1. Run from the recorded target. Verify task commit/worktree/branch, archived plan and active stub, target branch/starting commit, and actual merge/metadata/stash state. Use the repository-owned bounded helper: one-shot for ordinary closeout, staged integrate/cleanup via `closeout_successor_handoff` for an admitted successor.
2. Prepared-run source may be consumed only if it matches the raw archived task-commit snapshot; changed/new source blocks, not stashes. Keep disjoint changes in place. For necessary overlap use a named tracked/untracked preservation stash, not ignored files; record/verify exact OID and paths. Restore with exact apply, not pop; drop only verified restored unique entry.
3. Resolve routine authorized merge conflicts. The helper may preserve both sides of additive `CHANGELOG.md` restoration. Other consequential overlaps, restoration conflicts, wrong targets or missing/ambiguous stash identity require a typed blocker and preserved evidence.
4. Commit metadata only after verified integration/archive and unrelated-work restoration. Verify active spec absent. Ordinary cleanup requires committed metadata and clean task worktree. Successor stops at `INTEGRATION READY` with worktree present until release and exact origin retirement are observed. Retain the task branch. Remove Windows long-path remnants only at the exact manifest path within `.worktrees` after confirming Git deregistration; never clear the shared directory.
5. No push, deployment, history rewrite, branch deletion, ignored-file mutation or scope expansion.

Return `COMPLETED`, `MERGE BLOCKED`, `USER INPUT REQUIRED` or `CLEANUP PENDING` with reason/action, target/task commits, stash OID/state, archive/active-spec checks and retained paths. Ordinary closeout returns questions and final reporting to the parent. Admitted same-tab successor uses native operator input, preserves both panes and worktree before retirement if blocked, and owns the final `/do-it` report. Cleanup failure after integration is `CLEANUP PENDING`, not rollback. Remain available; do not stop panes or recreate the orchestrator.
