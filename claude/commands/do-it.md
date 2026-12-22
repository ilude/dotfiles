---
description: Smart router that triages tasks by complexity - single agent for simple work, auto-team for medium, full planning for complex
argument-hint: <task description or path to .specs/*/plan.md>
---

# Task router

Use `$ARGUMENTS`; ask for a task if empty.

- Existing `plan.md`: read it and execute its tasks using the Team execution section of `~/.dotfiles/claude/shared/plan-with-team-instructions.md`. Do not rewrite the plan or repeat its approval gate just to run it.
- Simple (usually 1-2 files): dispatch one appropriate builder or domain specialist with the change boundary and repository checks. No team.
- Medium (usually 3-5 files): resolve material questions, write the team plan, and execute without a separate plan-approval gate.
- Complex (cross-cutting or usually 6+ files): follow the full team workflow, including user approval before execution.

Native Claude roles include `builder-light`, `builder`, `builder-heavy`, language specialists, and validators. Use the active client's routing for generic or delegated work. Do not silently switch providers or claim native team support on another client.

Honor the plan's Validation Contract. For older plans use the repository's aggregate validation if available (`make check` in dotfiles). Use the same deployment gate as the team workflow. Report changed paths, checks, and unresolved manual or deployment requirements. Do not mark or archive an incomplete plan.
