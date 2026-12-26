---
created: 2026-12-16
status: in-progress
completed: null
---

# Maintain and automatically deploy personal T3 Code builds

## Goal and scope

Keep personal customizations current with upstream and deliver signed updates through the normal desktop updater. The personal app must coexist with the official app without sharing profiles, settings, update channels or caches. This rollout covers personal Windows only. Work devices are out of scope.

## Fresh-context handoff

The [Forgejo Actions migration](../t3-release-forgejo-ci/plan.md) supersedes the initial Hermes schedule. Use the [release skill](../../pi/profiles/default/skills/t3-customization/SKILL.md) for current operations. The private app repository owns the code, Hatchery owns disposable build execution, and the private site repository owns the release configuration and runbook. Keep host inventory, signing identities, network routes and raw receipts out of the public plan.

## Workflow

1. Fast-forward the upstream mirror and integrate the candidate on a separate private branch. Stop on conflicts without advancing the release feed.
2. Use the pinned toolchain and a compatible worker. Check the running dispatcher's CPU selection, not just its installed version: a stale dispatcher previously selected a worker without AVX2 and the build failed with an illegal instruction.
3. Run affected checks and package the personal app. Verify the payload, sign the installer with the pinned Authenticode identity, then regenerate the blockmap and checksums from the signed bytes.
4. Upload and verify immutable assets before atomically replacing the manifest. Keep the previous release available. Resume the same pending job rather than submitting duplicates. Report a blocked release once per incident.
5. Use normal Windows deployment as the smoke test. The separate pre-publication Windows VM check was retired. Check the installed version, application health, settings, thread continuity and isolation from the official app.

## Tasks

- [x] T1: Correct worker selection and demonstrate reproducible Windows packaging.
- [x] T2: Put the release engine and signing workflow under source control in their owning repositories.
- [x] T3: Prove signed publication and an in-place Windows update. Track the first CI-driven client update separately in the migration plan.
- [ ] T4: Defer personal macOS enrollment until its native architecture, signing and update requirements are verified separately.

## Validation and stopping point

- The initial 0.1.16 to 0.1.17 updater proof passed on December 23. The personal updater used its own pending cache and the normal quit and relaunch path.
- The queue subsequently built, signed and published 0.1.19. After the update from 0.1.18, the backend responded successfully, all 200 thread IDs and personal settings matched, and the official executable and feed were unchanged. The installed Settings catalog control was not independently exercised.
- The release tests passed 17/17 and the scoped feed configuration tests passed 3/3. The release audit retained CPU compatibility, affected checks, signed-byte verification, single-job recovery and atomic publication. It did not establish a need for another verifier or a second publisher.
- Separate app follow-ups concern first-turn instruction loading, slash command routing and visible file rejection. They are not publication requirements.
