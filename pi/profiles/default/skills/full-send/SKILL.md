---
name: full-send
description: Workflow for the explicit /full-send command. Complete an agreed task with implementation, testing, review and fixes, without a PR lifecycle.
disable-model-invocation: true
---

# Full send

`/full-send <task>` starts a same-session goal with scoped local preapproval; bare `/full-send` arms or resumes an incomplete goal. Plain chat and `/skill:full-send` do not arm it. Questions, blockers, budgets and interruption suspend preapproval; `/goal resume` resumes it, and `/full-send off` disarms without cancellation. Use `goal_control` for acceptance and completion, not a final reply. See [goal commands](../../docs/goal.md#full-send).

- Scoped preapproval covers local implementation, necessary dependencies/fixtures, dev server/app runs, browser and screenshot verification, and demonstrated task fixes. Complete commits/local integration when in the agreed workflow. Push, rewrite, deployment, production changes, user data deletion and out-of-scope work require separate authority; existing explicit grants still apply.
- Obtain an independent read-only review through existing role routing, not a council. Follow existing finding triage and agreed rounds. No PR creation/management, queue, auto-merge, branch-publication or PR merge authority.
- Damage Control receives original goal authority separately. Preapproval is limited to the owning session/run, active goal and eligible local asks whose task membership the judge confirms. Children do not inherit it; it is not a sandbox. Hard blocks, human-only approvals, protected paths, disclosure, shell modes, frozen role limits, remote actions, unresolved targets and review failures are not bypassed. Native browser rules are unchanged. `/dc off` is separate; `/full-send off` does not change it. See [Damage Control](../../docs/damage-control-setup.md#operator-controls).
