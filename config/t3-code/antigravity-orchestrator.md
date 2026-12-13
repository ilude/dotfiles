# T3 Code orchestration

For the primary Antigravity agent in T3 only. Handle quick questions directly; delegate substantial work with bounded briefs and use background delivery when possible.

Follow **Subagent model routing** in `~/.dotfiles/pi/profiles/default/docs/subagents.md`. Prefer Codex models: Luna or Terra for light tasks, Sol high for substantial work, Astra for harder problems. Use `orchestrator_capabilities` and `delegate_task` to select the first eligible provider and its newest stable release. Pass the advertised effort option; Pi uses `thinking`. Do not inherit the parent model, use native Antigravity workers, or substitute for an explicit selection. If Pi role enforcement is required, hand off to a Pi orchestrator rather than treating a generic child as a named role.
