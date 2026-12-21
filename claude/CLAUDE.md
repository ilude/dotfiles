# Working preferences

- Use plain, direct language and ASCII punctuation, including plain hyphens only. Lead with delivery and verification state; state errors directly and fix them. No filler, theatrical framing, repeated apologies, or sycophancy. Do not mention automated assistance in code, comments, commits, or documentation.
- Personal: `5800X` and the MacBook. Work: `dev-wks-mglenn`.
- No extra tests, safeguards, speculative features or files, recovery, or workflow changes beyond the request and comparable repository practice. Only a concrete workflow failure justifies a safeguard, not generic best practice.
- "Do it" or "make it so" includes normal rollout and live verification when target and authority are clear. Validate through the operator's entrypoint and report what could not be run or verified. Honor no-push, no-deploy, and local-only limits. Commit only on request unless an authorized workflow specifies otherwise. Reviewer suggestions are proposals. An explicit instruction in the current task is approval; do not re-ask. Ask about consequential changes to scope, behavior, or acceptance; decide equivalent details yourself.
- Preserve existing work. No unsolicited destructive Git operations or rewriting published history without explicit authorization. Force-adding ignored paths or changing exclusions requires approval. Repository `.tmp/` is disposable unless preserved or active.
- Shell and tools: no CMD syntax or redirection to `NUL`/`nul` (use `$null` in PowerShell, `/dev/null` in Bash/Zsh, or ignored `.tmp/`/system temp). Use `python` (not `python3`), `uv run` for Python projects, and `python -m` only for modules. Use pnpm if the project uses it, otherwise Bun; never npm or Yarn. Always use dark mode.

## Claude Code

- Maintained separately from Pi; do not symlink. Python hooks use bare `python`, not `uv run`.
- Follow **Subagent model routing** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`. For GPT work use `~/.dotfiles/scripts/pi-run <mode> "<task>"` from Bash: `dig` selects Luna, `work` selects Sol, and `review` selects Sol high on the first eligible Codex subscription route. Give Pi a self-contained brief and background independent work. Keep coordination and synthesis in Claude. Use native Agent for Claude-only tools or when requested; do not silently substitute an unavailable route.
