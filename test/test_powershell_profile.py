from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PROFILE = ROOT / "powershell" / "profile.ps1"
PWSH = shutil.which("pwsh")


@pytest.mark.skipif(PWSH is None, reason="pwsh is required")
def test_non_interactive_profile_exits_cleanly_without_interactive_modules() -> None:
    """Non-interactive pwsh -Command skips interactive modules and exits without hanging."""
    assert PWSH is not None
    script = (
        f'. "{PROFILE}"; '
        "$mods = @(Get-Module CompletionPredictor, PSReadLine"
        " | Select-Object -ExpandProperty Name); "
        "$payload = [ordered]@{"
        "  isInteractive = [bool]$script:IsInteractiveSession;"
        "  loadedInteractiveModules = $mods;"
        "  piCacheRetention = $env:PI_CACHE_RETENTION;"
        "  hasPiFunction = [bool](Get-Command pi -ErrorAction SilentlyContinue);"
        "  hasScriptsInPath = ($env:PATH -like '*\\.dotfiles\\scripts*')"
        "}; "
        "$payload | ConvertTo-Json -Compress"
    )
    result = subprocess.run(
        [PWSH, "-NoProfile", "-Command", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
    )

    assert "\x1b[?1003l" not in result.stdout
    data = json.loads(result.stdout.strip())
    assert data["isInteractive"] is False
    assert data["loadedInteractiveModules"] == []
    assert data["piCacheRetention"] == "short"
    assert data["hasPiFunction"] is True
    assert data["hasScriptsInPath"] is True


@pytest.mark.skipif(PWSH is None, reason="pwsh is required")
def test_interactive_session_detection_matrix() -> None:
    """Test-InteractiveSession distinguishes interactive consoles from one-shot invocations."""
    assert PWSH is not None
    base = (
        "-HostName 'ConsoleHost' -UserInteractive $true "
        "-IsInputRedirected $false -IsOutputRedirected $false"
    )
    script = (
        f'. "{PROFILE}"; '
        "$cases = [ordered]@{"
        f"  windowsTerminal = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll');"
        f"  noExitCommand = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll', '-NoExit', '-Command', 'cd ~');"
        f"  oneShotCommand = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll', '-Command', '1');"
        f"  oneShotCommandContainingNoExitArg = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll', '-Command', 'pwsh -NoExit');"
        f"  oneShotFile = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll', '-File', 'script.ps1');"
        f"  nonInteractiveFlag = Test-InteractiveSession {base}"
        "    -CommandLineArgs @('pwsh.dll', '-NonInteractive');"
        "  redirectedInput = Test-InteractiveSession -HostName 'ConsoleHost'"
        "    -UserInteractive $true -IsInputRedirected $true -IsOutputRedirected $false"
        "    -CommandLineArgs @('pwsh.dll');"
        "  redirectedOutput = Test-InteractiveSession -HostName 'ConsoleHost'"
        "    -UserInteractive $true -IsInputRedirected $false -IsOutputRedirected $true"
        "    -CommandLineArgs @('pwsh.dll');"
        "  nonConsoleHost = Test-InteractiveSession -HostName 'ServerRemoteHost'"
        "    -UserInteractive $true -IsInputRedirected $false -IsOutputRedirected $false"
        "    -CommandLineArgs @('pwsh.dll')"
        "}; "
        "$cases | ConvertTo-Json -Compress"
    )
    result = subprocess.run(
        [PWSH, "-NoProfile", "-Command", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
    )

    data = json.loads(result.stdout.strip())
    assert data == {
        "windowsTerminal": True,
        "noExitCommand": True,
        "oneShotCommand": False,
        "oneShotCommandContainingNoExitArg": False,
        "oneShotFile": False,
        "nonInteractiveFlag": False,
        "redirectedInput": False,
        "redirectedOutput": False,
        "nonConsoleHost": False,
    }
