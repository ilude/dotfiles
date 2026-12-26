---
created: 2026-12-25
status: in progress
completed: null
---

# Replace Hatchery with Blood and Golem in an isolated pilot

## Goal and scope

- Deliver a working replacement for Hatchery's implemented capabilities in an isolated lab. The operator entrypoint must drive deployed Golem actors authored in Blood. It must not call or fall back to the TypeScript runner, dispatcher, or Alchemy implementation for replacement behavior.
- Cover real worker lifecycle, jobs, templates, providers, and durable stacks. Derive the acceptance matrix from current implemented Hatchery features, not proposed recipe APIs or private production compositions. A passing subset is evidence, not acceptance.
- Execute in `pilots/hatchery-blood/` on the isolated T3 worktree, branch `feat/blood-pilot-integration`. Authorized scope includes the isolated runtime and real lab resource lifecycle. Do not cut over production, migrate production state, modify live controller or site configuration, use Temporal as a platform, edit submodules, or commit/push under this plan.

## Fresh-context handoff

- Read root `AGENTS.md` and Hatchery `AGENTS.md`, `README.md`, `docs/{PRD,architecture,decisions,jobs,templates,firecracker,release-acceptance-v1}.md`. Inventory `runner/src/{cli.ts,allocation.ts,expiry.ts,jobs,templates,guests,firecracker,api,stack}`, `runner/test/`, `experiments/alchemy-proxmox/` and `providers/technitium/`. Existing release evidence describes the reference, not this pilot.
- Source inspection and initial oracle baseline used Hatchery `b37e4ef2053ae9031816d7d45885ae815785ff4d`; dotfiles HEAD pinned `cfb45a21dfa066281b8060fc9fbef45cf68a207c` at inspection. Record actual revisions; do not silently substitute the gitlink or change it. Keep reference and replacement credentials, state and resource namespaces separate. Existing authorized inventory owns live bindings.
- Preserve the native pilot, its parity fixtures and previous run evidence. Planning used Pi default; execution is T3. Prior execution used Sol, Luna and Terra. For this pilot only, Sol, smaller models, Terra and Grok are permitted. Use Codex subscription first for GPT and X/Grok Build (`grok-build`) first for Grok; use native US Bedrock (`grok`) only on confirmed subscription exhaustion. Follow the [delegation policy](../../pi/profiles/default/docs/subagents.md#roles-guidance-and-councils): Strategist owns staffing and Steward triages post-implementation findings.

## Decisions and implementation contract

- **Runtime and boundary:** Use Blood for replacement semantics and deploy actual Golem actors. Verify the operator path against that deployment without the old implementation on the execution path. Existing Hatchery is allowed to bootstrap a disposable dev VM and to run the independent oracle; neither counts as replacement operation. Real replacement-created resources must be operable and removable through the replacement. No exactly-once promise for an external effect whose outcome cannot be confirmed.
- **Job identity:** Same ID plus normalized request and captured input identity returns the original record and revision, including terminal records; different identity conflicts. Normalize schedules and supported defaults, canonicalize object keys, retain array order and semantic destinations/options. Hash captured bytes rather than original input paths or generated staging names; tested explicit compute conflicts with omission. Captures survive source mutation; duplicate/conflict staging and terminal snapshots are cleaned without deleting identity.
- **Dispatch and recovery:** Atomic eligible claims ordered by due time and ID, no early starts or queued-action bypass, no duplicate start under contention or after restart. Running/unknown jobs and explicit terminal actions reconcile without fresh start. Persist worker identity and launch intent before the effect. Distinguish proven prelaunch rejection from a lost response; observe the same handle, and never relaunch merely because outcome is unknown. Retrieve after confirmed nonzero exit; retrieval failure holds the allocation. Verify cancellation, retrieval retry, explicit release and pending release recovery, including concurrent control intent and interrupted execution.
- **Acceptance:** Map implemented behavior to repeatable checks through the operator entrypoint and require real lab readback from the actual backends. An unsupported, skipped or blocked implemented capability remains open. Mocked calls, a native build, and actor deployment alone do not verify the replacement. Do not redefine passing criteria to fit a partial result.

## Tasks

- [x] **T1: Bootstrap and close out the original development VMs**
  - Evidence: Initial guest was incompatible and removed. Replacement Debian 13 x86-64-v3 guest ran a Clang/Blood 0.0.23 native hello build. Both allocations were destroyed and removal verified via Hatchery and Proxmox; timers inactive. This was dev bootstrap, not replacement resource verification.

- [x] **T2: Deliver the first native slice and record its oracle overlap**
  - Evidence: Final Linux run `.tmp/blood-toolchain/native-pilot.v8IrJOG8/`: all five hashes matched worktree before and after, `blood check` passed, native tests passed 2/2, and all three binaries ran. Separate-process runs verified durable reuse, conflicts and terminal resubmission without rewrite for the single-writer slice. Reference Linux suite passed 31/31 on Node 26.12.1 and pnpm 11.23.0; `.tmp/blood-oracle/jobstore-trace.observed.ndjson` additionally records explicit-compute conflict, due claims, and terminal reopen. The subsequent WSL run covered six shared cases under `parity/`. This evidence is limited to the observed comparisons, not Golem, concurrent claims or full Hatchery parity.

- [ ] **T3: Pin the full matrix and stage isolated execution**
  - Depends on: inspected reference and existing lab authority. Files: [acceptance matrix](acceptance.md), pilot parity fixtures and environment notes; no inventory in tracked files.
  - Change: Enumerate public operator actions and supported backends, variants and failure branches from source, tests and release acceptance. Give each row a reference case, replacement check and expected outcome. Provision a separate lab runtime or dev VM as needed and pin Blood/Golem versions. Confirm allowed Proxmox, local and remote Firecracker/KVM, Technitium and durable state endpoints. Record missing prerequisites and owner; continue independent work.
  - Evidence: KVM verified on the disposable development guest and isolated PVE 9.3.1 lab. Direct Firecracker smoke (`.tmp/blood-fc-lab/guest-smoke.log`) passed Linux SSH/sudo readiness and verified smoke teardown; it did not use the replacement. Technitium lab API is a fixture only. Full backend and state prerequisites remain open.
  - Verify/Done: Record oracle SHA and exact build/test/deploy commands; every implemented capability has an acceptance row and each lab dependency is verified or visibly blocked. No row passes based on this inventory.

- [ ] **T4: Deploy Blood-authored Golem actors and the replacement entrypoint**
  - Depends on: T3 runtime prerequisites. Files: pilot actor source, deployment, executable entrypoint and operator usage.
  - Change: Build and register Blood artifacts as Golem actors. Implement durable actor state, stable operation identities and reconciliation across actor/service interruption. Wire operator commands to the deployed actors.
  - Evidence: Golem 1.6.6 deployment, component revision 0. Independent live run `.tmp/blood-oracle/actor-acceptance/live-acceptance-577f9c8d1273439d.ndjson` passed 8/8 actor cases: identity, concurrent, due-order, cancel, stale, unknown, terminal and restart. Operator integration README separately reports real native CLI/provider against the actor, including fresh operator process and release retry. Neither establishes runtime service or provider restart recovery.
  - Verify/Done: Deploy in the lab, invoke from a fresh client with TypeScript/Alchemy replacement paths unavailable, restart the runtime or actor, and inspect the same persisted state. Capture actor version and invocation evidence.

- [ ] **T5: Replace real worker lifecycle**
  - Depends on: T3 lab compute and T4 entrypoint. Files: pilot compute modules and worker acceptance cases.
  - Verify/Done: Through the replacement, exercise create, readiness, status, execution with exit status, binary upload/download, retry/conflict, optional expiry/extension and repeatable destroy on Proxmox and local and remote Firecracker. Interrupt lifecycle operations and reconcile ownership, release and partial provisioning. Confirm targets and host resources independently, not only from actor state.

- [ ] **T6: Complete jobs parity under interruption and contention**
  - Depends on: T4 actors and T5 worker paths for live checks. Parallel: prepare matrix cases during T4/T5. Files: pilot jobs and job parity fixtures.
  - Verify/Done: Run shared reference/replacement cases for request normalization, staging and conflicts, atomic concurrent claims, due ordering, cancellation and concurrent actions, interruption across allocation/launch/observe/retrieve/release, same-handle recovery, incremental logs, nonzero output, held retrieval retry and explicit release. Include disposable and template jobs with their real supported worker paths (coordinate with T7); prove no duplicate launch with backend evidence and preserve output bytes. Controlled faults supplement real worker runs, not replace them.

- [ ] **T7: Replace template lifecycle and clone jobs**
  - Depends on: T4 and T5 Proxmox; coordinate job fixtures with T6. Files: pilot templates and guest paths, template acceptance cases.
  - Verify/Done: Cover implemented Linux image/template build, update, seal, catalog, linked/full clone, readiness, guest commands/transfers, backing protection and cleanup on the supported distributions. Exercise the implemented assisted Windows 11 template/clone path, Windows guest operations and template jobs including supported retention. Track experimental unattended Sysprep separately from supported behavior; do not claim it verified without a passing run.

- [ ] **T8: Replace providers and durable stacks**
  - Depends on: T3 lab provider/state access and T4. Files: pilot providers, stack execution, and isolated representative stack definitions/tests.
  - Verify/Done: Exercise implemented Proxmox VM/LXC and clone resource lifecycle; SSH and guest configuration, protected delivery, service readiness/restart; and Technitium record/shared configuration lifecycle. Run stack plan/apply/status/destroy, unchanged noop, controlled drift repair, adoption/ownership conflicts, dependency and Action behavior, and durable state/lease and interrupted-apply recovery. Verify independent compute, guest and DNS readback, no secret leakage, owned deletion and preservation of foreign/retained resources. Use the T3 matrix for every supported provider operation and stack contract; representative compositions do not waive uncovered rows.

- [ ] **T9: Run operator acceptance and close out the replacement lab**
  - Depends on: T4-T8 for acceptance; cleanup applies to created resources even if any task fails. Files: this plan's evidence and pilot acceptance results.
  - Verify/Done: Run the documented operator workflow from fresh client and state through the deployed actors without TS/Alchemy fallback. Compare the full T3 matrix against reference behaviors and record per-row pass/fail/blocked evidence. Destroy only pilot-owned worker, template, stack, DNS, state/runtime and bootstrap resources, using the replacement for its own resource lifecycle. Verify teardown independently against the lab backends and report anything left with owner and next action.

## Validation and stopping point

- Status: In progress. The bootstrap and initial native slice are delivered; T3-T9 are open. Golem revision 0 retained launch intent across a service restart. A separate local process-provider run verified automatic due dispatch, replacement of the native operator and a single worker launch. Cold deployment in isolated WSL passed the empty actor list and standalone provider smoke. Native Debian clones, DNS and versioned S3 stack tests have separate evidence, not full Golem operator acceptance. See [acceptance.md](acceptance.md) for the exact boundaries. Provider restart, integrated backend recovery, live Windows and final teardown remain open.
- Next: Execute T3 and start independent actor, worker and acceptance preparation in the isolated worktree. Continue through implementation and live validation; the plan is not the deliverable.
- Blockers/open decisions: Lab permissions, quotas, target readiness and Blood-to-Golem toolchain compatibility for the expanded run are unverified. Execution lead confirms them in T3 and returns consequential blockers to the operator without changing scope or using production.
- Closeout: Full pilot acceptance requires the deployed operator path, all implemented scope rows verified, and lab teardown readback. Report any remaining gaps as open. No production cutover, commit or push.
