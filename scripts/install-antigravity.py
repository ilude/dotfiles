#!/usr/bin/env python3
"""Install Google Antigravity on Linux without requiring Homebrew."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import re
import shutil
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path, PurePosixPath

CASK_API = "https://formulae.brew.sh/api/cask"
ASSETS = "https://storage.googleapis.com/antigravity-public"


def release_asset(cask: str, machine: str) -> tuple[str, str]:
    if machine in {"x86_64", "amd64"}:
        variation, arch, cli_arch = "x86_64_linux", "x64", "x64"
    elif machine in {"aarch64", "arm64"}:
        variation, arch, cli_arch = "arm64_linux", "arm", "arm64"
    else:
        raise ValueError(f"Google Antigravity does not publish Linux builds for {machine}")

    if cask == "antigravity-cli":
        product, filename = "antigravity-cli", f"cli_linux_{cli_arch}.tar.gz"
    else:
        product, filename = "antigravity-hub", "Antigravity.AppImage"
    with urllib.request.urlopen(f"{CASK_API}/{cask}.json", timeout=30) as response:
        asset = json.load(response)["variations"][variation]
    url, checksum = asset["url"], asset["sha256"]
    pattern = rf"{re.escape(ASSETS)}/{product}/\d+\.\d+\.\d+-\d+/linux-{arch}/{re.escape(filename)}"
    if not re.fullmatch(pattern, url) or not re.fullmatch(r"[0-9a-f]{64}", checksum):
        raise ValueError(f"Unexpected release metadata for {cask} on {machine}")
    return url, checksum


def download(url: str, checksum: str, destination: Path) -> None:
    digest = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=60) as response, destination.open("wb") as output:
        while chunk := response.read(1024 * 1024):
            digest.update(chunk)
            output.write(chunk)
    if digest.hexdigest() != checksum:
        raise ValueError(f"Checksum mismatch for {url}")


def extract_cli(archive: Path, target: Path) -> None:
    with tarfile.open(archive, "r:gz") as release:
        files = [m for m in release.getmembers() if PurePosixPath(m.name).name == "antigravity"]
        if len(files) != 1 or not files[0].isfile():
            raise ValueError("Expected one Antigravity CLI executable in the release archive")
        binary = release.extractfile(files[0])
        assert binary is not None
        with binary, target.open("wb") as output:
            shutil.copyfileobj(binary, output)


def install(cask: str, target: Path, machine: str) -> None:
    if target.is_file() and os.access(target, os.X_OK):
        print(f"{cask}: already installed at {target}")
        return

    url, checksum = release_asset(cask, machine)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".antigravity-", dir=target.parent) as temporary:
        payload = Path(temporary) / "download"
        download(url, checksum, payload)
        staged = payload
        if cask == "antigravity-cli":
            staged = Path(temporary) / "agy"
            extract_cli(payload, staged)
        staged.chmod(0o755)
        staged.replace(target)
    print(f"Installed {cask} at {target}")


def register_desktop(target: Path) -> None:
    data_dir = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    desktop_dir = data_dir / "applications"
    desktop_dir.mkdir(parents=True, exist_ok=True)
    # Escape literal path characters for both Exec argument quoting and key-file parsing.
    executable = re.sub(r'(["`$\\])', r"\\\1", str(target)).replace("%", "%%")
    executable = executable.replace("\\", "\\\\")
    (desktop_dir / "com.google.antigravity.desktop").write_text(
        "[Desktop Entry]\nType=Application\nName=Google Antigravity\n"
        f'Exec="{executable}" --appimage-extract-and-run\n'
        "Terminal=false\nCategories=Development;\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--desktop", action="store_true", help="also install the Linux AppImage")
    args = parser.parse_args()
    if platform.system() != "Linux":
        parser.error("use WinGet on Windows or Homebrew on macOS")

    machine = platform.machine().lower()
    try:
        install("antigravity-cli", Path.home() / ".local/bin/agy", machine)
        if args.desktop:
            desktop = Path.home() / "Applications/Antigravity.AppImage"
            install("antigravity", desktop, machine)
            register_desktop(desktop)
    except (OSError, ValueError, KeyError, tarfile.TarError) as error:
        print(f"Google Antigravity installation failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
