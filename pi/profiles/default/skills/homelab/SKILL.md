---
name: homelab
description: Operate the home network and homelab. Use for EdgeRouter SSH, DHCP, Technitium DNS filtering, Keepalived, Tailscale, Cloudflare Tunnel, Proxmox, Hatchery site ownership, service placement, diagnosis and recovery.
---

# Homelab

For router access, DHCP or DNS filtering, start with [home networking](references/networking.md).

Read [access and discovery](references/access.md) for the current site checkout, inventory and management paths; [architecture](references/architecture.md) maps ownership. Resolve the needed BWS binding from current `homelab-config`. A service missing from Hatchery's stack map may live elsewhere.

Distinguish BWS/site configuration from observed hypervisor/guest/service/routing state and a verified request from the relevant client. Use the existing independent management path if the primary path fails, without claiming the primary path worked. Do not change services or routing on a status-only request.

`pnpm bootstrap-controller` selects a release without activating the jobs dispatcher. Before calling unattended jobs ready, report the release selected by `/opt/hatchery/current` and confirm it matches the release in `hatchery-jobs.service`'s `MainPID` command line. If stale, restart only when authorized and verify the replacement process's release. If inactive, report no running release.

For Cloudflare Tunnel, follow **Publish a public web hostname** in private `homelab-config/README.md`. Use a hostname-specific Technitium forwarder to public DNS so internal clients also traverse Cloudflare. Verify the application over HTTPS from both paths and check that any admin routes on the same listener have the intended access controls. Remove both DNS entries at teardown.
