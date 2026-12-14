---
name: skills-engineer
description: Use for Claude skill creation, review, optimization, activation audits, and project or personal ruleset cleanup.
---

# Local skill conventions

- Edit the owning source in `~/.dotfiles/claude/skills/` for personal Claude skills or `.claude/skills/` for project skills. Use a kebab-case directory matching the `name` in `SKILL.md`. Describe concrete activation cases; put only operator rules and non-obvious behavior in the body.
- Link conditional detail relative to `SKILL.md` and say when to load it. Do not use fixed line-count targets or boilerplate sections. Keep syntax portable when OpenCode also consumes the instructions.
- `/skills-engineer audit` uses `python ~/.dotfiles/claude/scripts/skill-analyzer.py --checkpoint --verbose`. `--reset` analyzes all available history. If JSON is needed, use `--json <temporary-path>`. Report observed and inferred activations separately; a missed trigger is not by itself a reason to add a rule.
- Current analyzer intent labels include `analysis-workflow`, `architecture-design`, and `planning`; verify mapping changes with `uv run pytest test/test_skill_analyzer.py`. Keep source and analyzer ownership aligned.
