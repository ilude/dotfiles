---
name: shell
description: Use for dotfiles shell or installer changes across Windows PowerShell, Git Bash, MSYS2, WSL, and Linux.
---

# Dotfiles shell

- Follow `~/.dotfiles/zsh/AGENTS.md` for startup order, platform helpers, and `ZDOTDIR`. In Git Bash/MSYS2, get Windows home with `cygpath -u "$USERPROFILE"` when needed; MSYS2 and WSL can have a different `$HOME`. WSL drive paths use `/mnt/c/`, not Git Bash's `/c/`.
- Use LF and `#!/usr/bin/env bash` for Bash scripts. Use `/dev/null` in Bash and `$null` in PowerShell, never the Windows device name `nul`. Do not use `sudo` for MSYS2 package operations.
- Git Bash login shells read `.bash_profile`; interactive non-login shells read `.bashrc`. If a subshell inherits a broken prompt, check Git for Windows' system prompt setup before changing the Zsh prompt.
- Windows directory links can use junctions when symlink privileges are unavailable. Follow the installer's existing link behavior rather than adding a second link strategy.
- Use the repository's `shellcheck`, `shfmt`, and test commands. Install supporting tools through OS packages rather than a global npm install.

## Windows installer

- Edit `~/.dotfiles/winget/configuration/{core,work,dev}.dsc.yaml`, not inline package arrays. Preserve `id: <id>  # <Display Name>` so `install.ps1 -ListPackages` still works.
- `pwsh -File install.ps1` can launch a separate elevated window. Use a bounded wait; `-NoElevate` is for Developer Mode. See the repository's `CLAUDE.md` for installer flags.
- If WinGet installed an executable without a command alias, look under `$env:LOCALAPPDATA\Microsoft\WinGet\Packages`. Check the installer's existing WinGet Links handling and user PATH before adding a link. Restart the shell to verify it.
