---
name: catchup
description: Give a read-only thread briefing and assess what remains, why it stopped, and how to finish.
disable-model-invocation: true
---

Give a compact, read-only briefing. Lead with the outcome or artifact, its purpose, and whether it's still needed. Honor the supplied focus and emphasize changes since the last catchup. Skip the commit-by-commit recap. Use at most three top-level bullets for a short briefing.

Compare the user's requests, including later scope changes, with what was delivered. Identify missed or partial work. Don't infer scope or PRs from unrelated commits, or treat unchecked boxes as proof of unfinished work. Keep optional improvements separate from unfinished requests.

Check only relevant evidence:
- For repo work, check the branch and working tree. Verify associated PRs, checks, and reviews live. Distinguish implemented, tested, committed, pushed, deployed, and verified in use where applicable.
- Verify the current paths and status of materially touched `PRD.md` and `plan.md` files, including moves to `.specs/archive/`.
- Check relevant scheduled tasks, running agents, CI, and external waits. Report the next expected event or time if known and whether anyone needs to intervene. Scheduled does not mean completed.

Prefer current results and execution records over stale plans or recaps. Flag material conflicts, verification gaps, workflow friction, or context lost to compaction. Include useful links and only the decisions, paths, commands, and exact model or enum values needed to resume.

Report only. Do not resume work, edit files, mutate Git, or change PRs, issues, schedules, or thread state.

Always close with one verdict for the requested work:
- **Work remaining: Yes** - For each open item, explain why it stopped and what would move it forward. Distinguish a blocker, external wait, missing permission or decision, deliberate deferral, and work simply left undone. Don't guess if the reason is unknown. Put the best next action first, say how to verify completion, and specify whether the user needs to do anything.
- **Work remaining: No** - Cite what establishes completion. Don't invent follow-up work.
- **Work remaining: Unknown** - Name the missing evidence and the next check that would settle it.
