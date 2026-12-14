# Plan and run a team

Use `$ARGUMENTS`; ask for the task if empty. Check the project's actual constraints and check commands. Ask only about unresolved choices that affect scope, acceptance, or deployment.

## Plan contract

Write `.specs/<slug>/plan.md` with Objective, Constraints, Task Breakdown, Execution Waves, and Validation Contract. Include the problem, material alternatives, and any required manual checks. For each task specify owned paths, dependencies, expected result, and an executable check. Commands must match the target shell and installed tools. Include a Deployment Procedure only for live work, with expected outputs and what to do on failure.

Present the plan and ask whether to execute, edit first, or cancel. Reread revisions before running them.

## Team execution

- Check for active Claude teams before creating one; ask before replacing a team. For native teams use `TeamCreate`, then `TaskCreate` and `TaskUpdate` to assign tasks and `addBlockedBy` dependencies. If the active client lacks native teams, use its supported delegation and keep the same dependency order.
- Run independent builders in parallel with non-overlapping write paths. For Claude choose `builder-light` (mechanical), `builder` (routine), or `builder-heavy` (cross-cutting). Launch agents in the team with the applicable acceptance criteria.
- After each wave run a read-only validator: `validator` after lightweight work, `validator-heavy` after Sonnet or Opus builders. Resolve failed criteria and rerun relevant checks before starting dependent waves.
- Run the required final checks. If a deployment procedure exists, present it and ask whether to run now, leave it for the operator, or cancel. Confirm each step's outcome before the next and stop on failure. Skipped required deployment or manual acceptance stays pending.
- Summarize outcomes. Shut down native team members with `SendMessage` shutdown requests before `TeamDelete`. Set the `completed` date in frontmatter and move the plan to `.specs/archive/<slug>/` only after its required gates pass.
