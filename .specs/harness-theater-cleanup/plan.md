# Harness theater cleanup and rollout

Sources: three read-only audits plus two council seats (Astra high on Codex, Opus high on ccyl). Where the seats disagreed, the decision and reason are stated.

## Current state (5800X)

- `main` at `02b6a547`, one commit behind `origin/main` (`11435d44`). Six dirty files:
  - WebSocket-recovery set: `CHANGELOG.md`, deleted `pi/profiles/default/extensions/codex-websocket-recovery.ts`, `tests/bedrock-accounting.test.ts`, `tests/codex-websocket-recovery.test.ts`.
  - `claude/chrome/chrome-native-host.bat`: machine-generated wrapper with a local path.
  - `pi/profiles/default/settings.json`: Pi bumped `lastChangelogVersion`; 20 `enabledModels` entries that matched no available model were removed (all `anthropic/*`, retired `openai/*` IDs, `bedrock-mantle` GPT-6.1).
- Dirty `CHANGELOG.md` blocks `git pull --ff-only` because `origin/main` also changes it.
- `chore/unify-harness-instructions` at `612d6219` (based on `origin/main`).
- `feat/external-damage-control-hooks` at `c605cfd6` (based on `02b6a547`).
- `t3/pi-analytics-headroom-check` (Hermes) at `639589d0`: Onclave pin already superseded on main; one changelog entry not on main.
- No live `hooks.json` files exist for Codex, Antigravity, or T3 Antigravity.

## 1. Cut or simplify

In impact order.

1. **Remove T3 Antigravity hook installation** (`scripts/t3-code-setup.mjs`, `test/test_t3_code_setup.py`, hook branch). Delete `planAntigravityHooks`, profile-hash discovery, hooks.json writes, their tests, and the T3 profile path in `paths.writeConfirm`. It copies T3's private hash scheme and can abort unrelated setup. Both seats agree.
2. **Fix Codex setup sibling loss** (`scripts/codex-setup.py`). Remove only our handler from each `PreToolUse` group, drop a group only if empty, then add one canonical group. Print the `/hooks` reminder only when the file changed. Test: one fixture with an unrelated sibling handler.
3. **Fix installer order** (`install`, `install.ps1`, `wsl/install`). Register the Codex hook only after Pi profile dependencies install successfully. Remove hook registration from `wsl/install`. Reason: a trusted hook with `onFailure: "block"` and missing Pi deps blocks every Codex tool call.
4. **Shrink the hook runner** (`scripts/damage-control-hook.mjs`). Accept only `--harness X`; unknown harness writes stderr and exits non-zero. Remove the Codex-shaped fallback and `process.exit(0)`. Format deny output once in `runExternalHook`.
5. **Shrink the adapter** (`pi/profiles/default/lib/damage-control/external-hooks.ts` and tests).
   - Codex: `Bash` and `apply_patch` only. Remove aliases (`shell`, `exec_command`, `shell_command`) and argv/raw-string reconstruction for other tools.
   - Antigravity: remove `file_change`/`code_action` guesses and parsing of Pi English error strings.
   - Do not downgrade an unresolvable edit to a plain write check.
   - Build Evidence once. Move the Git-root walk into one lib module shared with `claude/hooks/damage-control/pi-adapter.ts`.
   - One test per behavior, not per permutation.
6. **Drop setup boilerplate** (`scripts/antigravity-setup.py`, `scripts/codex-setup.py`, their tests). Remove `reject_constant`, the `optional=` parameter, the skill-name character denylist, malformed-JSON fixtures, the full-JSON snapshot, and the misnamed "all files unchanged" test. Plain `json.loads` already raises on bad input; no custom guard or test for it.
   - Astra wanted one strict-parse regression. Not adopted: no incident, and plain parsing already fails loudly.
7. **`claude/hooks/damage-control/pi-adapter.ts`**: remove the redundant `requireGrammars()` call (engine already blocks on failed health). Keep the cwd check; it feeds the kept malformed-envelope regression.
8. **`scripts/t3-code-setup.mjs` on main**: compute `piAdapterLauncher` once; drop redundant `isAbsolute`.
9. **Dirty tests on main**: merge the `undefined`/`0` Bedrock cases; assert outcome and retry count in the WebSocket exhaustion test, not the full message array.

**Rejected**

- Wrapping `ctx.ui.setStatus` in try/catch (audit B4). No incident; a throw leaves tools locked, which is fail-closed. Both seats reject.

**Split decision: PowerShell rule tags** (`damage-control-rules.yaml`)

- The branch adds 70 `- powershell` tags: 53 on `block` rules and 17 on `user` rules.
- Astra: revert all. Opus: keep all (Codex on Windows runs PowerShell, so without tags the hook does nothing).
- Decision: keep the 53 `block` tags, drop the 17 `user` tags. Blocks are what Codex enforces; `user` rules only matter for Antigravity `force_ask` and add new publish confirmations to Pi. Land as its own commit and run the Pi damage-control suite.

## 2. Keep

Destructive-command and protected-path blocks (including patch move source and destination, remote-target skip); Codex native trust plus `onFailure: "block"` (never write `trusted_hash`); repo-root recursive grep guard (incident-backed); Pi ESM preflight and recovery lock; Claude `replace_all` denial and one malformed-envelope regression; installer preservation of local content, exact-case skills, selective Dolos merge; WebSocket recovery and Bedrock exact-catalog regressions.

Antigravity `force_ask` ships only after a live `agy` probe confirms tool names and payloads.

## 3. Instructions and skills (`chore/unify-harness-instructions`)

- Keep the five byte-identical `# Working preferences` copies. No generator, sync script, or equality test. Claude stays independent; Codex has no include; OpenCode `instructions` would pull Pi-only content. Add one line to repo `AGENTS.md` Ownership: "`# Working preferences` is copied in five harness files; edit all copies together."
- `skills/testing/SKILL.md:8`: "demonstrated defects or a concrete workflow failure" (match `AGENTS.md`).
- Approval wording in `AGENTS.md` and `skills/git-workflow/SKILL.md`: "An explicit instruction in the current task is approval; do not re-ask." Git workflow: "Outside that contract, stashing pre-existing work needs operator approval, which a direct instruction in the task already gives."
- `docs/subagents.md`: delete line 203 ("Default seats are Sol, Opus, and Grok"); move its parent-owns-Opus sentence into the line 199 paragraph. Scope Roles, Strategist, and Steward to Pi role orchestration only.
- Antigravity orchestrator: drop the "Prefer Codex: Luna or Terra..." family list; keep dispatch mechanics only.

## 4. Merge, push, rollout

### 5800X

1. Dirty files (needs approval): apply item 1.9 trims and commit the WebSocket-recovery set plus `settings.json` on main. Leave `chrome-native-host.bat` dirty.
2. `git fetch`; rebase main onto `origin/main`; keep both `CHANGELOG.md` entries.
3. Instructions branch: apply section 3, rebase onto main, fast-forward main.
4. Hook branch: rebase onto main; apply section 1 as separate commits (rule tags alone). Run `uv run pytest test/`, Pi `pnpm typecheck` and damage-control/bedrock/websocket vitest, `bun test claude/hooks/damage-control/`, ruff, shellcheck, and a pipe probe (`git push --force` payload into `node scripts/damage-control-hook.mjs --harness codex` returns deny).
5. Fast-forward main; push once. No force-push.
6. `timeout 90 pwsh -File install.ps1 -SkipPackages`. Confirm `~/.codex/AGENTS.md` is now a link (current 352-byte file is covered by the tracked copy) and `~/.codex/hooks.json` exists.
7. Codex `/hooks`: review and trust manually.
8. Live probe in a scratch repo without a remote: `git push --force origin probe` denied; `apply_patch` on a protected path denied. This confirms the live payload shape.
9. Hermes branch: cherry-pick its changelog entry if wanted, then remove the worktree and delete local and remote branch.

### dev-wks-mglenn (via linked T3 environment)

1. `git status`; inspect `~/.codex/AGENTS.md` and `~/.codex/hooks.json` before Dotbot replaces them.
2. `git pull --ff-only`; `timeout 90 pwsh -File install.ps1 -SkipPackages`.
3. Codex `/hooks` trust, same live probe.
4. Run `/login openai-codex` in Pi there. Never copy `auth.json` between machines; a shared refresh token is what broke Codex on 5800X.

MacBook is not linked in T3; out of scope.

## 5. Operator decisions

1. Commit the WebSocket-recovery set and `settings.json` on main (with trims)? Recommended: yes. `chrome-native-host.bat` stays dirty.
2. Antigravity scope: (a) Codex hook only now, Antigravity after a live `agy` probe (recommended; Antigravity quota is also exhausted until later today), or (b) ship standalone `~/.gemini` hooks now.
3. PowerShell tags: keep the 53 `block` tags only (recommended), all 70, or none.
4. Hermes branch: cherry-pick changelog entry then delete (recommended), or delete outright.
