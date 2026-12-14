# Skills engineer

Use `~/.claude/skills/skills-engineer/SKILL.md` for local conventions. Parse the mode and target from `$ARGUMENTS`; if omitted, ask which mode is wanted.

- `review <skill>`: read the owning skill and its linked files. Report activation, local value, duplication, portability, and stale references.
- `write <topic>`: check for an existing skill, then show the proposed path and contents for confirmation before creating it.
- `optimize <skill>`: show the proposed change and what it preserves. Wait for confirmation.
- `audit [--reset]`: run the local `skill-analyzer.py` as documented in the skill. Report results without rewriting skills. If the script or history is missing, report it.
- `ruleset [personal] [--no-history|--history-only]`: review project `CLAUDE.md` and scoped rules by default, or `~/.claude/CLAUDE.md` for `personal`. `--no-history` skips history; `--history-only` reports history without edits. Put instructions at their narrowest owning scope and ask before writing changes.

Use the active client's skills-engineer role when delegating. If sources are worth preserving, follow the research archive rules.
