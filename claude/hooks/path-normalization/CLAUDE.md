# Edit/Write path normalization

This PreToolUse hook avoids path-key mismatches in Claude Code's file state cache on Windows ([#7935](https://github.com/anthropics/claude-code/issues/7935)). It is not a security boundary; relative paths containing `../` are allowed.

- Pass clean relative and home-relative paths through. Normalize backslashes to forward slashes. Plan files under `.claude/plans` and supported Unix system paths pass through.
- Convert unambiguous absolute project paths to relative paths and eligible home paths to `~/...`. Respect `CLAUDE_PROJECT_DIR` and cwd. On WSL distinguish Windows home (`USERPROFILE` or `WINHOME`) from WSL home.
- Recognize drive letters and MSYS2, WSL, and Cygwin drive mounts even on Unix. Normalize separators before extracting the basename; Unix `Path.name` cannot parse Windows backslashes. Compare Windows paths case-insensitively.
- For UNC paths use string containment against the project root; never call `Path.resolve()` and trigger network I/O. Block ambiguous external paths and suggest a basename.
- Transparent fixes use `hookSpecificOutput.updatedInput` with a new input object, not an in-place mutation. Exit 0 for allowed/fixed input and 2 for a block.

For "unexpectedly modified" errors, inspect `~/.claude/logs/path-normalization/YYYY-MM-DD.log` for `allowed`, `fixed`, or `blocked` and the suggested path. Check registration for Edit and Write in `settings.json` before blaming the hook. Use bare `python` to replay a JSON payload and `uv run pytest -v` from this hook directory for its tests.
