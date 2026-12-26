---
created: YYYY-MM-DD
status: draft
completed: null
---

# <Outcome-oriented title>

## Goal and scope

- Requirements and settled decisions: <outcome and behavior to preserve>.
- Non-goals: <exclusions and deferred work>.
- Authorization: <what is authorized and any restrictions; planning alone authorizes no implementation or Git operations>.

Keep `status: draft` for unresolved consequential choices, an explicitly requested draft, or a blocker. Record the missing prerequisite, action owner, and next action.

## Fresh-context handoff

Paths are relative to <repository root> unless stated otherwise. Read applicable `AGENTS.md` files.

- Ownership and required reading: <repositories, boundaries and relevant paths>.
- Verified starting behavior and evidence limits: <current facts>.
- Work to preserve: <known overlapping changes>.
- Profile and workflow, if relevant: <portable profile and integration references; give a lookup procedure for private coordinates>. For `/do-it`, reference `pi/profiles/default/prompts/do-it.md` in dotfiles instead of duplicating it.

## Decisions and implementation contract

<Interfaces, defaults and behavior branches the tasks must preserve. Distinguish verified facts and settled decisions from proposals. Label future files as proposed.>

## Execution guidance

Follow [delegation policy](../../../docs/subagents.md#roles-guidance-and-councils): Strategist handles staffing, and Steward handles triage of post-implementation reviewer/validator findings, not initial planning. Continue independent tasks around blockers. Keep unapproved scope, checks and gates out of execution.

## Tasks

- [ ] **T1: <specific bounded outcome>**
  - Depends on: <none, or task IDs and exact prerequisite results>.
  - Parallel with: <independent tasks, if useful>.
  - Files/inputs: <existing/proposed paths and disjoint write ownership>.
  - Change: <bounded work, downstream contracts and any split hints>.
  - Verify: <finite command and cwd, or exact comparison and expected result>.
  - Done when: <observable result>.
  - Evidence: Not started.

## Validation and stopping point

- Status: <draft / ready / in progress / completed, or relevant pending state>.
- Completed work and evidence: <task IDs, actual profiles where relevant, and check results>.
- Next: <first actionable unchecked task, or none>.
- Blockers/open decisions: <issue, action owner and next action, or none>.
- Verification limits: <untested behavior and non-blocking operator checks>.
- Closeout: <only the obligations of the selected workflow>.
