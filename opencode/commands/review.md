---
description: Review plan files for issues, ambiguities, and unclear instructions using parent-model subagents
argument-hint: [path/to/plan.md]
---

# Interactive plan review

1. Use explicit `$ARGUMENTS`, then `$1`, trimming whitespace and one matching pair of outer quotes. If unreadable, report the exact path and stop; do not fall back to discovery.
2. If neither is supplied, check `./plan.md`, then `./.specs/**/plan.md` under the current repository only. Exclude nested projects and submodules. If multiple candidates remain, ask the user to select from sorted paths.
3. Use the active client's routing to review the full plan. Verify path and command findings against the real repository. Group findings by root cause.
4. Present one issue at a time with the problem, goal, up to three distinct options and their trade-offs, and one recommendation. Wait for the user's choice before moving on. Keep review state in context; write a tracking file only if requested.
5. Default to review-then-apply. Apply accepted resolutions together after the last issue, then reread the plan and report Applied, Partially applied, or Blocked. In explicit analysis-only mode, leave the plan unchanged and report Not applied. If stopped mid-review, ask whether to apply accepted changes now or leave the plan untouched.
