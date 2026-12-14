---
name: network-iac
description: Create and operate Windows test VMs through network-iac. Use to choose VM reuse, snapshot reset, linked or full clones, fresh Windows image preparation, and user-profile installer testing.
---

# network-iac Windows VMs

Read [Windows operations](references/windows-vms.md), [spawning methods](references/spawning-methods.md) and the network-iac checkout's `AGENTS.md` and `docs/runbooks/windows-agent-sandbox.md`. The checkout owns inventory, credentials and operation policy. [dev-setup-testing](../dev-setup-testing/SKILL.md) owns AWS onboarding/reset and dedicated test-key cleanup.

- Reuse the running VM unless a clean start is required. Restore an authorized clean disk baseline for repeat tests, use a linked clone when the sealed base/storage stays available, full clone when independence is needed, and fresh ISO only for a new baseline. Disk rollback is not a RAM checkpoint; Windows readiness can dominate timing.
- Check installed source/help. The known `create`/ `reset` CLI full-clones; linked clone and rollback use scoped Proxmox operations in the reference, not invented flags or broad Terraform apply.
- Keep live API/SSH/secret access in the primary session under existing authority. Preserve controller state and ownership receipts; use returned instance/job UUIDs rather than VMID alone. Unknown occupants are not disposable.
- One active sandbox, scoped host/size/network. Template and clone share an address; leave the template stopped. Catalog records are not DHCP/IPAM enforcement.
- Use limited-token interactive Sandbox jobs, not SYSTEM/QEMU-agent or elevated SSH. Read job result/exit/both streams. Retain failures until authorized reset/delete; cancellation does not undo completed installs. Keep the original Windows evaluation deadline; no rearm, time rollback or implicit fresh evaluation.
