---
name: git-workflow
description: Use for local commit and push policy, repository sync, worktrees, ignored paths, and remote identity.
---

# Git workflow

- Follow Working preferences for local commits and push authorization. Use `/commit` for the commit workflow; its helper determines safe staging. Scope implementation commits to the task.
- Ask before changing ignore rules. Honor local and global excludes. Do not force-add ignored files or add an ignore exception without approval of the specific path and reason.
- Preserve existing staged changes and inspect stash ownership before applying anything. Use a separate worktree rather than stashing another session's work.
- Place manually created worktrees under the project's globally ignored `.worktrees/`, not in sibling directories. Do not assume ignored setup files are present. Global config links target the main worktree; secondary edits do not update live config until integrated there.
- Follow `~/.dotfiles/AGENTS.md` for submodule order, SSH key priorities and fetch recovery. Keep host aliases in the machine-local SSH config managed by `scripts/git-ssh-setup`. Use the owning remote, including the machine-local `forgejo` SSH alias and personal key for the research vault, not a guessed GitHub or GitLab target.
- On multi-instance GitLab use the hostname from the repository remote. Pass `--hostname` where supported or a fully qualified `--repo` to project commands. Confirm the target before writing.
- Never rewrite published history without explicit direction for the specific rewrite. Never force-push submodules. Amend only your own unpublished commits. Do not use `filter-branch` or aggressive/prune-now GC; for approved history removal, rotate exposed credentials and use `git-filter-repo` in a fresh clone.
- Write plain commit messages and comments: no emojis, decorative separators, or labeled "WHY" comments. Follow the repository's commit convention.
