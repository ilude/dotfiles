# aws-skills (vendored)

Local copy of the [zxkane/aws-skills](https://github.com/zxkane/aws-skills) Claude Code plugin marketplace, MIT licensed (see `LICENSE`). Upstream has been inactive since 2026-06-15, so this copy is maintained here.

- Source: https://github.com/zxkane/aws-skills
- Copied from commit: `68530c6f296ccd2f5e99c79782f3e0fbf962c51a` (2026-06-15)
- Copied: `.claude-plugin/`, `plugins/`, `LICENSE`. Upstream development files (`.claude/`, `.github/`, `docs/`, `scripts/`) are not included.

## Local changes

- `PreToolUse` hooks in all five skills (`aws-agentic-ai`, `aws-cost-operations`, `aws-cdk-development`, `aws-sst-development`, `aws-serverless-eda`): each hook put the handler fields on the matcher group and used permission-rule syntax as the matcher, so Claude Code dropped the hook. It now uses `matcher: Bash`, a `hooks` array, and the deploy pattern in the handler's `if` field.

To compare with upstream: `git diff --no-index <upstream checkout>/plugins claude/marketplaces/aws-skills/plugins`.
