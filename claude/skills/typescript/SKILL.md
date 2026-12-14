---
name: typescript
description: Apply the local Bun and pnpm package policy, dependency-install protections, and check workflow for TypeScript and JavaScript.
---

# TypeScript and JavaScript

- Use pnpm for `pnpm-lock.yaml`; use Bun for `bun.lock` or `bun.lockb` and for new projects. Use Bun for package and runtime operations in Bun projects.
- Do not use npm or Yarn for local work. Flag npm/Yarn-only lockfiles and CI or container pins instead of silently migrating the project.
- Use the project's typecheck and lint scripts, and run relevant tests. Where the Bun toolset is used, use Biome for lint and format, `tsc --noEmit` for type checks, `bun test` for tests, `ts-prune` for dead code, and `c8` for coverage.
- Do not start a dev server without asking; assume one is already running. Do not run a build unless the task explicitly calls for a build or production bundle verification.

## pnpm dependency resolution

Set these in `pnpm-workspace.yaml` before resolving new dependencies:

```yaml
minimumReleaseAge: 4320
blockExoticSubdeps: true
strictDepBuilds: true
```

Review dependency build scripts via `pnpm approve-builds` or explicit `allowBuilds` entries. Do not bypass unreviewed scripts to make an install pass.
