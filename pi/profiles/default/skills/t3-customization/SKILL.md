---
name: t3-customization
description: Develop, validate, and package the T3 Code customization fork. Use for user-owned UI and workflow hooks, upstream sync, and disposable Hatchery builds or transfers of Windows previews.
---

# T3 Code customization

Read the customization checkout's `AGENTS.md` and [build and promotion runbook](references/build-and-promotion.md). For installed T3 operation use [t3code](../t3code/SKILL.md).

- `ilude/t3code:main` is an upstream mirror; customization is separate. Build the exact requested revision/patch, not a stale dotfiles pin. Read that revision's pins and query live Hatchery targets.
- Keep a small versioned host-rendered extension surface in T3 and user customization outside the fork. UI visibility is not access control. Preserve durable account data across provider shutdown.
- Use disposable Hatchery/Proxmox for installs, builds and automated browser tests. Windows is transfer-only unless explicitly selected. No copying live T3 state or secrets or changing Defender.
- Distinguish web build, Windows packaging, Windows smoke and installation. Signing, publication, deployment, feed and pin changes are not authorized by a build. Keep worker inventory and private logs out of tracked guidance.
