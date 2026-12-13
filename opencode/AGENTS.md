# OpenCode Global Instructions

Rules that apply to all OpenCode sessions. Project-specific rules in each repo's `AGENTS.md` take precedence.

## Windows shell safety

Never redirect to `nul` on Windows: it can create a literal file that is hard to remove. Use `$null` in PowerShell and `/dev/null` in Bash or zsh (including Git Bash, MSYS2, and WSL).

## Delegation

Follow **Subagent model routing** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`. Use the newest stable family release the eligible route advertises. Honor explicit pins, and report unavailable routes or required permissions this client cannot provide.
