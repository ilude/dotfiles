---
name: firecrawl
description: Extract structured page content, discover image/news results or site URLs, and collect bounded page sets with Firecrawl. Load for extraction workflows, mapping/crawling, or Firecrawl-specific requests. Prefer native search/fetch; use the bundled HTTP helper only for explicit capabilities outside that interface.
---

# Firecrawl

Route ordinary work via [web-tools](../web-tools/SKILL.md). Use strict `provider: "firecrawl"` for web/image/news search and `backend: "firecrawl"` for one-page fetch. Search does not implicitly scrape hits and shares scrape credits. JSON/schema extraction must be explicit. Native uses basic proxy with default cache, no incidental OCR, enhanced retries, Interact, screenshots or LLM cleanup.

For explicit map/crawl or unavailable native operations, use [invoke-firecrawl.ps1](scripts/invoke-firecrawl.ps1) via `pwsh`. It calls only `https://api.firecrawl.dev/v2`, returns full JSON, and reads `FIRECRAWL_API_KEY` or exactly that BWS secret from `config/bws/settings.local.json` using `BITWARDEN_ACCESS_KEY`. No new key store, secret dumps, or flags containing credentials. See the [BWS recipe](../browserbase/references/credentials.md).

- `-ApiPath /map` discovers URLs; `/crawl` requires authorized path scope and small explicit limit. Retain the job ID for status and exact cancellation. Schedule external checks rather than poll.
- See [Firecrawl API docs](https://docs.firecrawl.dev/api-reference/endpoint/scrape) for current request formats. `firecrawl-cli` is optional; do not install it, an SDK or upstream skills without approval.
- No helper fallback around screening, incidental premium modes, recurring jobs or private data export. Preserve exact screenshot/job IDs when required; no Browserbase session/replay is expected.
