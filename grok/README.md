# Grok Bot and T3

For direct access to Hermes and T3 through the authenticated Agent Comms
connector, see [remote MCP setup](../docs/agent-comms.md#grok-bot-remote-connector).
Use the existing T3 connector for native project and thread management.
These are separate from inbound webhook configuration.

## Owner-chat setup

For both Grok `t3` and ImproverBot, apply [owner preferences](owner-preferences.md)
separately in the bot's existing owner conversation. The source includes the
shared block, role-specific additions and a one-off ImproverBot evidence brief.
Keep live connector bindings and operational evidence out of this repository.

For Grok `t3` only, continue with the native setup below. The owner uses the
native setup tools; the webhook cannot authorize its own replacement, install
skills or dry-run event sources. The routine Markdown is guidance, not an API
export. Reuse existing definitions rather than creating duplicates. Inspect and
read back changes; do not dispatch or trigger tasks to verify setup.

1. In the owner's main T3 conversation, read `t3_environment_read` for the
   existing Onclave Personal Tailnet connector. Confirm its environment ID is
   the paired personal always-on Linux LXC (`t3-home`). Save that ID as the
   expected home identity. Never infer identity from a display name.
2. Make `t3-home` the durable default for personal cross-agent T3
   communication: owner-chat messages, dispatch, callbacks and results. Before
   each operation, verify the selected connector's environment ID against the
   saved ID and confirm Linux. Do not silently route to a desktop, another
   personal environment, or a similarly named connector. If identity or
   reachability cannot be confirmed, stop and report the limitation.
3. Optionally rename the existing connectors in place: Onclave Personal
   Tailnet to `T3 Home`, and T3 MCP Server to `T3 5800X`. First inspect their
   existing bindings and verify each rename changes only its display label,
   preserving connector IDs, credentials, environment bindings, permissions,
   and aliases. If that cannot be established, do not rename. Keep both old
   names as recognized aliases when supported, but resolve aliases to the
   verified connector ID, never by name alone. `T3 5800X` is an explicitly
   selected alternate, not a fallback for home.
4. Update only the existing T3 requests prompt from
   `routines/t3-requests.md`. Preserve webhook and delivery settings. Read the
   prompt back and confirm the home default, identity check, and no-fallback
   rule persisted.
5. Apply `skills/t3-orchestration/SKILL.md` via UpdateSkill, reusing the existing
   skill if present.
6. Follow `routines/t3-active-thread-watch.md` in this conversation. Test only
   if the owner explicitly requests it, using a single home scratch task that
   returns structured status. Verify one delivery, settlement and removal of
   the registration. Do not enable an unscoped watch. If testing fails, report
   the limitation. Do not make live calls as part of setup absent that request.

## Named bots

Use `grok --list-bots` to list Bitwarden routes, not account membership. The default `t3` uses the existing GROK_ROUTINE_WEBHOOK_URL and GROK_ROUTINE_WEBHOOK_KEY. For another bot, configure its own authenticated routine with the same request and callback contract. Store its URL and bearer key in the same project as GROK_BOT_<ALIAS>_WEBHOOK_URL and GROK_BOT_<ALIAS>_WEBHOOK_KEY (uppercase letters, digits and underscores). For example, IMPROVERBOT maps to `grok --bot ImproverBot "task"`. A configured pair does not prove delivery or access to prior chat history.

## Callback host

The helper creates and reads the callback thread on the host sent as `t3_host`: 5800X inside a T3 session there, otherwise t3-home. Use `--t3-host t3-home` for home-only routines or `--t3-host 5800X` from that desktop. This selects a reply thread, not a remote execution target. ImproverBot reports home replies in its chat when its webhook cannot access the home connector. Never resend automatically.

## Local caller

Run from dotfiles. A timeout prints the two IDs needed for a read-only resume:

```sh
python scripts/ask-agent.py grok --thread THREAD --request-id REQUEST
python scripts/ask-agent.py t3 "Return status ok" --provider codex --model gpt-6.3-astra --option reasoningEffort=low --json-schema '{"type":"object","properties":{"status":{"type":"string"}},"required":["status"],"additionalProperties":false}'
```

Schema mode prints only JSON. Model options depend on the home provider.
The installed CLI uses project threads and polling for inbound callbacks;
scratch and settlement belong to outbound MCP dispatch. Personal remote work
defaults to home. A caller-local callback does not change that policy.
