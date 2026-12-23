from __future__ import annotations

import importlib.util
import shutil
import subprocess
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[1]
PATH_NORMALIZATION_HOOK = (
    ROOT / "claude" / "hooks" / "path-normalization" / "path-normalization-hook.py"
)

CI_DIRECT_EXECUTABLES = (
    "scripts/ci-bootstrap",
    "scripts/git-hooks/pre-commit-dolos",
    "scripts/install-dolos-hook",
)


def git_mode(path: str) -> str:
    proc = subprocess.run(
        ["git", "ls-files", "-s", "--", path],
        cwd=ROOT,
        check=True,
        text=True,
        capture_output=True,
    )
    assert proc.stdout.strip(), f"{path} is not tracked by git"
    return proc.stdout.split()[0]


def load_path_hook() -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        "path_normalization_hook", PATH_NORMALIZATION_HOOK
    )
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def package_lock_guard_roots() -> set[Path]:
    proc = subprocess.run(
        ["git", "ls-files", "--", "*pnpm-lock.yaml", ":(exclude)pi/profiles/legacy/**"],
        cwd=ROOT,
        check=True,
        text=True,
        capture_output=True,
    )
    return {ROOT, *((ROOT / path).parent for path in proc.stdout.splitlines())}


def test_preflight_checks_configured_shell_scripts(tmp_path: Path) -> None:
    if shutil.which("file") is None:
        pytest.skip("file is unavailable, so preflight skips CRLF detection")

    script = tmp_path / "crlf-script.sh"
    script.write_bytes(b"#!/bin/sh\r\necho test\r\n")
    proc = subprocess.run(
        ["make", "preflight", f"SHELL_SCRIPTS={script.as_posix()}"],
        cwd=ROOT,
        text=True,
        capture_output=True,
    )

    assert proc.returncode != 0
    assert "CRLF line endings detected" in proc.stdout


def test_ci_invoked_scripts_are_tracked_executable() -> None:
    for path in CI_DIRECT_EXECUTABLES:
        mode = git_mode(path)
        assert mode == "100755", (
            f"{path} must be tracked as 100755 because CI or git hooks invoke it "
            f"directly; got {mode}. Run: git update-index --chmod=+x {path}"
        )


def test_no_npm_package_lock() -> None:
    unexpected = [
        root / "package-lock.json"
        for root in package_lock_guard_roots()
        if (root / "package-lock.json").exists()
    ]
    assert not unexpected, f"Use each package root's owned lockfile; remove: {unexpected}"


def test_path_hook_treats_windows_drive_as_absolute_on_any_host() -> None:
    hook = load_path_hook()
    assert hook.is_absolute("C:/Users/me/project/file.py")
    assert hook.is_absolute(r"C:\Users\me\project\file.py")


def test_path_hook_treats_msys_wsl_cygwin_paths_as_absolute_on_any_host() -> None:
    hook = load_path_hook()
    assert hook.is_absolute("/c/Users/me/project/file.py")
    assert hook.is_absolute("/mnt/c/Users/me/project/file.py")
    assert hook.is_absolute("/cygdrive/c/Users/me/project/file.py")


def test_path_hook_compares_windows_paths_without_unix_resolving_them() -> None:
    hook = load_path_hook()
    child = Path("C:/Projects/example/src/file.py")
    parent = Path("C:/Projects/example")
    assert hook.is_within(child, parent)
    assert hook._relative_to_string(child, parent) == "src/file.py"


def test_path_hook_tmp_paths_are_not_blanket_allowed_when_project_or_home_is_mocked(
    monkeypatch,
) -> None:
    hook = load_path_hook()
    monkeypatch.setenv("CLAUDE_PROJECT_DIR", "/tmp/project")
    assert hook._handle_unix_system("Edit", "/tmp/project/src/file.py") is None

    monkeypatch.delenv("CLAUDE_PROJECT_DIR")
    monkeypatch.setenv("USERPROFILE", "/tmp/home")
    assert hook._handle_unix_system("Edit", "/tmp/home/.claude/logs/session.log") is None
