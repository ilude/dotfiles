---
name: dev-setup-testing
description: Test dev-setup onboarding scripts in disposable Windows VMs. Use for fresh AWS onboarding, authenticated reruns, result collection, and coordinated VM plus dedicated IAM test-key cleanup.
---

# dev-setup testing

Known checkout: `C:/Projects/Work/Gitlab/dev-setup`. Use [network-iac](../network-iac/SKILL.md) for VMs, [AWS test identity/reset](references/aws-test-reset.md) before cloud/key operations, and [Windows runner](references/windows-runner.md) for staging and prerequisites.

- Test only the requested case. Fresh: clean VM/profile and dedicated SSO/IAM identity without leftover keys; let the installer create its key. Rerun: keep the same VM and credentials; package upgrades may still occur. Existing cloud/missing local key: keep the cloud key and expect refusal to silently replace it. `-SkipBedrock` verifies local install only. Dedicated IAM-only identity can verify configuration/access, not browser SSO or installer-created keys.
- Agree on the sandbox test/reset cycle and exact dedicated-key cleanup once. Never use employee keys, administrator credentials or unrelated resources. Preserve a clean pre-authentication snapshot and the original Windows evaluation deadline.
- Stage the intended working tree/revision without secrets, `.aws` or controller state. Use actual Sandbox user, not SYSTEM or elevated SSH. Native Windows starts on PowerShell 5.1; let the installer bootstrap 7 in a fresh onboarding test. Use limited-token jobs for wrappers/probes; full onboarding needs an interactive desktop for Read-Host/SSO/UAC. Do not bypass MFA or elevation.
- Read documented flags, e.g. `-Pi`, `-All`. Use secure user-input tools for passwords/OTP. Collect exit status and both streams in ignored evidence, excluding AWS secrets/SSO caches and whole profiles. Distinguish installation, authentication, model discovery and authorized invocation.
- Retain failures for inspection. A VM reset does not revoke AWS keys and key deletion does not reset the VM. For a fresh rerun delete only the exact run-created IAM key, restore the clean snapshot or clone, verify the current VM UUID and local/cloud baselines, and reuse the dedicated identity. Do not change protection against replacing unknown keys or make credential-bearing templates.
