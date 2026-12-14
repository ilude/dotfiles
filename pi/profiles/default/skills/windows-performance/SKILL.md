---
name: windows-performance
description: Investigate Windows resource spikes, Defender scanning, process churn and abandoned tool subprocesses. Use for live captures, duplicate or suspended-process review, authorized cleanup and incident comparisons.
---

# Windows performance

On demand, not continuous monitoring. Do not change Defender protection/exclusions or stop unrelated processes.

## Capture a spike

Use the PowerShell tool with the absolute [capture-defender-spike.ps1](../../../../../scripts/capture-defender-spike.ps1) path:

```powershell
pwsh -NoProfile -File <dotfiles>/scripts/capture-defender-spike.ps1
```

- User approves UAC and reproduces for about 60 seconds. Non-elevated launch returns PID/path, not completion. Wait via scheduler; check pending elevation before retry. `status.txt`: Recording, Analyzing, Complete or Failed.
- `-DurationSeconds 30` rounds up to five-second samples; default unique `%TEMP%\defender-spike-*`; `-OutputDirectory <empty-folder>` never overwrites. `-OpenResults` opens output.
- Non-elevated `-ReviewInT3` waits for that capture process, launches a diagnosis-only thread in local dotfiles T3, prints exact link and writes `t3-review.json`; capture survives missing T3. Local **Capture Defender Spike** shortcut enables both options if installed; update when checkout moves.
- Capture uses Defender WPR profile and `Get-MpPerformanceReport`, stopping only its own named recording. Start with `report.txt`; CSVs have normalized process CPU and total I/O, `processes.json` has initial paths/parents, `defender-report.json` and `defender.etl` have scan facts, log/error files record partial data.
- `MsMpEng` is Defender Antivirus; `MsSense` is a separate endpoint sensor not fully explained by this trace. Scan elapsed time is not CPU share, overlapping scans and warmed caches affect comparison, short-lived processes can escape samples.
- Standing authority: correlate existing local logs and protection history, then repeat the identified safe workload once bounded, isolated and with Defender unchanged. No new recordings or unrelated cleanup under that grant. Do not blindly replay commands found in logs.

## Process churn and leftovers

Use [diagnose-windows-process-churn.ps1](../../../../../scripts/diagnose-windows-process-churn.ps1) with absolute `pwsh -File` for high LSM, CryptSvc, Git LFS, MSYS helpers or console host CPU. Correlate System `Tcpip` event 4227 with subprocess bursts; not every Defender spike shares that cause.

- Inspect duplicate executable names including Node, shells and console hosts. Use `Get-CimInstance Win32_Process` and `Get-Process` to verify PID creation time, executable, owner/descendants and thread state. A suspended thread, zero CPU, exited parent and no dependents together suggest abandonment; missing parent alone is not proof.
- Standing permission covers confirmed abandoned local processes only. Recheck identity and dependencies, terminate by exact identity (never name), verify exit and preserve uncertain/live owners. Do not resume stale commands or add continuous monitoring. Keep raw traces/commands local.
- Fix confirmed launcher defects only in authorized code scope; verify launch and exit, not just disappearance of old processes.

## Incident records

Search `onclave_improvement` project `note` entries for **Windows CPU spike** or **Windows process buildup**. Initial 2026-11-13 `dev-wks-mglenn` record: `85009ffdf50e88c4205d866b1811f993772b7b95d7119eb71c07790a8ee924f8`. Capture transient spikes before searching history. Create/update one sanitized note per incident with timestamp/time zone, machine/workload, paths, observed hot processes/files, owner/launch evidence, cleanup/prevention and verification limits. Use [centralized storage](../agent-process/SKILL.md#centralized-storage); no second incident database or Git dump.
