# Onclave in default Pi

Onclave gives Pi the private vault (`/yt`), the session archive, analytics and
improvement records. Subagents do not load it.

## Loading and connection

Bare `pi` loads `extensions/onclave-pi.ts`, a thin loader for
`modules/onclave/extensions/onclave-pi/src/onclave-pi.ts` in the owning dotfiles
checkout. Initialize that module and install its pnpm workspace dependencies.
See the adapter's package manifest for peer versions.

The endpoint comes from `--onclave-url`, then `ONCLAVE_API_BASE`, then the BWS
record of that name. The vault token comes from `ONCLAVE_VAULT_MCP_TOKEN`, then
the BWS record of that name. BWS needs `BITWARDEN_ACCESS_KEY`,
`BITWARDEN_API_SERVER`, and `ONCLAVE_BWS_PROJECT_ID`, and runs
`~/.local/bin/bws` (`bws.exe` on Windows).

Startup never blocks Pi. Temporary BWS or network failures retry three times,
then every minute after one warning. Configuration errors stop at once and show
`Onclave: unavailable` in the footer; fix them and restart Pi. The footer is
empty while Onclave works. `/onclave` shows the current state and endpoint.

The archive, analytics and improvement tools sign requests with the unencrypted
OpenSSH Ed25519 key at `~/.ssh/id_ed25519`. The vault tools come from Core's
`/mcp` endpoint, which owns their names and schemas for every harness. They
appear once the session has connected.

For scheduled routines, Telegram alerts or a one-shot Hermes request, see
[Hermes routing](../skills/hermes/SKILL.md).

## Offline implementation checks

From `modules/onclave/`: `pnpm run check`.

From `pi/profiles/default/`:

```sh
pnpm run typecheck
pnpm test onclave-pi.test.ts
node scripts/onclave-smoke.mjs
```

The smoke uses the installed loader with a temporary profile and no session/network calls. These checks do not verify the deployed service.

## YouTube vault and backfill

`/yt` activates the vault tools it needs. After an ingest or reprocess, the
adapter waits for the job outside the model and starts one turn with the result.
Pending jobs are recorded in the session and resume after a reload or when the
session is reopened. If the session stays closed there is no notice, but the
result is in the vault. Failures show a bold `FAILED` heading and the supplied
reason. `/yt` does not fall back to local fetching. Use `/yt-local` only for an
explicit local transcript or metadata fetch. The retained Python fetchers live
in `tools/onclave-youtube` and write under `~/.dotfiles/yt/`.

Content reads are compact by default. Request documented `fields` for details
such as `outline`, or `full: true` for the complete visible record. Transcripts
are paged and default to the `analysis` variant; `original` is explicit.
SponsorBlock is consulted lazily only by whole-transcript access when its stored
snapshot is missing or an eligible empty result has expired. Unavailable or
untimed filtering is reported explicitly as a limitation, not as proof of no ads.
Legacy analysis artifacts can be prepared on access, but this does not regenerate
historical summaries or embeddings; reprocess and reindex remain explicit.
Bare ingestion does not trigger repository research or repository changes. See
the Onclave [YouTube context contract](../../../../modules/onclave/docs/guides/youtube-context.md)
for the service/client shapes and SponsorBlock attribution.

The optional `tools/onclave-backfill` worker is registered by the installer as a
native per-user daily and login-triggered job. It scans complete local caches
before making any request, fails fast for the run, catches up at login, and
removes a cache only after verified upload. Configuration is written to
`~/.dotfiles/yt/onclave-backfill.json`; it stores an endpoint and key path, not
key contents. Unsupported schedulers warn without a cron fallback. `--disable` stops future runs; `--uninstall` removes only repository-owned definitions.
