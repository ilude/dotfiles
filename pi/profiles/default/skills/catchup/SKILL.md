---
name: catchup
description: Give a read-only briefing on the current thread, its PR status, and the next step.
disable-model-invocation: true
---

Catch the user up on the work in this thread. Use any focus supplied with the invocation.

Use the conversation to identify the work. Check the current branch and working tree, and verify the live state of any associated PR, including relevant checks and reviews. Don't infer the thread's goal or PR from unrelated commits. Say what you couldn't verify.

Briefly explain what the work is for and whether it's still needed, where it stands (with links when available), what's left, and the one next step you recommend. Skip the commit-by-commit recap.

Report status only unless the user explicitly asks for changes. Invoking `/catchup` does not authorize edits, Git mutations, or changes to PRs, issues, or thread state.
