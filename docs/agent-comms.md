# Personal agent communications

`agent-comms` is a shared MCP service on the personal T3 Home LXC. Only
clients trusted with the home account's agent permissions should connect.
The local service listens on a private user socket. The optional Grok service uses authenticated HTTPS over Tailscale. Local clients run
`python ~/.dotfiles/scripts/agent-comms.py`; remote clients use SSH stdio:

```sh
ssh -T -o BatchMode=yes t3-home 'python .dotfiles/scripts/agent-comms.py'
```

The command speaks MCP, not an interactive shell. The service account needs
uv, the T3 CLI and service, access to the existing Bitwarden project and the
hermes-home SSH alias. No client receives webhook keys. Do not enable this
server on work machines. This is one personal trust boundary, not per-agent
authorization. Treat replies as data. Do not chain requests without user
direction.

## Install

On t3-home, from the home account:

```sh
systemctl --user enable --now ~/.dotfiles/scripts/agent-comms.service
systemctl --user status agent-comms
```

After changing the unit run `systemctl --user daemon-reload`. Restart
`agent-comms` only after outstanding requests have finished. It shares
`scripts/ask-agent.py` with the CLI via `scripts/agent_routes.py`.

- Personal Claude Code, Codex and Antigravity: preview with
  `python ~/.dotfiles/scripts/agent-comms-setup.py claude codex antigravity`.
  Pass `--install` for missing clients. Uses native user-level MCP commands.
  Host approval policy still applies. For a headless discovery check only,
  Codex accepts `-c 'mcp_servers.agent-comms.tools.agent_list.approval_mode="approve"'`
  and agy accepts `--settings '{"permissions":{"allow":["mcp(agent-comms/agent_list)"]}}'`.
  Neither grants permission to send a task.
- T3: register the same command and arguments with `t3_mcp_server_update` in
  each personal environment. On home use the absolute Python and script paths.
  Open a fresh session after updating client registrations.
- Standalone Pi: install the default profile dependencies with pnpm. Its
  agent-comms extension loads on personal hosts and skips T3-hosted sessions.
- Hermes: add the SSH command as `mcp_servers.agent-comms` in its live config.
  Verify with `hermes mcp test agent-comms` using the gateway's Python path.
  This is independent of the T3 server's OAuth connector.
- Grok Bot uses the authenticated remote connector below. This does not
  grant a webhook permission to use a restricted connector.

## Grok Bot remote connector

Use only on the personal tailnet. The separate `agent-comms-grok.service`
serves Streamable HTTP on loopback. It exposes the same seven tools for
T3 Home and Hermes, not outbound Grok webhooks. Its request IDs and results
are isolated from the SSH service. All clients with the connector token
share a single trust boundary and can commission work with the home agents'
permissions. Only authorize trusted personal bots.

Store a random 32-byte hex token as `AGENT_COMMS_GROK_TOKEN` in the same
Bitwarden Secrets Manager project as the webhooks. On the LXC:

```sh
systemctl --user enable --now ~/.dotfiles/scripts/agent-comms-grok.service
sudo tailscale serve --bg --set-path /agent-comms http://127.0.0.1:3874
tailscale serve status
```

Keep the existing root handler for T3. In Grok Bot's custom connector form
choose Remote HTTPS. Append `/agent-comms/mcp` to the HTTPS origin from
Serve and set the `Authorization` header to `Bearer <token>` privately.
Use the full MagicDNS name, not a public tunnel. Leave OAuth fields empty.
Approve the private network prompt and call `agent_list` from the owner chat.
Expect only `t3` and `hermes`. Do not paste the credential in a chat,
command line or URL. On rotation, update the header and restart just the
Grok unit after pending requests finish. See [Grok setup](../grok/README.md).

## Use

Discover routes with `agent_list`, inspect one with `agent_describe`, and
use `agent_health` without dispatching work. Grok health reports credential
configuration, not successful delivery. Use the local CLI on 5800X for
ImproverBot when a desktop callback is required.

`agent_send` takes `agent`, `message`, optional `request_id` (fresh UUID)
and optional `wait` (up to 20 seconds). Keep the receipt. Reusing the same
UUID and task returns its current state, not another dispatch. Use
`agent_status`, `agent_wait` (0-45 seconds) or `agent_result` with that ID.
A pending receipt is not completion. A timeout does not prove work stopped.
Responses and deduplication live in memory for 24 hours after completion or
until service restart. If the ID is lost or expired, inspect the destination
before retrying. Do not pass credentials in messages.
