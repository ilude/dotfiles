---
description: Track external GitHub repos for ideas to incorporate
argument-hint: add|review|all|list [url|owner/repo]
---

# Repo Watch

Use scripts under `~/.claude/repo-watch/` with `uv run`. Repo tracking lives in `repos.yaml`; clones are cached under `~/.cache/repo-watch/`.

- `list`: run `list_repos.py` (`--json` for machine use).
- `add <url>`: run `add_repo.py <url>`, then review its returned owner/repo.
- `review <owner/repo>`: run `review_repo.py <owner/repo>`; use its local path, candidate files, and `ignored_features`.
- `all`: use `list_repos.py --json`, filter `has_updates: true`, and review independent repos in parallel.

Present candidate features grouped by repo, with evidence and priorities. Omit ignored items. After a completed selection, add explicitly unselected features via `update_ignored.py <owner/repo> --add "<name>"` and run `mark_reviewed.py <owner/repo>`. Do not mark a canceled review as complete. Plan selected features against the owning surface: Claude skills/hooks/commands, default Pi damage-control rules, or workstation dotfiles.
