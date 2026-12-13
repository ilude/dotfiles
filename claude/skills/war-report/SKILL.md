---
name: war-report
description: Generate weekly activity reports (WAR) from git commits. Analyzes commits Sunday-Saturday, creates bullet summaries. Activate when user mentions "war report", "weekly report", "activity report", "WAR", or asks about weekly work accomplishments.
---

# War Report Generator

## Process

1. **Get date context**
   - Run `date` to get current date
   - Calculate the Friday date for the report filename
   - Determine Sunday-Saturday range for the week (e.g., "2026-01-12" to "2026-01-18 23:59:59")

2. **Discover git repositories**
   - Scan `C:\Projects\Work\Gitlab\` (or `CLAUDE_WAR_ROOT` env var if set) for all directories containing `.git/`
   - Use: `find /c/Projects/Work/Gitlab -name ".git" -type d 2>/dev/null | sed 's|/.git$||'`
   - **Only scan GitLab repositories.** GitHub repos (e.g., `C:\Projects\Work\Github\`) are personal/non-TEAMS projects and must NOT be included in WAR reports
   - This finds all active git projects automatically

3. **Gather commits from each repo**
   - Use the `get-user-commits.py` script for exact email matching
   - Command: `python ~/.claude/skills/war-report/get-user-commits.py <repo_path> "<since_date>" "<until_date>"`
   - Script automatically gets user email and filters to exact matches only
   - Skip repos with no commits in the date range
   - Only include repos with activity in the final report

4. **Review prior week's report**
   - List files with: `ls -la ~/.claude/war/` (glob patterns unreliable on Windows)
   - Read the most recent `war-YYYY-MM-DD.md` file
   - Identify ongoing work threads that continued this week
   - Note any work that was started last week and completed/progressed this week

5. **Write the summary** to `~/.claude/war/war-YYYY-MM-DD.md` using Friday's date.

## Output Format

Use `D Mon: Summary` in chronological order, without headers, bullets, indentation, zero-padded days, or trailing periods. Combine related commits from the same day; use separate entries for distinct work. Each entry is one or two active-voice sentences in past tense naming the feature, component, or system and what was accomplished.

**Good example:**
```
9 Feb: Developed edit models for onboarding applications and implemented update functionality with improvements to data parsing and service calls
9 Feb: Resolved unit test failures caused by dirty state persistence and null group handling in the onboarding workflow
9 Feb: Refactored AppSettings configuration to consolidate redundant entries across multiple files, improving clarity and maintainability
10 Feb: Developed a typeahead filter box for transaction log actions and integrated Angular spec test coverage for the new component
10 Feb: Rewrote the Trusted Agent data deletion action to use GUID identifiers and implemented a corresponding retrieval function
11 Feb: Fixed a routing misconfiguration that caused the "Manage Apps" page to return a 404 by correcting the route mapping in the application config
```

Avoid generic entries like `9 Feb: Fixed a bug`. Name the outcome, for example `9 Feb: Fixed a null reference in the onboarding form validation`.

**Write for managers, not engineers.** The audience is leadership reviewing weekly accomplishments. Keep language high-level and outcome-focused:
- NO version numbers (e.g., "v1.2.0", "3.8.1")
- NO instance types or resource specs (e.g., "t3.xlarge", "m5.large")
- NO plugin/package names (e.g., "fleeting-plugin-aws", "zsh-autosuggestions")
- NO file paths, config keys, or CLI flags
- NO Git internals (SHA hashes, branch names, submodule refs)
- Say "upsized cluster nodes" not "migrated from t3.large to t3.xlarge"
- Say "improved spot instance resilience" not "upgraded fleeting-plugin-aws to v1.2.0"
- Say "standardized CI pipeline" not "renamed .gitlab-ci-repo.yml to .gitlab-ci.yml"

## Critical Rules

**No AI mentions or AI-related work.** Never include AI-related commits, work items, or tooling in the report. Filter out:
- Any commits mentioning "Claude", "AI", "Bedrock", "OpenCode", or similar tools
- Developer setup scripts for AI tools
- AI tooling configuration, hooks, or integrations
- Documentation related to AI development workflows

These are internal development tools and should not appear in work accomplishment reports. Focus only on business deliverables and infrastructure work.

**Continuity matters.** Always review last week's report first. If work continues from prior week, integrate it naturally with phrases like "completing prior week's [description] work" within the bullet point itself. Keep the section structure clean without "(continued)" markers in headers.

Keep one report per week in the gitignored `~/.claude/war/` directory.
