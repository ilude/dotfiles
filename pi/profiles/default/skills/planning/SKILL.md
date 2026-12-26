---
name: planning
description: Create, review, or explicitly revise standalone implementation plans in .specs.
---

# Planning

Planning does not authorize execution, and questions do not authorize rewriting a plan.

- Put the canonical plan at `REPO_ROOT/.specs/<kebab-case-stub>/plan.md` using the [template](references/plan-template.md); retain its frontmatter. Cross-repository work uses one coordinating plan with each owning repository named.
- Write for each destination repository's audience from the first draft through closeout. Use its instructions and publishing conventions; if visibility is unclear, keep the plan portable. Separate shareable decisions, tasks and verification outcomes from private inventory, local overrides and raw receipts. Refer to the authorized owner or lookup procedure instead of copying values. When revising mixed notes, preserve the original privately before separating publishable content; ask only if authority, destination or meaning is unclear.
- Keep only context needed to restart: settled scope, named checkbox tasks, paths/contracts, prerequisite results and finite checks. Size ordinary tasks for one Luna context, including investigation and validation. Strategist owns staffing; follow the existing [delegation policy](../../docs/subagents.md#roles-guidance-and-councils).
- Record blockers with owner and next action. Operator manual/live testing is a verification limit, not an implementation or closeout blocker. When Pi profile matters, distinguish verified planning profile, intended execution profile and actual run evidence.
- Do not dump routine evidence or inventories into `.specs/archive/`. For plans executed with `/do-it`, link the [owning prompt](../../prompts/do-it.md) instead of restating its task checkout, archive or closeout mechanics.
