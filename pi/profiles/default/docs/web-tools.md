# Web tools

Set up `pi/profiles/default/extensions/web-tools/` with `pnpm install --ignore-workspace --frozen-lockfile`, then `/reload`. Dependencies are local; no global `~/.env` loading. See [web tool selection](../skills/web-tools/SKILL.md) for provider routing and cloud limits.

- `web_search` accepts `query`, `exact_phrases`, `exclude_terms`, `site`, `num_results` (1-20, default 5), `kind` and `provider`. `SEARXNG_URL` defaults to `https://searxng.ilude.com/search`. Preserve its `engines` parameter unless the tool argument overrides it; `engines: []` uses server defaults and `["github"]` selects GitHub. Supplying engines makes the route SearXNG-only. `SERPER_API_KEY` and `BRAVE_SEARCH_API_KEY` are lazy reads of exact BWS records via `BITWARDEN_ACCESS_KEY`, with same-name environment overrides.
- `web_fetch` accepts `url`, `max_chars` (1-50000, default 8000), `backend`, `render`, and explicit `format: "json"` with `schema`. Plain text, Markdown, CSV, JSON and XML are supported. Explicit backends do not substitute. Auto mode retains useful partial content; render-required requests cannot use static fetch, and oversized JSON omits unvalidated structured data.
- Acquisition budgets are 20 seconds for search and 60 seconds for fetch, including credentials. Screening is separate. Source output is bounded to 45000 bytes/1800 lines, with fetch also applying its character limit. Native result details expose backend, final URL, attempts, truncation and recovery; parsed text starts with `websearch: <query>` or `webfetch: <url>`. Raw gateway headers, cookies and debug receipts are not returned. Full pages are not saved.

## Adaptive gateway and outage recovery

Public fetch defaults to `https://fetch.ilude.com`; read the exact `WEB_FETCH_GATEWAY_CLIENT` BWS record lazily via `BITWARDEN_ACCESS_KEY` and `uv`. The bearer token is cached only in session memory. `WEB_FETCH_GATEWAY_URL` and `WEB_FETCH_GATEWAY_TOKEN` override defaults. Public URLs can use gateway direct, Trawl browser or Jina. Private/local URLs bypass the gateway and cloud providers; public Jina fallback sends the original URL and query string to `r.jina.ai`.

The first gateway availability failure permits local recovery in auto mode. Three consecutive availability failures open a 30-second circuit, then one request probes while others use local recovery. Site errors, auth errors and cancellation are not outage counts. Reload or endpoint/credential changes reset the circuit. Explicit Trawl/Jina requests never recover silently through another backend.

- Compare with `backend: "direct"` then `backend: "trawl"` if required content is missing. At `https://quotes.toscrape.com/js/`, direct shows the shell; Trawl should render the quotes. A 200 or `useful` receipt does not verify fields.
- If strict Trawl returns `503 backend_unavailable` while direct succeeds, inspect authenticated `/v1/fetch` errors and browser pool state. `Browser quarantined after unverified cleanup` can persist with an idle pool. A targeted gateway-container restart cleared it on Hatchery; verify with strict Trawl, not just `/healthz`. A site challenge is not a gateway outage.
- Local recovery tries Node first. Only a transport failure can try native `curl.exe` on Windows or `curl` elsewhere, without a shell wrapper. Curl verifies TLS, pins validated addresses, checks redirects and bounds body/time. Node's check-before-fetch is not DNS pinning. Metadata checks include IPv4-mapped IPv6. Recovery uses the remaining acquisition budget and the same extractor and final screening.

## Basic prompt-injection screening

A tool-free authenticated native `openai` Luna call at low reasoning receives bounded source content and a fixed review prompt, not conversation, tools or credentials. Private/local acquisition still sends content to that provider for screening. Query headers and empty search results are not reviewed.

A flagged search or fetch shows **Read it anyway?** with up to three exact excerpts if UI is available. Approval releases that response once as untrusted material with `flagged-approved`, not permission to execute instructions or trust future responses. Decline or no UI blocks flagged material; cancellation cancels the call. A missing model, invalid verdict or 15-second review timeout returns original content with **Not screened**, with no fallback reviewer. Nested usage goes to Pi accounting. This is best-effort detection, not a security boundary.

## Validation

```bash
cd pi/profiles/default
pnpm test web-tools
pnpm exec tsc -p tests/tsconfig.web-tools.json
```

`PI_WEB_LIVE=1` enables the SearXNG/Luna smoke with network and model usage. Linux gateway checks run in the owning infrastructure repository.
