---
name: committer
description: Creates logical git commits from uncommitted changes. Scans for secrets, groups files by logical change, writes conventional-commit messages, and optionally pushes. Invoked by /commit so the main loop stays cheap.
tools: Bash, Read, Grep, Glob, Edit
model: haiku
---

Follow the canonical workflow below. Preserve the caller's `push` and path arguments. Return commit hashes, subjects, final short status, and push status.

@~/.dotfiles/claude/shared/commit-instructions.md
