# Restore and check agent configuration

Use the [platform installer](../README.md#installation) for a fresh checkout at
`~/.dotfiles`. Authenticate each client locally. For an existing installation,
run from the repo root on each machine (not WSL). `just sync` updates the
checkout and pinned modules. Resolve reported conflicts before rollout; do
not reset a machine or replace a local branch to make a check pass.

```sh
just sync
uv run --frozen python scripts/agent-fleet.py --published
uv run --frozen python scripts/agent-fleet.py --apply --published
uv run --frozen python scripts/agent-fleet.py --apply --published --json
```

`--published` compares HEAD with **already fetched** origin/main. The first
check can report missing links. Expect `ok: true` and `changed: []` on the
repeat. Exit 1 means drift; 2 means a check could not run. `--home PATH`
redirects link and Antigravity destinations for a disposable installation.
The checker uses the active checkout, not a generated machine inventory.
It does not install packages, sync Git, restart sessions, or remove local
customizations. It retires only Codex's old `summarize` link to this checkout.
For a damaged override, compare and move that specific override aside first.
To rebuild an older version, use its reviewed Git revision and matching pins,
then run its installation steps. Keep private account state and backups separate.

## Ownership and verification

- The four [working preference copies](../AGENTS.md#ownership) must match.
  Pi default owns its roles, skill bodies and prompts. Claude has its own
  command wrappers and skills. `install.conf.yaml` selects Codex links;
  `config/antigravity/pi-skills.json` selects Antigravity skills. The checker
  reuses Antigravity setup for managed entries, not its hooks or MCP config.
- [T3 setup](t3-code.md) owns provider and profile configuration. Check local
  overrides and scheduled prompt bindings in that environment. Do not deploy
  personal connectors or transfer work evidence to a personal service on work hosts.
- On personal machines only, follow [Agent Communications](agent-comms.md).
  From the repo root run `uv run --frozen python scripts/agent-comms-setup.py
  --check claude codex antigravity`. Use `--install` in place of `--check` for
  missing registrations only. The CLI checks the default user config paths.
- Files and registrations prove installation, not runtime loading. Open fresh
  sessions. Check `catchup` instead of `summarize`, the three decision skills
  (`design-principles`, `project-goals`, `empirical-research`) and the active
  role's tools. On personal clients call `agent_list` without sending work.
  Record unavailable clients separately. Keep live evidence outside this repo.
- Restore [Grok owner preferences](../grok/owner-preferences.md) in each
  owner conversation. Use the evidence brief only for authorized cases;
  separate pre-rollout sessions, unknown versions and correct stops.

## Hermes

Transfer `scripts/hermes-agent-setup.py` and `config/hermes/` from the same
revision, preserving relative paths. Run on initialized Hermes with its own
Python environment (PyYAML). Keep the existing personal SSH alias and account
configuration. Check first, apply, and repeat the check:

```sh
python scripts/hermes-agent-setup.py
python scripts/hermes-agent-setup.py --apply
python scripts/hermes-agent-setup.py
hermes mcp test agent-comms
python config/hermes/agent-drift.py --check
```

The no-agent job checks the always-on home hub only. It fetches the published
ref without merging, checks the hub checkout, personal registrations and
services over SSH, and never assumes a laptop or work PC is reachable.
Run local checks on those machines when they are online. To install, supply
the approved five-field cron expression and delivery target (`local` or
`telegram`) in the scheduler's time zone:

```sh
python config/hermes/agent-drift.py --install "$CRON" --deliver "$DELIVERY"
hermes cron list --all
```

Reapplying the same definition reuses the job. Inspect conflicting or paused
jobs instead of creating duplicates. Empty output is silent; new failure
categories are reported once until cleared. `--check` does not consume alerts.
Run the Hermes configuration backup after durable changes. Restore private
Hermes state from its own backup, not from a public dotfiles checkout.
