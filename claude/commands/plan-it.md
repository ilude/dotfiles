---
description: "Context-to-plan crystallizer - distills conversation context into a self-contained, executable plan with parallel agents and validation gates"
argument-hint: "[additional context or constraints]"
---

# Save the current plan

Turn the conversation and optional `$ARGUMENTS` into `.specs/<slug>/plan.md`. Choose a new slug rather than overwriting an unrelated plan. If there is no substantive goal, ask for one. Do not execute the plan.

Use the team plan contract in `~/.dotfiles/claude/shared/plan-with-team-instructions.md`. Carry over agreed constraints, alternatives rejected, repository facts, and unresolved operator decisions. Include exact changed paths or scope boundaries, tasks with dependencies, and the Validation Contract. Do not infer approval or deploy authority from the discussion.

Report the saved path, open decisions, and the optional next commands: `/review-it <path>` and `/do-it <path>`.
