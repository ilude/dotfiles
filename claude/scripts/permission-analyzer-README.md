# Permission Analyzer for Claude Code

[permission-analyzer.py](permission-analyzer.py) reads `~/.claude/debug/*.txt` and groups `[DEBUG] Permission suggestions for <Tool>:` entries. It reports request counts, filters rules already in `settings.json`, and suggests wildcards at a configurable frequency. It never changes permissions.

```bash
python ~/.claude/scripts/permission-analyzer.py
python ~/.claude/scripts/permission-analyzer.py --json results.json
python ~/.claude/scripts/permission-analyzer.py --min-count 2
python ~/.claude/scripts/permission-analyzer.py --claude-dir /path/to/.claude
```

`--min-count` defaults to 3; `--help` lists options. `--claude-dir` selects both logs and the settings file. Python 3.6+; no third-party dependencies.

Treat safe/risky/dangerous classifications as heuristics, not permission checks. Review the full wildcard scope before adding it to `permissions.allow` in `~/.claude/settings.json`. Review exported reports for paths and usernames before sharing.
