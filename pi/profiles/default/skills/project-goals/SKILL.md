---
name: project-goals
description: Answer "is this good enough?" with the repo's numbers in docs/goals.md. Use when defining done, judging whether a change is better, or when asked to set up or re-measure a repo's goals.
---

# Project goals

Give the project one number that says it works, plus one number per main part. Each comes with how it's measured and today's value, so the agent can try, measure and try again instead of guessing.

## Use
1. Read `docs/goals.md`. Before and after a change, run the measure for each goal the change touches. Report before → after.
2. "Better" means a goal moved, or held while the change did what was asked. If no goal covers the change, say "no measure" instead of claiming it improved.
3. Don't change a target or invent a new one by yourself. Only the user's instructions set acceptance (same rule as [goal.md](../../docs/goal.md#scope-and-continuation)). Propose new targets as changes for approval.

## Bootstrap or re-measure (only when asked)
1. List the main parts from the repo layout, its AGENTS.md and existing checks (just/make targets, CI, test scripts).
2. For each part, pick a number a person would care about and a read-only command that measures it. Prefer existing scripts and CI over new tooling.
3. Run the measures now (read-only) and record today's value and the date. If a measure would need writes or live changes, write the command and mark it "not run".
4. Propose targets. The user approves them.

## Format (docs/goals.md)
```
## Project: <one-line goal>
- Number: <what> | Today: <value> (<date>) | Target: <value>
- Measure: `<command>`

## <subsystem>
- Number: ... | Today: ... | Target: ...
- Measure: `<command>`
- Note: <what the number does not prove>
```

## Owned elsewhere
Long try/measure loops with budgets: `/goal` ([goal.md](../../docs/goal.md)). Whether a change added unrequested work: [intent-review](../intent-review/SKILL.md). Test strategy: [testing](../testing/SKILL.md). Whether a new idea is worth building: [empirical-research](../empirical-research/SKILL.md).
