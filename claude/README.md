# Claude Code configuration

The dotfiles installer links this subtree to `~/.claude`. Make changes in the dotfiles checkout, not a separate repository.

- [CLAUDE.md](CLAUDE.md) owns independent global rules; [root AGENTS.md](../AGENTS.md) owns shared repository rules. Do not link the client rule files to each other.
- [settings.json](settings.json) owns runtime settings and hook routing. Follow the [hook rules](hooks/CLAUDE.md) and [Damage Control contract](hooks/damage-control/CLAUDE.md).
- [commands/](commands/) is the canonical shared command source for the OpenCode overlays. `agents/`, `skills/` and `shared/` hold Claude role definitions and workflows.
- [.gitignore](.gitignore) excludes credentials, history and machine-local state. Do not track credentials or session data.

## Installation

```bash
~/.dotfiles/install
```

```powershell
~\.dotfiles\install.ps1
```

- `scripts/claude-link-setup` backs up a populated Claude home, merges selected machine-specific files, and links it to this subtree.
- `scripts/claude-mcp-setup` configures MCP integration.
- Plugin marketplaces are declared in `settings.json` `extraKnownMarketplaces`, and Claude Code registers them at session start. `marketplaces/aws-skills/` is a maintained local copy of an inactive upstream; see its [UPSTREAM.md](marketplaces/aws-skills/UPSTREAM.md). `claude plugin marketplace add` rewrites `settings.json` with an absolute path, so restore the `~/.claude/...` form after using it.

If a change does not load, check `ls -la ~/.claude` for the intended link and restart Claude Code. Command arguments live in [commands/](commands/); for example, `/commit [push]` commits with optional push.
