# Programmatic tool calling

Use the local `~/.claude/tools/ptc-wrapper` checkout. If absent, report the missing prerequisite and stop rather than guessing an installer or substitute.

If the module is not installed, run `uv pip install -e .` in that checkout. Dispatch `$ARGUMENTS` to `python -m ptc_wrapper.cli` as one of:

- `scrape <url> ... [--no-summarize]`
- `browser "<instructions>" [--url <initial-url>]`
- `run "<prompt>" [--servers <servers>] [--tools <tools>]`
- `list [--tools]`

Preserve argument boundaries and return the result or the exact prerequisite error. Do not silently switch tools.
