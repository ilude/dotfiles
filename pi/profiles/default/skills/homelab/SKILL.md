---
name: homelab
description: Find and operate the live homelab. Use for architecture, service placement, Proxmox, Hatchery site ownership, publishing web services with Cloudflare Tunnel, homelab DNS or Tailscale, and service diagnosis or recovery.
---

# Homelab

Read [access and discovery](references/access.md) for the current site checkout, inventory and management paths; [architecture](references/architecture.md) maps ownership. Resolve the needed BWS binding from current `homelab-config`. A service missing from Hatchery's stack map may live elsewhere.

Distinguish BWS/site configuration from observed hypervisor/guest/service/routing state and a verified request from the relevant client. Use the existing independent management path if the primary path fails, without claiming the primary path worked. Do not change services or routing on a status-only request.

`pnpm bootstrap-controller` selects a release without activating the jobs dispatcher. Before calling unattended jobs ready, report the release selected by `/opt/hatchery/current` and confirm it matches the release in `hatchery-jobs.service`'s `MainPID` command line. If stale, restart only when authorized and verify the replacement process's release. If inactive, report no running release.

For Cloudflare Tunnel, use **Publish a public web hostname** in private `homelab-config/README.md`. Configure and verify both internal and public DNS for the same HTTPS hostname, even for temporary tests. Remove both at teardown. Recovery is not automatic BWS/Hatchery reconciliation; update the owner only as requested.
