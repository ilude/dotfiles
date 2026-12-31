# Dotfiles repository rules

Leave `pi/profiles/legacy/` untouched unless explicitly asked, including in repo-wide checks, cleanup, or staging.

- Read `docs/principles.md` when choosing between approaches and `docs/goals.md` when defining or verifying success.
- Read [Pi instructions](pi/AGENTS.md) before any Pi work, including installer or launcher changes. Bare `pi` loads the default [profile rules](pi/profiles/default/AGENTS.md) through `PI_CODING_AGENT_DIR`.
- Claude Code: [repo rules](CLAUDE.md) and independent [global rules](claude/CLAUDE.md). Claude owns its own hooks, settings, shared commands, runtime workarounds, and ingestion integrations.
- Codex: [Codex global instructions](config/codex/AGENTS.md).
- Before Herdr remote attachment, PowerShell remoting, or changes to their network access, read [remote workstation access](docs/remote-workstation-access.md). Workstation launchers belong here; live access inventory belongs in BWS.

## Council requests

- For an explicit council request, stay on the current machine and checkout. Pi uses its named council role. Other T3 harnesses delegate to a local Pi orchestrator with `delegate_task` (shared, no environment override). Follow **Councils** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`. Never redirect a local council to Agent Comms or T3 Home.

## Repository audience

This repository is public. Keep portable instructions, decisions, task status and summarized verification here. Keep live inventory, private endpoints and raw operational evidence in their owning private stores. Refer to the owner or lookup procedure instead of copying values. Track portable examples, not workstation overrides or reproducible handoff exports, unless this repository intentionally versions them. For recurring local outputs use a narrow ignore rule; do not hide tracked changes.

## Ownership

- `# Working preferences` is copied in four harness files (`pi/profiles/default/AGENTS.md`, `claude/CLAUDE.md`, `config/codex/AGENTS.md`, `config/t3-code/antigravity-orchestrator.md`); edit all copies together.
- A push to a pinned submodule (Onclave, Hatchery and the rest) includes the dotfiles pin bump in the same task; do not leave a machine showing the submodule ahead of its pin. `just sync` fast-forwards dotfiles and every pinned submodule on a machine and reports anything blocked, diverged or ahead of its pin.
- [Onclave](modules/onclave/AGENTS.md) owns protocol, services, adapters, and application contracts. Dotfiles owns workstation and Pi integration; `pi/profiles/default/extensions/onclave-pi.ts` only loads Onclave's implementation.
- [Hatchery](modules/hatchery/AGENTS.md) owns generic compute, configuration, and service facilities. The independent private `~/homelab-config` owns live site composition, BWS bindings, deployment/operations, and local tooling-image source.
- BWS owns live inventory and secrets. `config/bws/settings.local.json` is the ignored workstation locator; see [BWS setup](config/bws/README.md). Keep bootstrap credentials caller-local. Do not create per-skill stores or tracked inventory copies.
- `modules/homelab-infra/` is retired. Preserve any ignored checkout and its nested private `values/` backups, artifacts, dumps, and mutable state. Neither is a live configuration source.
- `docs/research/obsidian-vault/` is the private Forgejo `mike/research-vault` submodule, not the Onclave vault. Keep research notes, templates, and indexes there under its local instructions. See [vault setup and publication](README.md#research-vault).

## Git

- For coordinated releases, publish Onclave contracts and Hatchery facilities before `homelab-config` composes them and dotfiles wires the clients.
- Follow each submodule's own instructions, branch, validation, and remote. Commit its changes there first, then update the parent gitlink. Local pin commits require no pull or push. When authorized to push, publish module commits before the parent.
- Never force-push a submodule or amend/rebase its published commits. If `git pull` fails fetching submodules, use `git pull --no-recurse-submodules` then `git submodule update --init --recursive`.
- [Git identity](README.md#git-identity-system) follows directory and remote URL. `scripts/git-ssh-setup` manages ignored SSH configuration. Personal key order: `id_ed25519-personal`, then `id_ed25519`. Work key order: `id_ed25519-work`, then `id_ed25519-eagletg`; no generic fallback.
- Default branch: `main`. Default editor, diff tool, and merge tool: VS Code.

## Install and validate

- See [installation](README.md#installation), [paths](README.md#structure), and [development](README.md#development).
- Mirror cross-platform Dotbot links in `wsl/install.conf.yaml`; omit Windows-only links such as the PowerShell profile or Windows VS Code paths, and agent tooling (Claude, Codex, herdr). WSL gets shell and editor setup only. Dotbot link defaults require `force: true`, `relink: true`, and `create: true`.
- Shell files follow [Zsh rules](zsh/AGENTS.md) and the [shell architecture](README.md#shell-architecture).
- Edit Windows packages in `winget/configuration/{core,work,dev}.dsc.yaml`. Preserve `id: <id>  # <Display Name>` with two spaces before `#` for `install.ps1 -ListPackages`.
- Use `uv`, `pytest`, and `ruff` for Python; `pyproject.toml` sets a Python 3.9 floor. Run `uv run ruff check` from the repository root before publishing Python changes, including one-off scripts under `scripts/`. This is the same lint check Ubuntu CI runs. Use `shellcheck` and `shfmt` for shell.
- For Windows CPU spikes or process churn, load the [Windows performance skill](pi/profiles/default/skills/windows-performance/SKILL.md) before diagnosis.
- Update `CHANGELOG.md` for material user-facing, operator-facing, workflow, compatibility, or architectural changes. Record why it changed and what constraints or behavior remain.
