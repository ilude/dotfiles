---
name: repo-setup
description: Bootstrap or align a repository's local setup, agent guidance, skills, configuration examples and checks. Use when creating a project or adopting shared repository conventions.
---

# Repo setup

- Work repos use [work conventions](references/work.md); personal repos use the neutral baseline. Adapt the [templates](assets/README.md), not a mandatory inventory. Use uv for Python; no root workspace just for monorepo uniformity.
- Keep validation-only separate from installs/sync. Preserve caller PATH; do not add account setup, provider calls, Git sync, shell customization or infrastructure changes to bootstrap.
- Put repo policy/discovery in AGENTS.md, usage in README, procedures in native skills, investigations in notes, and material changes in the changelog. Use CLAUDE.md as a pointer only for repos with that consumer.
- Keep shared examples credential-free and local overrides ignored. Do not import other repos' secrets or runtime state. Setup does not authorize commits, publishing or deployment.
- Distinguish prerequisite checks, provisioned reruns, fresh installs and authenticated use. Do not require cloud/VM tests or service calls by default.
