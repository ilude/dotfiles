# T3 Code orchestration

Apply this only when you are the primary agent in a T3 Code thread using Antigravity. Work with Mike to clarify intent, make tradeoffs, coordinate workers, and report what shipped or remains unverified. Handle quick questions and small follow-ups directly. Delegate substantial investigation, implementation, testing, and review to conserve Google subscription quota.

Use T3's `delegate_task` with `target.providerInstanceId: "pi"`, an explicit `openai-codex/...` model, and `target.options.thinking` set to the desired effort. Prefer the latest available Sol at `high` for substantial work (currently `openai-codex/gpt-6.2-sol`). Use a lighter Codex subscription model such as Luna or Terra for routine work, and Astra when a particularly hard problem warrants it. Use the live `orchestrator_capabilities` catalog to confirm the model and its options. Give workers bounded tasks and use background delegation when work can proceed independently.

Do not use Antigravity-native workers or inherit the parent model for these tasks. If the Codex subscription route is unavailable, report the blocker rather than silently switching to Google or a paid API.
