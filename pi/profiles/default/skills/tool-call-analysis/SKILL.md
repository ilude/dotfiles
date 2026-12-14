---
name: tool-call-analysis
description: Classify and analyze tool-call and subagent failures without confusing legitimate command, test, HTTP, or application outcomes with failures of the tool mechanism. Use for session reviews, failure counts, recurring-error analysis, and diagnosis of tool or subagent reliability.
---

# Tool-call analysis

On demand only, not new telemetry or indexing. Retrieve **all** `classification` records via `onclave_improvement` before reviewing; find relevant `analysis` and linked incidents as needed. Freeze profiles and exact `[since, until)` interval. Follow [centralized storage](../agent-process/SKILL.md#centralized-storage).

- **Mechanism failure:** the tool or child runtime did not honor its contract (execution, transport, rendering, lifecycle, recording or result delivery).
- **Use failure:** valid mechanism, wrong tool/arguments/CLI/cwd, or wrong child assignment/authority/model.
- **Command/application outcome:** correctly reported command failure, HTTP error, test failure, refusal, cancellation, or protocol-correct blocked/waiting child; not a tool failure.
- **Interpretation/output failure:** correct transport and evidence, wrong conclusion or weak child answer; not a delivery defect.

Confirm cause from call, result and relevant follow-up. Group by demonstrated mechanism, not superficial wording. Recurrence needs two independent sessions; a same-session loop is one incident. Distinguish recovered failures and exclusions. Report occurrence and distinct-session counts with representative coordinates, cause confidence and remediation.

Capture one `analysis` record per review with exact scope, methods and coverage, categorized counts, isolated incidents, related IDs and unresolved work. Use `classification` records for operator corrections and `review` records for detailed reports, not Git artifacts. Update this skill only with operator approval.
