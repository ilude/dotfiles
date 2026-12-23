---
name: hermes
description: Work on Hermes itself, its scheduled watches, integrations, session search or analytics. To hand Hermes a task, use ask-agent.
---

# Hermes

- To send Hermes a task and get the answer, use [ask-agent](../ask-agent/SKILL.md). Hermes owns scheduled routines and its Telegram alerts.
- [Trawl](../../docs/web-tools.md#adaptive-gateway-and-outage-recovery) rendered a public JS page from Hermes through a one-time authenticated request, not a global backend migration. Local Chromium/CDP and separate Playwright Firefox were also tested.
- Hermes `session_search` gives native message IDs; `hermes_log_analytics` gives bounded local SQLite queries. `onclave_hermes_analytics` reads ClickHouse metadata for enrolled deployments only, not all transcripts. Do not upload transcripts or enable automatic expiry.
- The Hermes CLI over SSH needs `PYTHONPATH=~/.hermes/tools/python-extras` to reach its MCP servers. The gateway service sets this itself.
