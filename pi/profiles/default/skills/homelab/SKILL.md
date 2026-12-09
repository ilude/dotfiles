---
name: homelab
description: Find and operate the live homelab. Use for architecture, service placement, Proxmox, Hatchery site ownership, publishing web services with Cloudflare Tunnel, homelab DNS or Tailscale, and service diagnosis or recovery.
---

# Homelab

Start with [access and discovery](references/access.md). It locates the current site checkout, inventory, and management paths without assuming the session has prior context. Read [architecture](references/architecture.md) when tracing ownership or dependencies. The skill is a map to current sources, not an inventory.

## Answer from current evidence

1. Find the requested service in the current `homelab-config` README and stack mapping. Resolve only its needed BWS binding with the owning workflow. A service missing from the stack map may still run outside Hatchery; check current deployment and management inventory before calling it absent.
2. Separate **configured** intent (BWS and site composition), **observed** state (hypervisor, guest, service, DNS and routing), and **verified** behavior (a request from the client path that matters). Cite the source revision or date for claims that may go stale. A failed client connection is not evidence that a process crashed.
3. When one path fails, check the relevant independent management path before asking the operator for discovery or recovery steps. Use the existing identity and host trust. Do not turn an access workaround into a claim that the original path works. Do not change live services, routes or policies on a status-only request.

## Publish a web service

For Hatchery Cloudflare Tunnel, use **Publish a public web hostname** in the private `homelab-config/README.md`. Configure both internal and external DNS for the same hostname, including for temporary tests. Before sharing, verify the expected HTTPS response through ordinary internal DNS and through public DNS. Remove both DNS entries at teardown.

## Refresh and correct

- For a recurring incident, an ownership question the sources do not answer, or a configuration/live mismatch, discover `onclave_improvement`. Search `kind: "note"` with the service or subsystem, and read the relevant `Homelab:` record. Do not filter by the current repository; Onclave attributes captures to the source checkout, which may differ between sessions. Treat it as a lead; recheck its sources before using it.
- When live evidence corrects a material prior assumption or identifies a reusable access path, update the existing note with its kind and current revision, preserving its project and sources, or capture one new `note` with a `Homelab: <topic>` heading. Record the date, source and how to rediscover the target, what was configured versus observed, and what remains unverified. Link related evidence; do not copy credentials, raw logs, address lists, guest inventories or policies into notes. If Onclave is unavailable, continue against the sources and say the correction was not saved.
- If the owning source and the running site disagree, report the difference. A recovery change is not automatically managed by BWS/Hatchery; only reconcile it in the owner when requested. Refresh evidence on use, not by rewriting this skill or scheduling a background inventory mirror.
