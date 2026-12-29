# Access and discovery

Return to the [skill](../SKILL.md) after resolving the target. These are discovery paths, not authorization to change the site.

## Personal remote T3

`t3-home` is the always-on Linux LXC for personal remote T3 work and agent communications. Verify with `ssh t3-home 'hostname; systemd-detect-virt; systemctl --user is-active t3code.service'` (expect `t3`, `lxc`, `active`). It is a user unit with lingering enabled, not a system unit. If unavailable, report it; do not substitute a desktop.

## Bootstrap from an empty context

| Need | First place to look |
| --- | --- |
| Current site design, stack names and operating commands | Read `AGENTS.md` and `README.md` in the private `~/homelab-config` checkout. If it's absent, use the existing `forgejo` SSH alias and a disposable checkout of `forgejo:mike/homelab-config.git`. Use `git rev-parse --short HEAD` to identify the source read. Do not pull over a dirty operator checkout. |
| Managed names, addresses, service selections and credentials | Use the site's existing `HATCHERY_BWS_LOCATOR` (or ignored `settings.local.json`), caller environment, and documented BWS resolver. A disposable source checkout does not contain a locator. For a known scalar inventory variable from the workstation, see the [BWS locator](../../../../../../config/bws/README.md) and `scripts/bws-lookup.py`. Do not render or print a whole inventory, read credential files to find targets, or copy a bootstrap credential to a remote host. |
| Direct SSH access | Start with the explicit `Host` entries in `~/.ssh/config` (for example, entries containing `pve` for Proxmox). Inspect the exact alias with `ssh -G <alias>`; use `ssh -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=yes <alias>`. Keep authentication noninteractive where existing access permits. Treat a connection timeout, a host-key failure, and an authentication failure as distinct outcomes. |
| Guest or container placement | On the verified Proxmox management node, start with `qm list` and `pct list`; inspect only the selected guest. Use guest/service health and logs to verify the application; the hypervisor's running flag is not application health. For a managed component, use its documented site `status` when available. |
| Tailnet routes, DNS and client membership | Read `tailscale status --json`, `tailscale dns status` and the local route to the configured resolver. When needed, use the [Tailscale admin console](https://login.tailscale.com/admin/machines) via the existing authenticated profile ([browser-tools](../../browser-tools/SKILL.md)) and select the exact tailnet. The personal and TraefikTurkey tailnets have separate memberships, subnet advertisers and route approvals. Match the tailnet by identity, not a host's name. |

If there is no locator, the existing caller environment may still have BWS access. For a one-off read, map `BITWARDEN_ACCESS_KEY` to `BWS_ACCESS_TOKEN` and the base of `BITWARDEN_API_SERVER` (without the trailing `/api`) to `BWS_SERVER_URL`. Pipe `bws secret list --output json` directly into a local filter that selects the exact `HOMELAB_ANSIBLE_INVENTORY` record and projects only the needed field. The [workstation helper](../../../../../../scripts/bws-lookup.py) shows the base64, gzip, and YAML decoding for a scalar. Never print or save the unfiltered response, and do not create a skill-specific locator. Managed operations still use the site's documented resolver.

If the site checkout or BWS is temporarily unavailable, local SSH aliases and host trust, the existing management console, and current hypervisor/guest observations can still establish live facts. Do not substitute the historical `homelab-infra` checkout or `values/` for missing live bindings.

## Break a client-routing dead end

- On Windows, use `Get-NetIPConfiguration` to identify the attached LAN interface and its configured resolver. Run `Find-NetRoute -RemoteIPAddress <verified-resolver-or-host-IP>`. If the selected interface is Tailscale while the workstation is on the same physical LAN, an approved but unusable subnet route can mask a healthy Ethernet path. An ordinary DNS probe to a named resolver may follow that same broken route.
- Recover the verified IP from the current binding, trusted management inventory, or a LAN DNS query explicitly bound to the physical interface. For an existing LAN SSH host, use `ssh -b <LAN-source-IP> -o HostName=<verified-IP> -o HostKeyAlias=<trusted-alias> -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=5 <alias>`. For HTTPS diagnosis, `curl --interface <LAN-source-IP> --resolve <fqdn>:443:<verified-IP> https://<fqdn>/<health-path>` preserves TLS validation and virtual-host routing. Do not use a certificate or host-key bypass.
- Use that access to locate the failure, not as proof of recovery. For a Tailscale fix, confirm the client is in the right tailnet, the subnet router is reachable and owns the approved route, split DNS answers on the tunnel, and the ordinary HTTPS request succeeds using the Tailscale source/interface. Record which tailnet and client were tested. Do not switch an active client's tailnet just to check another one.

## Wake Patriot remotely

When asked to wake `pve-patriot.ilude.com`, use the primary Proxmox host to send the magic packet on the shared LAN. This works from a remote client that can SSH into the primary without routing a broadcast over the VPN:

```bash
ssh -o IdentityAgent=none pve.ilude.com /usr/local/sbin/wake-pve-patriot
```

Patriot's `/etc/network/interfaces` has a `post-up` hook that sets `ethtool -s enp4s0 wol g`. On 2026-11-29, `ethtool` reported `Wake-on: g`, PCI wake was enabled, and the packet from the primary reached `enp4s0` while Patriot was running. Wake from a full shutdown has not been tested. A successful send does not prove Patriot booted: check its SSH access, then the requested guest and service. Test a deliberate shutdown only during approved downtime.
