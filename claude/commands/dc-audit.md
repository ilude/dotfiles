---
description: "Audit CLI tool coverage in the default Pi damage-control rules"
argument-hint: "[--history-only | --projects-only] [--apply]"
---

# Damage-control audit

Default to a report. `--history-only` limits discovery to Claude logs and history; `--projects-only` limits it to project configuration. Use `--apply` to apply the recommended changes instead of only reporting them.

- Read `~/.dotfiles/pi/profiles/default/damage-control-rules.yaml`, the versioned rules consumed by Pi and the Claude adapter. Read existing `commands` entries and compare what their regex, action, and languages actually cover, not just tool names.
- Look for actually used tools in `~/.claude/history.jsonl`, `~/.claude/debug/`, available damage-control logs, and configurations for active projects identified under `~/.claude/projects/`. Bound reads, note unavailable inputs, and summarize without exposing credentials or private command arguments.
- Report observed uses, uncovered destructive operations, and proposed `commands` entries using the current schema (`id`, `action`, `regex`, `reason`, `languages`). Check that read-only forms stay allowed. Do not propose duplicates or rules for hypothetical usage.
- With `--apply`, edit only the current rules file and run the applicable default-profile policy tests, including `pnpm test tests/damage-control/policy.test.ts` from `pi/profiles/default`. Report what changed and what passed.
