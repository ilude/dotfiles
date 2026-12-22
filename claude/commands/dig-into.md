---
description: "Background research agent - launches parallel researchers to investigate a topic and write findings to .specs/"
---

# Background research

Parse `/dig-into <topic> [--file <path>] [--stub <slug>] [--academic|--practical|--compare]`. Ask for a topic if missing.

- `--file`: use the exact path and read it before integrating findings.
- Otherwise write `.specs/<stub-or-topic-slug>/research-<YYYYMMDD-HHmmss>.md`.

Launch a background coordinator with scope, flags, and destination. It dispatches independent source tracks where supported: formal sources, official technical guidance, reference implementations, and practical experience. Weight them by flags and consolidate into one note with conclusions, source links, evidence gaps, and follow-up questions. Use the active client's routing and background features; if background execution is unavailable, report that rather than claiming it started.

Return control with the destination as soon as the launch succeeds. Report completion when the coordinator returns, not while research is running.
