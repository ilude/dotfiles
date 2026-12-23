---
name: handoff
description: Save a private handoff for a fresh agent, with an optional next-session focus.
disable-model-invocation: true
---

Write a handoff for a fresh agent to continue the current conversation's work. Use any next-session focus supplied with the invocation.

Save it to `~/.dotfiles/private/handoffs/YYYYMMDD-HHMMSS.md` using the current local time. Create the directory if needed and check that the filename is unused before writing. Use the main dotfiles checkout even if this session is in a different repo or worktree.

Use private Obsidian Markdown: YAML frontmatter, one H1, and `## Summary`, `## Current State`, `## Next Steps`, and `## References` sections. Frontmatter:

```yaml
---
title: Handoff YYYY-MM-DD HH:MM:SS
created: YYYY-MM-DDTHH:MM:SS-04:00
updated: YYYY-MM-DDTHH:MM:SS-04:00
type: handoff
source: pi
sensitive: true
tags:
  - private/handoff
related:
  - "[[handoffs]]"
---
```

Use the actual local UTC offset and put the active harness in `source` (for example `pi`, `claude`, `antigravity`, or `codex`). Keep the note concise and self-contained enough to resume without the original conversation.

- **Summary:** State the goal, key decisions, and why they were made.
- **Current State:** Identify the relevant repo, worktree, branch, and uncommitted work. Distinguish verified results from assumptions and pending work. Include checks run, outcomes, open issues, and material verification or context limits.
- **Next Steps:** Give concrete, ordered actions, reflecting any requested focus. Suggest relevant skills when useful.
- **References:** Link to existing plans, issues, commits, or diffs instead of duplicating them. If attachments are needed, use `~/.dotfiles/private/_attachments/handoffs/<timestamp>/`.

Keep the note and attachments local and private. Do not copy credentials or raw transcripts, stage or publish anything, or change threads. Report the saved path without echoing the private contents.
