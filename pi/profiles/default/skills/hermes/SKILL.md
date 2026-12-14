---
name: hermes
description: Work with Hermes from Pi or T3. Use for prompt handoffs, scheduled watches and Telegram alerts, Hermes integrations, or choosing between Hermes and Onclave.
---

# Hermes from Pi or T3

- Hermes owns scheduled routines and its Telegram alerts. That bot is not a Pi/Onclave inbox; no Onclave Telegram bridge is deployed.
- Discover `ask_hermes` for a fresh Hermes CLI run. Send only needed context, never credentials/logs/whole threads. The run has Hermes permissions and is not read-only. Do not retry if execution may have started. It does not continue a dashboard or Discord thread, message T3 or choose a T3 model.
- For explicit independent-session contact use `herdr_agent` on the same connected Herdr server or [Onclave](../../docs/onclave.md#communication) for supported Pi orchestrators outside it. Use native delegation for owned children.
- Integration code: [extension](../../extensions/hermes-tool.ts), [SSH transport](../../lib/hermes-ssh.ts). Validate from the intended machine/client. [Trawl](../../docs/web-tools.md#adaptive-gateway-and-outage-recovery) rendered a public JS page from Hermes through a one-time authenticated request, not a global backend migration. Local Chromium/CDP and separate Playwright Firefox were also tested.
- Hermes `session_search` gives native message IDs; `hermes_log_analytics` gives bounded local SQLite queries. `onclave_hermes_analytics` reads ClickHouse metadata for enrolled deployments only, not all transcripts. Do not upload transcripts or enable automatic expiry.

Use ignored active-profile `hermes.local.json` with `{"sshTarget":"hermes-home"}` or the existing trusted `user@host`. The machine running Pi (not necessarily the T3 desktop) needs OpenSSH, verified host keys, noninteractive login without an agent, and server `/usr/local/bin/hermes`. After a fresh session or idle reload, an authorized connectivity check can request exactly `HERMES-OK` with no tools.
