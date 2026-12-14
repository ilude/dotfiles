# Claude Code in dotfiles

Read [AGENTS.md](AGENTS.md) first. `claude/` owns Claude runtime settings, hooks, and shared commands under `~/.claude`. `scripts/claude-link-setup` is for Claude migration only. `scripts/opencode-link-setup` leaves tracked OpenCode wrappers and overrides intact.

## Windows installer

```powershell
~/.dotfiles/install.ps1              # Core packages
~/.dotfiles/install.ps1 -Work        # AWS, Helm, Terraform, and related packages
~/.dotfiles/install.ps1 -ITAdmin     # AD, Graph, Exchange modules
~/.dotfiles/install.ps1 -NoElevate   # Developer Mode
```

Edit the WinGet YAML, not `install.ps1`, for package changes. `pwsh -File install.ps1` can self-elevate in another window; bound the wait (for example, `timeout 90 pwsh -File install.ps1 -SkipPackages`).

Follow [hook launch rules](claude/hooks/CLAUDE.md). Use `/yt-local` for transcripts and metadata in `~/.dotfiles/yt/` without upload; Onclave vault operations belong to default Pi, not a Claude wrapper or detached backfill.
