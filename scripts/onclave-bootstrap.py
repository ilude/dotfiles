#!/usr/bin/env python3
"""Restore and validate the local configuration required by Onclave."""

from __future__ import annotations

import argparse
import os
import platform
import re
import shutil
import subprocess
import time
from collections.abc import Mapping
from pathlib import Path

REQUIRED_SECRET_KEYS = (
    "BITWARDEN_ACCESS_KEY",
    "BITWARDEN_API_SERVER",
    "ONCLAVE_BWS_PROJECT_ID",
)
BWS_PROJECT_ID_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
MINIMUM_GO_VERSION = (1, 26)


class BootstrapError(RuntimeError):
    """Raised when Onclave bootstrap cannot produce a usable configuration."""


def parse_exported_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].lstrip()
        key, separator, value = line.partition("=")
        if not separator:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        values[key.strip()] = value
    return values


def identity_candidates(home: Path, environment: Mapping[str, str]) -> list[Path]:
    candidates: list[Path] = []
    explicit = environment.get("DOLOS_IDENTITY", "").strip()
    if explicit:
        candidates.append(Path(explicit).expanduser())
    candidates.extend(
        [
            home / ".ssh" / "id_ed25519-personal",
            home / ".ssh" / "id_ed25519",
        ]
    )
    return candidates


def find_go() -> str | None:
    discovered = shutil.which("go")
    if discovered:
        return discovered
    if platform.system().lower() == "windows":
        candidate = (
            Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Go" / "bin" / "go.exe"
        )
        if candidate.is_file():
            return str(candidate)
    return None


def dolos_target(repo_root: Path) -> Path:
    executable = "dolos.exe" if platform.system().lower() == "windows" else "dolos"
    return repo_root / "bin" / executable


def shared_dolos_target(home: Path) -> Path:
    executable = "dolos.exe" if platform.system().lower() == "windows" else "dolos"
    return home / ".local" / "bin" / executable


def install_dolos_command(repo_root: Path, home: Path) -> Path:
    source = dolos_target(repo_root)
    # Earlier builds called every difference 'diverged' and lack guarded packing.
    if not source.is_file() or "--if-plain-changed" not in subprocess.run(
        [str(source), "--help"], cwd=repo_root, text=True, capture_output=True, check=True
    ).stdout:
        build_dolos(repo_root, source)
    target = shared_dolos_target(home)
    target.parent.mkdir(parents=True, exist_ok=True)
    if platform.system().lower() == "windows":
        temporary = target.with_name(f".{target.name}.tmp")
        shutil.copy2(source, temporary)
        temporary.replace(target)
    else:
        if target.is_symlink() and target.resolve() == source.resolve():
            return target
        temporary = target.with_name(f".{target.name}.tmp")
        temporary.unlink(missing_ok=True)
        temporary.symlink_to(source.resolve())
        temporary.replace(target)
    return target


def go_version(executable: str) -> tuple[int, int] | None:
    result = subprocess.run(
        [executable, "version"],
        capture_output=True,
        text=True,
        check=False,
    )
    match = re.search(r"\bgo(\d+)\.(\d+)", result.stdout)
    if result.returncode != 0 or match is None:
        return None
    return int(match.group(1)), int(match.group(2))


def build_dolos(repo_root: Path, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    go = find_go()
    if go and (go_version(go) or (0, 0)) >= MINIMUM_GO_VERSION:
        subprocess.run(
            [go, "build", "-o", str(target), "."],
            cwd=repo_root / "tools" / "dolos",
            check=True,
        )
        return

    engine = container_engine()
    if engine:
        artifact = dolos_artifact()
        # Call the engine directly with native paths. Going through bash can pick WSL's bash on
        # Windows, whose /mnt paths Docker Desktop's Windows CLI cannot open.
        subprocess.run(
            [engine, "build", "-t", "dolos-build", str(repo_root / "tools" / "dolos")], check=True
        )
        created = subprocess.run(
            [engine, "create", "dolos-build"], capture_output=True, text=True, check=True
        )
        container = created.stdout.strip()
        try:
            subprocess.run([engine, "cp", f"{container}:/out/{artifact}", str(target)], check=True)
        finally:
            subprocess.run([engine, "rm", "-f", container], capture_output=True, check=False)
        return

    raise BootstrapError("cannot build Dolos: install Go 1.26 or newer, or start Docker or Podman")


def container_engine() -> str | None:
    """Return the first installed Docker or Podman CLI whose engine is running."""
    for name in ("docker", "podman"):
        engine = shutil.which(name)
        if (
            engine
            and subprocess.run([engine, "info"], capture_output=True, check=False).returncode == 0
        ):
            return engine
    return None


def dolos_artifact() -> str:
    system = platform.system().lower()
    if system not in {"darwin", "linux", "windows"}:
        raise BootstrapError(f"cannot build Dolos for unsupported platform: {system}")
    arch = {"x86_64": "amd64", "amd64": "amd64", "arm64": "arm64", "aarch64": "arm64"}.get(
        platform.machine().lower()
    )
    if arch is None:
        raise BootstrapError(
            f"cannot build Dolos for unsupported architecture: {platform.machine()}"
        )
    return f"dolos-{system}-{arch}" + (".exe" if system == "windows" else "")


def run_unpack(dolos: Path, repo_root: Path, identity: Path) -> None:
    command = [str(dolos), "unpack", "private", "--identity", str(identity)]
    result = subprocess.run(command, cwd=repo_root, text=True, capture_output=True, check=False)
    if result.returncode == 0:
        return
    detail = (result.stderr or result.stdout).strip()
    if platform.system().lower() == "windows" and "access is denied" in detail.lower():
        time.sleep(0.25)
        result = subprocess.run(command, cwd=repo_root, text=True, capture_output=True, check=False)
        if result.returncode == 0:
            return
        detail = (result.stderr or result.stdout).strip()
    raise BootstrapError(f"Dolos could not restore private/: {detail or 'unknown error'}")


def restore_private(
    repo_root: Path,
    home: Path,
    environment: Mapping[str, str] = os.environ,
) -> Path:
    secrets_file = repo_root / "private" / "secrets.env"
    if secrets_file.is_file():
        return secrets_file

    private_dir = repo_root / "private"
    if private_dir.exists():
        raise BootstrapError(
            "private/ exists but private/secrets.env is missing; refusing to overwrite it"
        )

    archive = repo_root / ".dolos" / "artifacts" / "private.tar.gz.age"
    if not archive.is_file():
        raise BootstrapError("private/secrets.env and the encrypted private archive are missing")

    identity = next(
        (path for path in identity_candidates(home, environment) if path.is_file()), None
    )
    if identity is None:
        raise BootstrapError(
            "no Dolos identity found; set DOLOS_IDENTITY or install ~/.ssh/id_ed25519-personal"
        )

    dolos = dolos_target(repo_root)
    if not dolos.is_file():
        build_dolos(repo_root, dolos)
    run_unpack(dolos, repo_root, identity)
    if not secrets_file.is_file():
        raise BootstrapError("Dolos restored private/ without private/secrets.env")
    return secrets_file


def validate_secrets(path: Path) -> None:
    values = parse_exported_env(path)
    missing = [key for key in REQUIRED_SECRET_KEYS if not values.get(key, "").strip()]
    if missing:
        raise BootstrapError(f"private/secrets.env is missing required keys: {', '.join(missing)}")
    if not BWS_PROJECT_ID_PATTERN.fullmatch(values["ONCLAVE_BWS_PROJECT_ID"].strip()):
        raise BootstrapError("private/secrets.env has an invalid ONCLAVE_BWS_PROJECT_ID")
    if not values["BITWARDEN_API_SERVER"].strip().lower().startswith("https://"):
        raise BootstrapError("private/secrets.env has an invalid BITWARDEN_API_SERVER")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
    )
    parser.add_argument("--home", type=Path, default=Path.home())
    args = parser.parse_args(argv)

    try:
        repo_root = args.repo_root.resolve()
        home = args.home.resolve()
        command = install_dolos_command(repo_root, home)
        secrets_file = restore_private(repo_root, home)
        validate_secrets(secrets_file)
    except (BootstrapError, OSError, subprocess.SubprocessError) as error:
        parser.exit(1, f"Onclave bootstrap failed: {error}\n")

    print(f"Onclave bootstrap: private configuration is ready; Dolos installed at {command}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
