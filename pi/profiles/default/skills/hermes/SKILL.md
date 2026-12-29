---
name: hermes
description: Work on Hermes itself, its scheduled watches, integrations, session search or analytics. To hand Hermes a task, use ask-agent.
---

# Hermes

- Personal remote T3 communication, dispatch and results default to the always-on `t3-home` Linux LXC. Hermes keeps this in `~/.hermes/SOUL.md` and `skills/operations/ask-agent/SKILL.md` on `hermes-home`. Use the agent-comms MCP tools over SSH for personal dispatch, with the home helper as the CLI alternative; do not substitute a desktop. Verify from Hermes with `ssh t3-home 'hostname; systemd-detect-virt; systemctl --user is-active t3code'`.
- The separate `t3-home` MCP entry needs owner OAuth. From an interactive Hermes SSH session with the MCP Python path below, use `hermes mcp login t3-home`. Only after verified sign-in enable it with `hermes config set mcp_servers.t3-home.enabled true`, test with `hermes mcp test t3-home`, then reload the gateway and run the Hermes lean backup. Do not commission a second job to recover a pending SSH request.

- To send Hermes a task and get the answer, use [ask-agent](../ask-agent/SKILL.md). Hermes owns scheduled routines and its Telegram alerts.
- [Trawl](../../docs/web-tools.md#adaptive-gateway-and-outage-recovery) rendered a public JS page from Hermes through a one-time authenticated request, not a global backend migration. Local Chromium/CDP and separate Playwright Firefox were also tested.
- Hermes `session_search` gives native message IDs; `hermes_log_analytics` gives bounded local SQLite queries. `onclave_hermes_analytics` reads ClickHouse metadata for enrolled deployments only, not all transcripts. Do not upload transcripts or enable automatic expiry.
- The Hermes CLI over SSH needs `PYTHONPATH=~/.hermes/tools/python-extras` to reach its MCP servers. The gateway service sets this itself.
