---
name: claude-code-workflow
description: Use for local Claude Code runtime, linked config, hook startup, and team tool behavior.
---

# Local Claude Code workflow

- `~/.claude` uses the dotfiles `claude/` tree. Run the linking helper only for Claude setup or migration. Changes in a secondary worktree do not change the linked live configuration.
- For changes to hook entrypoints or status scripts, read `~/.dotfiles/claude/hooks/CLAUDE.md`. Windows hook shells can differ from the operator's interactive shell. Keep the bare `python` launch path for Python hooks.
- Use the model routing in `~/.claude/CLAUDE.md`. Native teams use `TeamCreate`, `TaskCreate`, `TaskUpdate`, `Agent`, and `SendMessage`; the team execution contract is in `~/.dotfiles/claude/shared/plan-with-team-instructions.md`.
- `/ptc` requires the local `~/.claude/tools/ptc-wrapper` checkout. `/yt-local` uses `~/.dotfiles/tools/onclave-youtube` and never uploads results. Do not treat either as the Onclave vault client.
