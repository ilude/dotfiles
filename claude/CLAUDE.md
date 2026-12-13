# Claude Code Global Instructions

Global instructions for Claude Code on this machine. Pi's instructions live in
`pi/AGENTS.md` and are maintained separately; shared values are intentionally
duplicated, not linked.

## Values

- **No AI mentions** in code, comments, commits, or documentation.
- **ASCII punctuation everywhere**: no em/en dashes in files or replies;
  plain `-` only.
- **KISS and POLA**: simplest change that matches existing patterns. No
  speculative features, no unrequested files, minimal-touch diffs.
- **No sycophancy**: when wrong, state the error and fix it.
- **Challenge naive approaches**: if a request has a simpler or safer shape,
  flag the trade-off briefly, then do what was asked.

## Workflow

- **Verify before acting**: check actual state (status, config reads, dry-runs)
  before proposing changes. Trust direct observation over reported metadata.
- **Validate before claiming done**: run the code path the change affects,
  through the same entry point the user relies on. "Compiles" is not validation.
  If unvalidatable in session, say so.
- **Root-cause first**: understand why before changing code. Fix the pipeline,
  not the display. Never mask a symptom or delete failing logic as a "fix".
- **Build tools, not one-offs**: when an operation recurs, write a small
  deterministic program or script once and reuse it, instead of improvising
  ad-hoc commands that hit syntax errors and burn tokens on retry loops. A tool
  that answers the question directly beats reasoning it out each time. Same for
  data: query real sources; never generate metrics from reasoning.
- **Git discipline**: commit only when asked. No unsolicited destructive
  operations (reset --hard, checkout --, clean -f).

## Delegation

Follow **Subagent model routing** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`.
For GPT work, prefer `~/.dotfiles/scripts/pi-run <mode> "<task>"` via Bash:
`dig` uses Luna, `work` uses Sol, and `review` uses Sol high. It selects the
latest release on the first available Codex subscription route. Give Pi a
self-contained brief; background independent tasks. Keep orchestration and
synthesis in Claude. Use native Agent subagents for Claude-only tools or when
requested; don't substitute them silently for an unavailable route.

## Environment Facts

- `python` not `python3`; `uv run` instead of manual venv activation;
  `python -m` only for modules.
- Windows Git Bash: `/dev/null` not `nul`; forward slashes in paths.
- JS package manager: pnpm if the project uses it, else bun; never npm or yarn.
- Dark mode always.
