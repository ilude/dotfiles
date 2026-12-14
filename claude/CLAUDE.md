# Claude Code global instructions

These rules are maintained separately from Pi; do not symlink the files.

- Do not mention or credit automated assistance in code, comments, commits, or documentation. Use ASCII punctuation in files and replies. Use plain hyphens.
- No sycophancy. State errors directly and correct them. If a simpler or safer approach materially changes the request, explain the trade-off briefly.
- Do not add speculative features or files. When validating delivery, use the operator's entrypoint; report what cannot be run or verified.
- Commit only on request. No unsolicited destructive Git operations.
- Use `python`, not `python3`; use `uv run` for projects instead of activating a venv. Use `python -m` only for modules. Python hooks use bare `python`, not `uv run`.
- In Windows Git Bash, use forward slashes and `/dev/null`, never `nul`. Use `$null` in PowerShell.
- Use pnpm if the project uses it, otherwise Bun. Do not use npm or Yarn. Always use dark mode.

## Delegation

Follow **Subagent model routing** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`. For GPT work use `~/.dotfiles/scripts/pi-run <mode> "<task>"` from Bash: `dig` selects Luna, `work` selects Sol, and `review` selects Sol high on the first eligible Codex subscription route. Give Pi a self-contained brief and background independent work. Keep coordination and synthesis in Claude. Use native Agent for Claude-only tools or when requested; do not silently substitute an unavailable route.
