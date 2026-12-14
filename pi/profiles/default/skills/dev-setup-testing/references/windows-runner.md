# Windows test runner practice

Use network-iac's current runbook for VM operations and ownership.

## Prepare the baseline and payload

- Verify the guest profile and which prerequisites are absent; check credential presence without printing values. Snapshot before authentication, payload upload or even a smoke job. Record the instance and snapshot and preserve failed state until evidence is collected.
- For a clean committed checkout use `git archive --format=zip`. Record the commit and archive SHA256. It does not contain uncommitted changes; stage and hash the selected working files when testing fixes.
- The `windows-sandbox` CLI sees controller paths under the Linux runner's `/workspace` mount, not host `C:/Users/.../Temp/...`. Put the archive under ignored controller run evidence or mount the temp file read-only. Upload only the selected payload; verify its hash in the guest before extraction.

## Installation without AWS

Expand the ZIP under `C:/Users/Sandbox/work` and invoke the extracted script through the limited-token runner. `-All -SkipBedrock` skips Bedrock configuration, not necessarily AWS CLI bootstrap or network requests. It proves neither AWS authentication nor inference.

```powershell
& 'C:/Users/Sandbox/work/dev-setup-source/setup-ai-dev.ps1' -All -SkipBedrock
$code = $LASTEXITCODE
# Save the exit status and requested non-secret observations in work/results.
if ($null -eq $code) { throw 'Installer returned no exit code' }
exit $code
```

Start with native PowerShell 5.1 for the fresh entry point. Verify both the PowerShell 7 handoff and final installer exit. The installed `pwsh.exe` may be a user WindowsApps alias, not under `Program Files/PowerShell/7`. Resolve commands in a fresh user shell or after the normal PATH refresh.

SSO, `Read-Host` and UAC need the real console or supported input; unattended jobs have no stdin. A running `consent` process can leave only a flashing taskbar shield behind the terminal. Bring the observed dialog forward and verify package/publisher. A black idle console may need a neutral wake key. Do not disable UAC, elevate the runner or substitute SYSTEM.

## Interpret failures

- Keep raw logs, identity/profile/token class, source hash, job UUID and exit code. Highlight meaningful lines even if mixed with progress glyphs. A result-query `ok:true` confirms retrieval only.
- An unscoped WinGet search can fail on `msstore` certificate error `0x8a15005e` despite a community-source match. Compare with `winget show --id Amazon.AWSCLI --exact --source winget --accept-source-agreements` in the same user context; the PowerShell bootstrap uses `--source winget`. Do not weaken TLS or remove Store sources.
- If `Get-PnpmVersion` invokes absent `pnpm` before installation, stop-on-error can terminate setup. Do not preinstall it to make a fresh test pass. Git installer exit 2 with "You cancelled the installation" calls for checking interaction, not assuming a code defect.
- Pi's `get_available_models` still filters on auth in `--offline` mode. Inert auth confined to the offline validation child can prove registration, never AWS access.
- Save the original result and retest established fixes from the clean baseline. Distinguish a repaired installed-state rerun from a clean run of the final source.

## IAM-backed onboarding

Run normal `-All` with the dedicated test identity. Prove each client's discovered default with a live response and harmless file read; label explicit model overrides separately. This is not browser SSO proof.

- An `ACTIVE` Fable 5.2 profile can still fail Marketplace authorization. Check foundation availability: `NOT_AVAILABLE` is not invocation proof; after explicitly authorized agreement activation, `PENDING` can become `AVAILABLE` before all client calls stop returning 403. Retry narrowly before assuming more permissions are needed. Do not silently downgrade or accept account agreements.
- OpenCode 1.19.5 needed child-only `AWS_PROFILE=default` to resolve the default credentials despite configured region. The repair captures `AWS_PROFILE`, then `AWS_DEFAULT_PROFILE`, or `default` only when no per-client profile exists. Reruns preserve that selection; later shell changes do not re-pin it. Do not copy keys into JSON or change the global AWS profile for this test.
- Codex's restricted Windows token can fail to start the WindowsApps `pwsh.exe` alias with `CreateProcessAsUserW` access denied. A file proof through another native shell does not verify PowerShell tool access. Do not disable the sandbox or elevate the runner.

Historical run records and exact VM/key metadata are under ignored `.data/windows-sandbox/installer-tests/` in the controller checkout: `41a19e5/`, `41a19e5-final-rerun/` and `aws-dev-setup-test/`. Keep credentials out of the baseline and use the [AWS reset workflow](aws-test-reset.md) for the exact run key.
