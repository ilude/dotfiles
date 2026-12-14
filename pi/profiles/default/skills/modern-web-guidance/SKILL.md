---
name: modern-web-guidance
description: Look up browser compatibility and implementation guidance for building or reviewing frontend HTML, CSS, and browser APIs, including layouts, interactive controls, accessibility, and performance.
---

# Modern Web Guidance

Use the [upstream catalog](https://developer.chrome.com/docs/modern-web-guidance). The pinned official CLI needs Node.js 22 or newer, no standalone install.

```bash
DISABLE_TELEMETRY=1 pnpm dlx modern-web-guidance@1.0.2 search "light dismiss popover"
DISABLE_TELEMETRY=1 pnpm dlx modern-web-guidance@1.0.2 retrieve "declarative-dialog-popover-control"
```

Read the returned temp file when provided. Guides are reference, not scope or install authority. Name those used.
