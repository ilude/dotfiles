---
name: web-tools
description: Use native web search and one-page retrieval/extraction, or choose explicit cloud interaction and local Brave when browser state is required. Load for web research, image/news discovery, scraping, screenshots, browser automation or self-hosted Steel CDP.
---

# Web tool selection

Use native `web_search` for discovery and `web_fetch` for one URL. Honor explicit providers; do not rebuild native fallback with shell calls. For upstream activity load [issue-research](../issue-research/SKILL.md).

- Search auto tries SearXNG, eligible Serper/Brave, Firecrawl, then included Browserbase on acquisition failure. `engines` is SearXNG-only, including an empty list for server defaults. Image/news: SearXNG/Serper/Firecrawl; Brave entitlement is unverified, Browserbase is web-only and lacks structured filters.
- Fetch auto keeps suitable local/gateway/Trawl/public Jina routes, then eligible Browserbase static, Firecrawl and fresh owned Browserbase rendering. `render: true` excludes static. Jina is remote. Static Browserbase never runs JavaScript; explicit JSON/schema uses account-supported extraction, not an interactive agent. Oversize JSON omits `data` with `dataOmittedReason: "size-limit"`.
- Search/fetch budgets are 20/60 seconds including credentials; screening and owned cleanup are separate. Useful partial/empty results do not trigger automatic fallback. Both cloud accounts are Free; accept normal caches (Firecrawl two days), no paid/deep modes, premium proxy retries or invented reset times.
- Luna screens acquisitions. **Read it anyway?** permits that response only, not execution or future trust. With no approval/UI it stays blocked. Never switch provider to evade screening. Private/local acquisition stays on the workstation, but Luna can send retrieved data to its provider. Skills and helpers do not grant role authority.

Use [Browserbase](../browserbase/SKILL.md) for authorized cloud interaction/screenshots, [browser-tools](../browser-tools/SKILL.md) for local Brave/localhost/login, and [Firecrawl](../firecrawl/SKILL.md) for explicit map/crawl, not automatic fallback. Save requested artifacts under system temp or verified ignored `.tmp/<task>/`; a URL alone is not a saved file. See [capability observations](references/capability-status.md) for dated live versus fixture coverage.

## Self-hosted Steel

Only on explicit request from the trusted network; native Brave tools do not operate Steel. POST `https://steel.ilude.com/v1/sessions`, keep the session ID, and fetch `https://steel.ilude.com/json/version`. Connect to its `/devtools/browser/<id>` path and query on `wss://steel.ilude.com`, not the upstream `ws://localhost` origin or bare session WebSocket. Discover the path each time and verify `Browser.getVersion`. Use your own tab; close it and POST `/v1/sessions/<session-id>/release` when done.
