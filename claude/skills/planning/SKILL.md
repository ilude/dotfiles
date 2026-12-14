---
name: planning
description: Use for Claude plans under .specs, PRD tasks, and /plan-it, /plan-with-team, or /do-it handoffs.
---

# Planning

- Write implementation plans to `.specs/<slug>/plan.md`. Include goal, scope, constraints, affected paths, task dependencies, and observable acceptance criteria with the exact project checks. Include manual or deployment steps only if applicable.
- `/plan-it` records the current conversation without execution. `/plan-with-team` has an approval step; `/do-it` can execute an existing plan or choose a route for new work.
- Keep the `Validation Contract` in the plan, including any required aggregate checks or operator acceptance. A blocked or skipped required check is not completion. Do not produce raw evidence dumps or archive inventories.
