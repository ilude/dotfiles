---
name: git-workflow
description: Sync Git checkouts and integrate branches while preserving existing work. Use for repository and submodule syncs, merges, conflicts, and post-merge cleanup.
---

# Git workflow

- Sync defaults to the remote branch and the submodule commits it records. Keep local commits reachable, verify both the branch and checkout, and do not publish or replace submodule pins without a request.
- The [Integrator skill](../plan-integration/SKILL.md) owns authorized `/do-it` closeout. `--no-merge` retains the committed task worktree. Separately authorized push/deployment belongs to the orchestrator.
- Outside that contract, stashing pre-existing work needs operator approval, which a direct instruction in the task already gives. Do not merge around local changes using `commit-tree`, `update-index`, or `update-ref`, or remove conflicts with broad checkout/restore.
- Use `git stash push --include-untracked -m "temporary pre-merge preservation: <plan>"` (no ignored files). Record `git rev-parse refs/stash` and verify what was captured. Merge separately. If blocked, preserve the stash without applying or deleting it.
- After successful merge, use `git stash apply <recorded-stash-commit>`, not pop. Verify restoration; drop only the exact verified stash entry. If restoration conflicts or identity is ambiguous, preserve the stash and report it.
