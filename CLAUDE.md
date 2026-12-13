# CLAUDE.md

Read [AGENTS.md](AGENTS.md) first for repository rules and validation. The notes below apply to Claude Code.

## Windows installation

When invoking the self-elevating Windows installer from Claude, run:

```powershell
~/.dotfiles/install.ps1              # Core packages
~/.dotfiles/install.ps1 -Work        # + AWS, Helm, Terraform, etc.
~/.dotfiles/install.ps1 -ITAdmin     # + AD, Graph, Exchange modules
~/.dotfiles/install.ps1 -NoElevate   # Skip elevation (Developer Mode)
```

Edit the WinGet YAML, not `install.ps1`, to change packages. Follow the package comment format in `AGENTS.md`.

`pwsh -File install.ps1` self-elevates, so output may appear in another window. Bound the wait, for example `timeout 90 pwsh -File install.ps1 -SkipPackages`.

## Claude Surfaces In This Repo

- `claude/` is the Claude-specific runtime/config subtree linked to `~/.claude`.
- `claude/commands/` owns shared commands. `scripts/opencode-link-setup` links missing commands and leaves tracked wrappers and overrides in `opencode/commands/` intact.
- `claude/hooks/` contains Claude hook implementations and tests.
- `claude/settings.json` contains Claude runtime settings.
- `scripts/claude-link-setup` is a Claude-specific migration and link helper, not a repo-wide prerequisite.

## Hooks

Use bare `python` for hooks, not `uv run`. The installers preinstall hook dependencies in system Python; launching `uv.exe` from hooks flashes a Windows console ([issue #14828](https://github.com/anthropics/claude-code/issues/14828), [diagnosis](claude/tracking/windows-console-flashing.md)).

## YouTube local fetching

Use `/yt-local` to fetch transcripts or metadata to `~/.dotfiles/yt/` without uploading. Onclave vault operations use default Pi's tools, not a separate Claude API wrapper or detached backfill.
