---
description: Generate weekly WAR report from normal work repos plus gcc_automation
argument-hint: "[extra instructions]"
---

Generate my weekly WAR report using the war-report skill. Extra instructions: $ARGUMENTS

- Include the usual WAR work repos under `C:\Projects\Work\Gitlab\` plus `C:\Projects\Work\Github\gcc_automation`. No other GitHub or personal repos. Apply the normal filters and exact author email matching with `get-user-commits.py` to every repo.
- Write `war-YYYY-MM-DD.md` using the skill format. Output directory precedence: `WAR_ROOT`, `CLAUDE_WAR_ROOT`, `~/.claude/war`.
- Write for a government contracting officer. Establish that this work supports local development, staging and testing environments. Describe outcomes, readiness and risk reduction, not commit subjects or internal mechanics. Use 3-5 entries, normally at most one per active day, one sentence each, ideally under 20 words.
- Return the full report followed by its saved path.
