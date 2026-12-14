---
name: browserbase
description: Use native Browserbase search/static/rendered retrieval or explicit hosted browser interaction and screenshots. Load for Browserbase-specific work, cloud interaction, replay/debugging or Stagehand integration.
---

# Browserbase

Choose via [web-tools](../web-tools/SKILL.md). Native search is included Parallel fast web search, without scraping or browser sessions; no structured filters, verticals or deep mode. Static Fetch uses raw HTTP and local extraction, with separate explicit JSON Extract allowance. Rendering owns a fresh public session and releases it; never reuse contexts, local cookies or profiles. A failed release or partial result does not justify another session. No CLI/auth smoke needed for native calls.

## Interactive work or screenshots

- Use the `browse` package, not deprecated Browserbase packages. Check `browse --version`, `node --version` and exact CLI help; ask before installation. Do not use local/auto-connect to replace local Brave. See [onboarding](references/onboarding.md), https://browserbase.com/SKILL.md and https://docs.browserbase.com for unfamiliar operations.
- Use existing `BROWSERBASE_API_KEY` or the [BWS credential recipe](references/credentials.md). `browse cloud projects list` verifies access. Key resolves the project; no project ID in env or SDK constructors. Do not expose or persist secrets.
- On Windows npm PATH failures, prepend the resolved Node directory and remove stray quotes for the affected command only, not saved PATH.
- Open with `browse open <url> --remote --session <unique-name>`. Use that unique session on driving commands, snapshot current refs and preserve the exact returned remote ID and live/replay URL. Verify that ID in `browse cloud sessions list`; stop only the session owned by the task.
- For Stagehand use current V4 docs at https://docs.stagehand.dev/llms.txt and server-side caching, not a local V4 cache directory. Keep existing Playwright/Puppeteer/Selenium automation when present. Contexts and Functions are separate persistent auth/deployment choices, not defaults.
- Assume Free unless evidenced. Proxies require Developer or higher. No automatic upgrade, premium modes, optional placeholder keys, upstream skill install, private data export or account changes.
