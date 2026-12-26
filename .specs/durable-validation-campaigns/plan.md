---
created: 2026-12-25
status: draft
completed: null
---

# Resume a two-job Hatchery campaign across crashes and operator handoffs

## Goal and scope

Decide whether Restate, Temporal, Golem or the existing tools best support one real multi-job process. A client starts validation, disconnects, and another authorized client inspects the evidence and decides whether to run the second job. Neither an agent nor a disposable worker needs to stay active during approval.

Planning only. No implementation, Git operations, allocation or rollout authorized. Do not replace the dispatcher, Onclave broker, task protocol or Hermes scheduler. No general workflow DSL, Blood port, production migration or new Telegram bridge. Test TypeScript across all candidates to isolate the runtime decision.

## Fresh-context handoff

Paths relative to dotfiles. Read applicable AGENTS.md files and [delegation policy](../../pi/profiles/default/docs/subagents.md#roles-guidance-and-councils). Planning profile: default Pi in T3. If using `/do-it`, follow [its prompt](../../pi/profiles/default/prompts/do-it.md). Preserve other work and Onclave's existing branch. All trial paths below are proposed.

- `modules/hatchery/docs/jobs.md`, `runner/src/jobs/{store,dispatcher,cli}.ts` within Hatchery: controller-local inputs and outputs, persistent job IDs, same normalized request and captured bytes return the same job, changed content conflicts. Dispatcher already handles disconnection, collection and release. Dependencies are not built in.
- `modules/onclave/services/core/src/tasks.ts`, `packages/envelope` and `extensions/onclave-pi` within Onclave: core owns public state, authentication and audit. Independent task events are not channel messages. Do not assume a campaign API exists.
- `pi/profiles/default/skills/hermes/SKILL.md`: Hermes owns scheduled routines and Telegram alerts. A fresh CLI call is not a continuing conversation. Dotfiles owns client wiring, not business logic. Private `~/homelab-config` owns live placement and BWS bindings. No live inventory in trial artifacts.

## Decisions and implementation contract

Keep the comparison in ignored `.tmp/durable-campaigns/` (trial root). No production dependency until selection. Freeze one fixture and an external test protocol, not a common orchestration library. Use the same small controller-side test adapter for all candidates. Expose only submit/status for fixed job fixtures and result metadata, not arbitrary shell access. Record adapter overhead separately and note which engines could invoke the CLI directly.

- Start by campaign ID and immutable fixture revision. Submit job A, collect and check a known output digest, confirm release, await a decision bound to campaign and digest, then submit B only on approval. B checks that artifact; return both IDs, outcomes and digest. A failed check, rejection or cancellation prevents later submissions. For in-flight cancellation observe existing work through release or report held worker/action required; do not infer VM destruction from runtime cancellation.
- Stable IDs such as `trial-<engine>-<run>-a` and `-b` survive retries. Keep controller input bytes and paths stable. After a lost response query `hatchery jobs status <id>` and reconcile; retry only the identical `hatchery jobs submit --id <id> --request <file>`. Changed content conflicts. A deliberate rerun uses a fresh ID. Do not equate one job row with one actual execution.
- Expose start, status, decide and cancel to the test driver. Accept a decision once; identical repeats return the recorded outcome, conflicting or stale decisions fail. Runtime owns progress, Hatchery owns worker truth. No exactly-once promise for third-party messages or model calls.

## Candidate hypotheses, not benchmark results

- [Restate workflows](https://docs.restate.dev/develop/ts/workflows) look like the smallest change for a TypeScript service with an approval handler. Measure the cost of keeping [old deployments](https://docs.restate.dev/operate/versioning) reachable for suspended work.
- [Temporal](https://docs.temporal.io/develop/typescript/workflows/basics) separates deterministic decisions from Activities, a good fit for controller-local CLI execution. Compare [self-hosting](https://docs.temporal.io/self-hosted-guide/deployment) and [workflow upgrades](https://docs.temporal.io/develop/typescript/workflows/versioning) against the value of replay and execution history.
- [Golem actors](https://learn.golem.cloud/v1.6/concepts/agent-lifecycle) add sandboxed component execution, attractive if future workloads need persistent per-entity code. Test [in-flight HTTP retries](https://learn.golem.cloud/v1.6/concepts/durable-execution) at the same boundary. A sandbox does not replace Hatchery VM isolation.

## Execution guidance

Strategist assigns one bounded task per worker. Run T2-T5 concurrently after T1; each writes only its own directory. One validator runs the frozen matrix on each build sequentially to avoid load interference. Parent integrates evidence and owns the decision report. Steward triages post-implementation review findings only. A blocked candidate does not stop the others.

## Tasks

- [ ] **T1: Freeze the campaign fixture and baseline**
  - Depends on: operator authorization for an isolated trial and a disposable target. Own `contract/` under trial root. Pin versions, identical Linux resource limits, persistent disk, equal setup budget agreed before starting, fixture bytes and test commands. Run the two CLI jobs manually with a recorded decision between them. Count operator interventions and recovery steps. Verify identical resubmission and changed-input conflict against the controller. Done when the manual baseline and expected state transitions are reproducible. Evidence: not started.
- [ ] **T2: Build an independent failure driver**
  - Depends on T1. Own `driver/`. Implement the fixed adapter and matrix below. Record attempts separately from actual launches, process exits, outputs and worker release using controller and worker evidence. Verify intentional response loss happens after admission and that a duplicate launch in a test trace fails the check. Done when the driver detects both conditions without runtime-specific assertions. Evidence: not started.
- [ ] **T3: Restate candidate**
  - Depends on T1. Own `restate/`. Key a TypeScript Workflow by campaign, journal external calls, wait on a durable decision promise. Persist server storage and retain the old endpoint for an in-flight version. Verify a second client can finish a suspended run after restart. Evidence: not started.
- [ ] **T4: Temporal candidate**
  - Depends on T1. Own `temporal/`. Use a deterministic Workflow, Activities for I/O and a Signal or Update for decisions. Include persistent server database and worker in costs. Demonstrate compatible replay or version routing. Verify the same restart and second-client finish. Evidence: not started.
- [ ] **T5: Golem candidate**
  - Depends on T1. Own `golem/`. Compile a TypeScript component, use a named actor and a supported durable decision mechanism that does not block delivery to itself. Include Wasm build, permissions, storage and host integration costs. Verify the same restart and second-client finish. Evidence: not started.
- [ ] **T6: Compare recovery and maintenance**
  - Depends on T2 and each available T3-T5 build. Run the matrix, record unavailable cases separately from failures, compare with T1. Remove only trial-owned allocations after recording held resources. Done when each candidate has evidence or a specific blocker and a recommendation including no adoption. Evidence: not started.
- [ ] **T7: Integrate only the selected campaign**
  - Conditional on operator acceptance of T6 and separate implementation authorization. Onclave owns a narrow authenticated campaign API and selected runtime integration in `services/core`, with operation IDs, decision authorization and audit. Verify unauthorized and stale decisions never submit B, and status agrees with controller evidence. No change to Hatchery job semantics. Evidence: not started.
- [ ] **T8: Exercise the operator handoff**
  - Depends on T7. Onclave's `extensions/onclave-pi` owns Pi access. Use a separately authorized Hermes client for status and notification; no conversational text grants approval. Start from Pi, disconnect, read status from Hermes, approve through an authorized client, and recover the final evidence from a fresh session. Verify rejection also prevents B. Record unavailable live access rather than substituting a mock result. Evidence: not started.

## Validation and stopping point

Run each case from a fresh ID with a finite timeout recorded in T1. Use real controller jobs for the lost-response and handoff cases. Label any simulated cases. No host-loss or HA claims from process restarts.

| Case | Required observation |
| --- | --- |
| Concurrent starts, then changed input | One A execution; conflicting reuse rejected |
| Drop accepted submit response, kill coordinator, restart | Same job recovered; launch and result evidence show no repeated work |
| Disconnect client and restart runtime and app during approval | A released, no B or live agent needed; fresh client sees same digest |
| Approve twice, then contradict; separately reject, cancel and fail A | One B only on approval; no later work on other paths; held resources visible |
| Start v1, deploy changed v2 while waiting | Old run completes under documented semantics; fresh run uses v2 |

Reject unsafe candidates. Among passing options compare operator recovery steps, time to recover, idle memory and disk growth, services to back up, version coexistence and integration code. Prefer the simplest option that removes manual recovery versus T1. If none does, retain current tooling. Do not treat local developer defaults as production configurations.

Status: draft. Next: operator decides whether to authorize T1-T6. Stop after the comparison; T7-T8 are conditional. No runtime, deployment or live integration verified. A production rollout would require separate site composition, restore and rollback decisions. No change to existing routines or infrastructure during planning.
