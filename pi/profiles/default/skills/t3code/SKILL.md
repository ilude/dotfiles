---
name: t3code
description: Operate and diagnose T3 Code hosting Pi, including model defaults, isolated test threads, extension reload, and requested desktop screenshots. Use for T3 interface validation and local integration work, not ordinary coding inside T3.
---

# T3 Code

Use the repository-owned Pi default profile; setup is `scripts/t3-code-setup.mjs`. For extension work use [pi-extension](../pi-extension/SKILL.md); for the customization fork use [t3-customization](../t3-customization/SKILL.md).

- Distinguish desktop, T3 server, thread, Pi session and child task IDs. T3 runs `pi --mode rpc`; `T3_PI_MCP_EXTENSION_PATH` signals integration and `T3_PI_RUNTIME_MODE` defines mapped mode. Neither proves ownership; RPC alone is not T3. Never expose `T3_MCP_BEARER_TOKEN`. Compare Windows bare `t3` with `$HOME/.t3/bin/t3.cmd` / `T3CODE_CLI_PATH`.
- Use exact app-owned T3 MCP tools and completion notifications. Use installed `t3 thread` CLI only for supported host-side operations; Pi native `subagent` and `session_launch` are different.
- Read [validated workflows](references/validated-workflows.md) before reload/capture. Use `/reload-runtime` on an idle, bootstrapped target with no active/retained native children. It reloads without replacing process or conversation. Old RPC targets without the extension need a fresh runtime, not terminal `/reload`. Do not reload the working orchestrator just to test.
- For requested Windows desktop evidence use [open-thread.ps1](scripts/open-thread.ps1) with exact returned link, then [capture-window.ps1](scripts/capture-window.ps1) and inspect the PNG. Navigation activates the target without typing and unsets `ELECTRON_RUN_AS_NODE` for its launcher only. Capture does not activate; it needs a visible, non-minimized window and may include overlap. No route-restoration API. Browser preview does not automate the app shell. Separate message acceptance, reload, response and visual verification, including provider errors.
- `/task-clean` removes finished one-shot tasks with no future run in this T3 project; also runs before reload and after successful manual compact. Pending/paused/recurring/webhook tasks, other projects and thread history are untouched.
- RPC `get_available_models` and `get_state` expose catalog and running selection. Synthetic **Pi default** means inherit; use provider-qualified ID and thinking option for explicit selection. `~/.t3/caches/pi.json` can lag. Environment settings are `~/.t3/userdata/settings.json`; appearance uses `client-settings.json`. No live SQLite edits or second server against live userdata.
- Pi notifications become T3 system notices; terminal footer/ANSI colors are unsuitable. Place host-specific presentation in adapters.
- Antigravity ACP changes client, not a Pi role's model. It does not inherit frozen skills/tools/templates. Children return routing to the orchestrator; no shell `agy` or post-failure substitution. ACP uses project `.agents/skills`; `.gemini/skills` wins collisions, and `~/.agents/skills` is not an ACP global source. See [discovery rules](../../../../../modules/t3code/docs/user/providers-antigravity.md#skills-and-attachments); these do not cover direct `agy`.

Installed tool/help behavior takes precedence over [upstream docs](https://github.com/pingdotgg/t3code) for the current runtime.
