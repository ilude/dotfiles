# Commit

Use `uv run python <dotfiles>/scripts/commit-helper` from the target repository. The helper is shared by Claude and OpenCode; Pi uses its own commit extension.

1. Run `status-json` and `stage-plan`; for explicit paths use `stage-plan --paths <paths...>`. Stop on conflicts or a `block` entry. Default to all eligible changes, including existing work; honor explicit exclusions, path scope, and repository boundaries. Ask before adding ignore rules or staging ambiguous data or binaries.
2. Scan eligible changes for secrets before staging. Do not echo secret values. Skip content scanning for files confirmed encrypted by an initialized git-crypt filter. Stop on exposed credentials.
3. Group related changes. Stage only entries marked `stage` with `safe_to_git_add: true`. Do not restage `keep_staged` entries, including staged deletions that intentionally leave ignored files on disk.
4. After any failed `git add`, stop before committing. Report the error and current index; ask whether to retry, skip, or abort. Do not silently commit a partially staged subset, force-add an ignored path, or undo existing staging.
5. Validate each subject with `validate-message "<subject>"`. Use conventional subjects and plain text without emojis. For a multi-commit batch, run the test hook's suite once if the configured pre-commit hook would repeat it; stop if checks fail. Use `--no-verify` only for that tested batch or on explicit request. Use `COMMIT_GUARD_BATCH=1` only for intermediate commits so the final commit guard can check for missed files.
6. Recheck `git status --short` after committing. Continue with eligible in-scope files; report approved skips and unrelated paths separately. Push only if `push` was requested, and report any push error without rewriting history.

Report prepared, committed, and pushed status separately, with actual commit hashes and subjects and final short status.
