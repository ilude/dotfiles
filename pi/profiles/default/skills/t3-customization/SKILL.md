---
name: t3-customization
description: Develop and release the private T3 Code fork. Use for customization, upstream sync, Hatchery builds, Windows previews, or updating Ilude Personal through its private feed.
---

# T3 Code customization

Read the customization checkout's `AGENTS.md` and [build and promotion runbook](references/build-and-promotion.md). For installed T3 operation use [t3code](../t3code/SKILL.md).

- `ilude/t3code:main` is an upstream mirror; customization is separate. Build the exact requested revision/patch, not a stale dotfiles pin. Read that revision's pins and query live Hatchery targets.
- Keep a small versioned host-rendered extension surface in T3 and user customization outside the fork. UI visibility is not access control. Preserve durable account data across provider shutdown.
- Use disposable Hatchery/Proxmox for builds and isolated checks. Do not build on Windows or copy live T3 state or secrets. Do not change Defender.
- **Ilude Personal has one supported release path:** private Forgejo Actions -> Hatchery build -> automatic trusted signing -> atomic private feed -> normal updater on the enrolled personal machine. Use the private release runbook for live status and the existing job. If CI has not cut over or is blocked, report that and repair it; do not produce a release candidate through a hand-run or unsigned build. Hermes assists real merge conflicts, not ordinary releases. Deployment is the smoke test, not a pre-publication Windows VM. Isolated previews are not releases; new enrollment, trust changes, and direct installs on an active profile require explicit approval.
