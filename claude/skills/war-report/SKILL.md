---
name: war-report
description: Use for weekly work activity or accomplishment reports from GitLab commits.
---

# Weekly activity report

- Report Sunday through Saturday using Friday's date in the filename. Scan work GitLab repositories under `C:/Projects/Work/Gitlab/`, or `CLAUDE_WAR_ROOT` when set. Exclude personal GitHub repositories.
- For each active repository run `python ~/.claude/skills/war-report/get-user-commits.py <repo> "<since>" "<until>"` for exact author email matching. Omit repositories with no matching activity.
- Read last week's report for continuity. Write one file, `~/.claude/war/war-YYYY-MM-DD.md`, in the ignored report directory.
- Use chronological `D Mon: Summary` lines, with no headers, bullets, zero-padded days, or trailing periods. Group related work on the same day; describe continued work inline.
- Write past-tense outcomes for management. Include only business deliverables and infrastructure work. Exclude internal developer tooling, version numbers, resource sizes, package names, paths, flags, and Git internals.
