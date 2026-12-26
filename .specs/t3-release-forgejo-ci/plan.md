---
created: 2026-12-24
status: in-progress
completed: null
---

# Move deterministic Ilude Personal releases into private Forgejo Actions

## Goal and scope

Replace the recurring Hermes publisher with one protected Forgejo Actions workflow. Reuse the [existing signed release process](../t3-custom-release/plan.md). Keep the upstream mirror fast-forward only and keep private integration changes separate from contribution branches. Hermes can propose conflict resolutions but cannot publish.

## Fresh-context handoff

Recurring publication is enabled through Actions. Scheduled and manual runs use the same executor. Do not restart the old publisher. The private release runbook holds deployment details and exact receipts. See the [release skill](../../pi/profiles/default/skills/t3-customization/SKILL.md) for operating instructions.

## Release contract

1. Run trusted workflow code on an isolated, unprivileged runner. Restrict execution to the protected ref. Scheduled events can supply the bare branch name rather than a fully qualified ref. Neither pull requests nor arbitrary pushes authorize release work.
2. The runner requests only a release tick or status. The executor owns channel state, credentials and the single-writer lock. Hatchery runs the build. A workflow timeout does not cancel an already submitted build.
3. Persist the candidate, source tree, upstream revision and pending job identity. Resume the same job after interruption. A discovery result alone is not a persisted candidate. Check for new work hourly and leave unchanged inputs alone.
4. On merge conflict, preserve the last good release and identify the incident by both source revisions. Keep cleanup warnings distinct from merge failures.
5. Verify signed assets and provenance. Recheck the private integration tip immediately before manifest replacement. A newer upstream tip alone is handled by the next discovery cycle. Publish the manifest last.

## Tasks and evidence

- [ ] T1: Document runner isolation, protected-ref handling and restricted access. A credential-free Actions probe passed. The restricted connection allowed status but rejected arbitrary commands. The record does not establish every fork, pull request, missed schedule, cancellation and rerun case.
- [x] T2: Implement durable execution. Replace workflow polling with the service start result and a filtered receipt. Superseding a stale workflow wait does not discard the pending job.
- [x] T3: Prove staging without production changes. Scheduled runs resumed one build through completion. All three outputs were retrieved, the worker was released, 42 test files and seven compiler checks passed, and signed staging assets matched their receipts. The live 0.1.19 manifest did not change.
- [x] T4a: Retire the previous writer. Confirm no outstanding publication, disable the old binding under the channel lock and remove the legacy recurring job.
- [ ] T4b: Complete the normal Windows client update. Actions published 0.1.20 and verified the installer, blockmap, manifest and source revisions. The 0.1.19 client fetched the expected manifest and detected the update, but skipped automatic background download under its power policy. The last recorded evidence ends before the normal Download action.
- [x] T4c: Review publication and writer isolation. After the review, tighten integration-tip revalidation and incident handling. All 21 release tests, schema checks, alert cases and 13 independent release tests passed. A subsequent scheduled run left the signed manifest unchanged.

## Validation and stopping point

Publication is verified separately from installation. To close T4b, use the app's Download action, verify the cached release, quit normally and relaunch. Confirm the installed version, preserved settings and threads, and unchanged official app. Do not substitute a direct installation or change device power policy to claim updater acceptance.
