---
name: pi-log-analytics
description: Analyze existing Pi sessions and usage records across default, legacy, or both profiles. Prefer log_analytics; use read-only JSONL shell tools when it cannot answer. Use for session discovery, tool failures, content lookup, and local usage analysis, not new telemetry or generic databases.
---

# Pi log analytics

Discover deferred `log_analytics` through `tool_search`. Authoritative JSONL remains read-only; no history migration, persistent DuckDB projection, new telemetry or transcript export. See [API examples, bounds and storage](reference.md).

- Preserve exact profiles, sources, `[since, until)`, scope and filters across pages. `cwd` means one checkout, `repository` includes its linked worktrees; mutually exclusive. Use exact `sessionRefs` with file discriminator, not guessed IDs.
- `sessions` reads headers only; `search` scans literal message details/native fields without DuckDB; `follow_up` streams to the exact returned occurrence; `query` accepts native read-only SELECT for broader SQL. No arbitrary roots/filesystem functions, extensions, EXPLAIN, writes or multiple statements.
- Resume with `nextCursor` and identical filters. Replacement/truncation, expiry or changed scope requires a fresh scan; appends past the captured horizon are excluded. `complete:true` covers selected readable input with stated exclusions, not semantic review. Report requested/effective coverage, exclusions, clipping, errors and costs.
- Text search skips general tool arguments/images; `isError:true` is recorded toolResult error, not all failures. For blocking decisions use `filters.subagentBlocking`; exclude role-mandated Strategists via `subagentBlockingReasonSources: ["model","missing"]` when appropriate. Filter versions with `subagentExtensionVersion`. Damage Control diagnostics are separate, not indexed. Count stored records by default; forks duplicate records, and ID-less hashes do not identify occurrences.
- Query auto chooses large for non-exact-session scope or at least 256 MiB; explicit modes override. Report reasons and resource limits; reselect large explicitly if needed. Both modes use 2 GB, two threads and an 8 GiB owned disk budget (`PI_ANALYTICS_LARGE_DISK_BUDGET_BYTES` overrides disk). Per-query storage and metadata-only cache live under ignored `.analytics-state/`; name any cleanup remnant.
- Read-only JSONL shell fallback is allowed if native retrieval cannot answer, within the same confirmed paths and time bounds. Filter by record timestamp even for resumed sessions; disclose samples, parse limits and missing input. Never execute logged commands. `/usage` remains the owned usage report.
