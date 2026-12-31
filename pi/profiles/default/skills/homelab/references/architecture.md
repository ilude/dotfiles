# Homelab ownership map

This map names sources and boundaries. Read them afresh for current hosts, services and rollout status.

| Layer | Owner and discovery point |
| --- | --- |
| Site composition and operations | Private `homelab-config`. Start at the README's unified site workflow and relevant handover. `src/bindings/site-stacks.ts` maps known service selections to stacks; `src/bindings/` projects selected inventory and capabilities; `src/sites/` owns the stack compositions. Use the documented `pnpm site status --stack <stack>` or stack-specific status for directed readback. |
| Live inventory and secrets | BWS. The site resolver selects existing families on the caller. Source, plans and operational notes do not become alternate inventories. Keep controller credentials, guest-management identities and application secrets in their respective existing locations. |
| Reusable compute and service facilities | `modules/hatchery/` and its own `AGENTS.md`: generic providers, recipes, lifecycle and execution facilities. The private site repo selects those facilities and supplies site-specific policy. |
| Application behavior | Each application repo owns its runtime and contracts. In particular, `modules/onclave/` owns Onclave's contracts; dotfiles owns workstation/client integration, not deployments. |
| Historical orchestration and service state | The former `homelab-infra` checkout and its transition records explain migrations. The nested private `values/` store retains backups, artifacts, dumps and mutable state; it is not deployment configuration. Use current `homelab-config` runbooks for migrated operations. |

Trace a service across **client/tailnet > resolver/ingress > host/guest > unit/container > application health**. These are separable dependencies, not a single stack: Proxmox guest lifecycle can be owned separately from guest configuration; a shared app host, individual service, DNS record, ingress and backup can have different owners. The site's Technitium primary/secondary and cluster relationship, and its ingress host and configuration, are examples to inspect in the current handovers. A Tailscale-enabled ingress host is not necessarily the subnet router for a given tailnet.

Only call a component migrated or managed when the current site source and live evidence support it. A running legacy or incident-recovery service can be healthy even when it has no current Hatchery stack mapping.

## Backup and recovery

- For a partial Proxmox backup job, match each guest's completion log to its finalized archive. Report restore testing separately.
- Before a controller-backed `service-state restore`, compare archive members with the target's managed paths. Validation can accept a partial archive, and the controller removes all managed paths before extraction. An omitted path can disappear.
- After emergency recovery, report any divergence from BWS and Hatchery. Reconcile the owning configuration only when requested.
