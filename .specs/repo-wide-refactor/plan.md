# Repo-wide over-engineering refactor

Sources: six read-only Sol (high) audits of main at `6068070d`, one per area. High-impact claims were checked against the code before inclusion. Line counts are the auditors' estimates.

## Phase 1: real bugs

1. `wsl/packages:286` resolves `scripts/zsh-plugins` relative to the `/tmp` copy that `install.ps1:1523` runs, so plugin setup is skipped. Use the existing `REPO_DIR` (from `DOTFILES_ROOT`).
2. `claude/hooks/allow-claude-dir.py` returns the `PreToolUse` shape (`permissionDecision`) on a `PermissionRequest` registration, so it never takes effect. Remove the script and its registration in `claude/settings.json` (Claude handles the prompt).
3. `opencode/bun.lock` pins `@opencode-ai/plugin` 1.1.63 while `package.json` declares 1.18.25, and a stray `package-lock.json` carries checkout paths. Refresh `bun.lock`, delete `package-lock.json`.
4. `pi/profiles/default/lib/prompt-template-commands.ts:15` treats the apostrophe in words like "doesn't" as a quote delimiter. Fix the parser (or see decision D5).
5. `Justfile` `update` updates every submodule, stages the whole checkout, commits and pushes. Scope it to Dotbot and leave the gitlink for review.
6. Pi docs: `docs/commands.md` omits `/terra` and misdescribes `/commit` results; `docs/subagents.md:136` GPT ladder omits both Codex routes; `skills/pi-log-analytics/reference.md:101` states scan limits the code no longer has. Correct them; link the provider order instead of repeating it.

## Phase 2: dead code (no behavior change)

Each item has no production caller (tests only, or none).

- Pi browser leftovers from the retired approval flow (`a4250107`): `lib/browser-request-policy.ts` and its suite (~819), `createBrowserObservationHooks` and fixtures (~340), the Damage Control browser approval bridge and `policyOnly` path (~110-140 prod, ~220-320 test), `migrateBrowserConfig`.
- Damage Control: unused search inventory (`enumerateSearch`, `enumerateShellRg`, `trackedWork`, `inspectPathTree`, `inventoryArgs`, ~150), the retired creation ledger and unread `internal.docker` records (~75-100).
- Bedrock CloudWatch query module and `createBaseline` (~170; keep the baseline reader used by `bedrock-status-subtotal.mjs`).
- `lib/slash-command-echo.ts`, `modelAliasNames`/`MODEL_ALIASES` (~89), unreachable Codex catalog decoder (~75), `forkT3Thread`, unused `settings-file.ts` callbacks (~13), test-only `layoutSlot`/`compactLayoutChild` (~30), old `heartbeat`/`app-poll` wire handlers (~25-40), Pi dead re-exports and the TPS `publishedStream` flag (~22).
- Claude session-history Stop hook and its Makefile entry (~890), `team_cleanup.py` pruning of the removed `damage-control-sessions` (~45 with the native-Linux sound fallback).
- `scripts/winget-shims/lib/Invoke-WinGetShim.ps1` (45), `copilot/config.json` (generated runtime state).
- Onclave: unused exports (`checkVaultDatabase`, `toJobStatusResponse`, `SurrealDBRepository` alias, SponsorBlock aliases) and `SeenIds.add/has` (~30-40); unused direct `pi-ai` declarations.

## Phase 3: simplify duplicated or bespoke code

- Share: judge abort/deadline handling (~25), model-version comparator, Codex reset-time conversion, successor launch configuration (~12), Onclave audit JSONL append and `structuredJson` (~40), Hatchery seed ISO upload (~20).
- Installer: drop duplicate WinGet link refresh and early Git Bash PATH generation (`a89df6fc` keeps the final one); one PowerShell completion generator; one apt package list in `wsl/packages`, drop `wsl-aliases.sh`.
- Shell startup: remove dead Bash platform functions, the `/home/anvil` pnpm block, the npm Claude alias, the `/root/.bun/_bun` probe, duplicate Bun PATH, and use `OSTYPE` instead of spawning `uname | grep`.
- Model shortcuts: return empty on no match instead of swallowing every resolver error. Brave startup polling: fixed interval.
- Settings: drop default-valued entries in `claude/settings.json` (`releaseChannel`, `alwaysThinkingEnabled`, empty `companyAnnouncements`, `enableAllProjectMcpServers`) and Pi `settings.json` (`codemode.mode`, `treeFilterMode`, tracked `deviceId`); fix stale skill labels in `claude/scripts/skill-analyzer.py`; remove the TypeScript skill that repeats `pi/AGENTS.md`.
- Wrappers: let `scripts/opencode-link-setup` supply the nine OpenCode command wrappers that only copy Claude commands; inline single-consumer `claude/shared` prose; remove the broken extensionless `opencode/commands/yt-local` link.
- Docs: one home for Herdr plan-history SQL; Onclave Pi adapter docs (stale plan, status and README facts); Hatchery jobs guide vs queue design.
- Tests (one case per behavior, no pinned internals): Codex cache tests (3 to 1), subagent launch permutations, `/commit` completion cases, prompting-skill XML parser, path-normalization permutations, quality runner submission order, Claude link idempotency, CI contract wording, Technitium envelope permutations, Hatchery Node `26.13.0` pin.

## Phase 4: needs your decision (recommendation first)

- D1 Commit guard (`claude/hooks/commit-guard`): audit says remove. Recommend keep; it enforces your rule to commit every file.
- D2 Manual-only tools with no tracked caller: `scripts/brave-tab-capture` (974), `scripts/smoke-browser-control.ps1` + `agent-browser-brave` (823), `claude/scripts/permission-analyzer.py` (460). Recommend delete if you no longer run them by hand.
- D3 WSL: shared startup files still define agent launchers and Pi defaults inside WSL. Recommend skipping those blocks under the existing WSL detection.
- D4 MinIO `rclone.conf` provisioning in `install.ps1`: recommend removing it from routine installs and keeping the WinGet package.
- D5 Prompt templates: recommend keeping the local wrapper (its one-line invocation display was a deliberate change in `e2c037d2`) and fixing its quote parsing in Phase 1, rather than switching to Pi's native templates.
- D6 `/exit` and bare `exit` aliases: recommend keeping (cheap, and you use them) unless you prefer native `/quit`.
- D7 Claude agent presets (`code-reviewer`, three Rust variants) and OpenCode Sonnet/Opus aliases pinned to retired model IDs: recommend removing.
- D8 Quality hook package-manager install recipes (~130): recommend removing, keeping the missing-tool message.
- D9 Site-dependent removals: `homelab-config` has no reference to the Onclave `menos-legacy` Ansible bundle (~1,300), the Hatchery scratch stack (~290) or `backupServiceState` (140); recommend removing them. Keep the Onclave HTTP callback: `homelab-config` still wires `ONCLAVE_VAULT_CALLBACK_URL` from BWS (`src/bindings/onclave-contracts.ts:239`).

## Keep (looked like theater, justified)

Damage Control blocks and root-grep guard; Pi ESM preflight and recovery lock; role and successor boundaries; provider-scoped model resolution; Brave frame-attachment checks; analytics worker isolation; Bedrock exact-catalog pricing and WebSocket recovery tests; `/clear`, `/reload-runtime`, `/effort`, Daybreak retry, invocation provenance; PowerShell interactive gate; MSYS2 HOME and ZDOTDIR fixes; JSON clean filter; path-normalization hook; Onclave delivery leases, Bitwarden retry, OpenRouter fallback; Hatchery dispatcher recovery and Sysprep checks; `tools/dolos/build.sh` (manual cross-build).

## Execution

One branch per phase in a worktree, commits per area, the affected test suites plus typecheck and the operator entrypoint per phase, then fast-forward, push, and sync dev-wks-mglenn. Submodule changes are committed in their own repos and the pins updated in dotfiles.
