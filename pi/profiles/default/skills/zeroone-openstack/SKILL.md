---
name: zeroone-openstack
description: Inspect and operate ZeroOne OpenStack resources using the local cloud configuration. Use for flavors, quotas, worker capacity, networking, floating IPs, and OpenTofu deployment questions.
---

# ZeroOne OpenStack

Use [local access and commands](references/local-access.md) for configured WSL CLI and [networking](references/networking.md) for public access or floating-IP port forwarding. Confirm cloud, region and project; query live API for flavors, quota and network capability. Credentials stay in external configuration.

Flavor visibility and quota headroom prove neither physical availability nor price. Read-only inventory is not billable creation or deployment authority. Use the owning OpenTofu configuration/state and a fresh plan for authorized deployment. Keep mutable inventory in current project sources, not skill text.
