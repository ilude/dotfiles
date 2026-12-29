# Personal T3 Home setup

Use the existing always-on Linux LXC (`t3-home`, display name **T3 Home**).
Repeat on 5800X and the MacBook, never on a work machine. Keep the server
on the personal tailnet. No public listener or T3 Connect enrollment is needed.

## Add Home to the desktop

1. From the personal client, verify the server with
   `ssh t3-home 'hostname; systemctl --user is-active t3code; tailscale serve status'`.
   Expect `t3`, `active`, and a tailnet-only HTTPS route to the existing backend.
2. Open **Settings > Environments > Add environment > Remote link**. Use
   the HTTPS origin from Serve, not the Grok /mcp endpoint or an SSH-managed
   replacement server. Generate a fresh code in a private terminal with
   `ssh t3-home 't3 auth pairing create --label personal-desktop'`.
   Enter it only in the pairing form and select **Add environment**.
3. Reopen **Settings > Environments**. T3 Home should show **Tailscale HTTPS:
   In use**, not **known only through a link**. Check the sidebar for a Home
   project. Matching repositories may share one row; select T3 Home as the
   environment for new Home work. Existing threads stay on their original host.

## Link agents separately

Enable **Settings > Labs > Linked environments** on both servers. In
**Settings > Environments**, link the personal machine to T3 Home and
select **Also link back** for the same two machines. Use supervised
(`approval-required`) access in both directions. Each server must be able
to reach the other over its own tailnet HTTPS route. Links do not chain.

For CLI setup use fresh one-time credentials scoped to `orchestration:read`
and `orchestration:operate` with `t3 auth pairing create --json` and repeated
`--scope` flags. Pipe one line containing the destination HTTPS origin, a
space and its credential to `t3 environment link --from - --access approval-required`
on the source. Repeat in reverse. Never store credentials in dotfiles or chat.

Verify `t3 environment list` on each server and list Home projects through
the linked environment. A reachable link alone does not add the sidebar.
Links expire after 30 days of inactivity. Re-pair only the missing connection.
