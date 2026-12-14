# Claude hook contracts

- `claude/settings.json` owns hook and status-line registrations. Use bare `python`, not `uv run` or `python3`, for Python entries. Install dependencies into system Python through `install.ps1` or `install`. On Windows `uv.exe` can flash a visible console on every hook launch; see [#14828](https://github.com/anthropics/claude-code/issues/14828) and [local diagnosis](../tracking/windows-console-flashing.md).
- On Windows with WSL installed, Claude can run command hooks in non-interactive, non-login WSL Bash rather than Git Bash. Expect `/mnt/c/` and WSL `HOME`; do not assume profiles were sourced or `~/.local/bin` is on PATH. Use `bash -l` only when a hook explicitly needs login-shell setup. Keep LF line endings.
- Read the event payload as JSON on stdin. Reserve stdout for the event's documented response; diagnostics go to stderr or the hook's log. Do not make advisory hook failures abort unrelated work. See `~/.claude/debug/` for runtime errors.
- Bash/Edit/Write damage-control checks use the Bun adapter and default Pi's rules, not a separate Claude pattern file. Edit/Write also use [path normalization](path-normalization/CLAUDE.md).
