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

Use only on the personal tailnet. The Grok service has its own HTTPS origin
on port 8443 so authorization discovery never falls through to T3 on 443.
It exposes the same seven tools for T3 Home and Hermes, not outbound Grok
webhooks. Its receipts are separate from the SSH service. All authorized
remote clients share the home agents' permissions and the remote result
namespace. Only approve trusted clients.

On the LXC, identify the owner's personal desktop in `tailscale status --json`.
Verify its stable peer ID against the intended device. Save that ID alone in
`~/.local/state/agent-comms-grok/approver` (private directory, mode 0700).
Do not use the bot device. The service checks the approval browser's address
and login supplied by Tailscale Serve against that peer. Keep the backend
on loopback and do not place another proxy in front of it.

```sh
systemctl --user enable --now ~/.dotfiles/scripts/agent-comms-grok.service
sudo tailscale serve --bg --https=8443 http://127.0.0.1:3874
tailscale serve status
```

Use the full HTTPS MagicDNS origin with port 8443 and path `/mcp` in a
Grok Remote HTTPS connector. Leave headers, client ID and secret empty.
Use automatic OAuth registration and PKCE. Open the approval link from the
paired desktop. Check the callback destination before approving. There is
no pairing code. If asked for a T3 sign-in code, cancel and check the port.
Verify `agent_list` returns only `t3` and `hermes`.

The service stores registered clients and token digests in the private
systemd state directory. Access tokens last one hour; refresh tokens rotate
and expire after 30 days of inactivity. Revocation invalidates both tokens.
The old static header and shared-origin proxy path are retired.
See [Grok setup](../grok/README.md).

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
