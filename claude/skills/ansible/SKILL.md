---
name: ansible
description: Apply the local Ansible control-node, linting, role testing, and GitOps secrets defaults when setting up playbooks or roles.
---

# Ansible

- For new projects, use Ansible Core 2.18+ with Python 3.12+ on the control node. Keep existing projects on their configured versions.
- Run `ansible-lint` and `yamllint` before committing playbook or role changes. For new configs, use the strict `production` lint profile with `fqcn-builtins` and `no-changed-when` enabled. Use two-space YAML indentation and a 120-character line limit.
- Use Molecule with the Docker driver to test roles. Prefer SOPS over Ansible Vault for GitOps; keep Vault where the project already requires it.
- For projects using the Ansible starter settings, use 20 forks, SSH pipelining and 60-second SSH ControlPersist. Use smart gathering and cache facts in `/tmp/ansible_facts` with the `jsonfile` plugin for one day.
