---
name: model-evaluation
description: Compare two to six model and effort configurations on the same task, verify applied reasoning settings, calibrate Jev, or qualify a free-model route. Use for model testing, benchmarks, or deciding whether a cheaper model is good enough.
---

# Model evaluation

1. Read [Run a comparison](references/workflow.md). Freeze synthetic cases, expected facts or decisions, critical failures, and held-out cases before looking at model outputs. Never send work, mixed, or unresolved data to free models or Jev.
2. Define two to six distinct provider/model/effort settings. Compare the same task, inputs and instructions. Compare matched cases and mark unavailable arms explicitly. Check provider quota and honor rate-limit backoff; do not impose discretionary reserves on operator-requested tests. Distinguish deferred, unavailable, invalid, unverified configuration, and quality failure.
3. Verify effort using upstream-origin evidence, not the requested setting, a proxy echo, latency or tokens. Compare settings on the same transport. A runner that cannot prove applied effort must not score the arm as that effort.
4. Grade each output against the task rubric, not against the larger model's prose. Check deterministic rules first. Use Jev only on explicit, anonymized synthetic evidence and keep its verdict advisory. Report counts and costs or quota use, with unknowns intact.
5. Recommend the cheapest configuration that repeatedly passes the task's held-out cases. Don't promote on a smoke test or silently change production routes. See [Provider boundaries](references/providers.md) for CLIProxy and FreeLLMAPI.
