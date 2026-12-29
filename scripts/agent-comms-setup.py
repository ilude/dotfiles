"""Opt in personal clients to the home MCP service using each client's own CLI."""

from __future__ import annotations

import argparse
import json
import shutil
import socket
import subprocess
import sys
from pathlib import Path

if sys.version_info >= (3, 11):
    import tomllib
else:
    import tomli as tomllib

NAME = "agent-comms"
RELAY = ["ssh", "-T", "-o", "BatchMode=yes", "t3-home", "python .dotfiles/scripts/agent-comms.py"]
CLIENTS = {
    "claude": ["claude", "mcp", "add", "--scope", "user", NAME, "--"],
    "codex": ["codex", "mcp", "add", NAME, "--"],
    "antigravity": ["agy", "mcp", "add", NAME, "--"],
}
CONFIGS = {
    "claude": (Path.home() / ".claude.json", "mcpServers"),
    "codex": (Path.home() / ".codex" / "config.toml", "mcp_servers"),
    "antigravity": (Path.home() / ".gemini" / "config" / "mcp_config.json", "mcpServers"),
}


def expected_relay() -> list[str]:
    if socket.gethostname().split(".")[0] == "t3":
        return ["/usr/bin/python3", str(Path(__file__).with_name("agent-comms.py").resolve())]
    return RELAY


def existing(name: str) -> dict | None:
    path, section = CONFIGS[name]
    try:
        if name == "codex":
            data = tomllib.loads(path.read_text(encoding="utf-8"))
        else:
            data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError, tomllib.TOMLDecodeError) as exc:
        return {"_config_error": f"cannot read {path}: {exc}"}
    servers = data.get(section, {}) if isinstance(data, dict) else {}
    return servers.get(NAME) if isinstance(servers, dict) else None


def matches(entry: dict | None, relay: list[str]) -> bool:
    return (
        isinstance(entry, dict)
        and entry.get("enabled", True) is True
        and entry.get("disabled", False) is False
        and entry.get("command") == relay[0]
        and entry.get("args", []) == relay[1:]
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--install", action="store_true", help="apply missing registrations")
    modes.add_argument(
        "--check", action="store_true", help="audit registrations without changing them"
    )
    parser.add_argument("agents", nargs="+", choices=CLIENTS)
    args = parser.parse_args()
    relay = expected_relay()
    status = 0
    for name in dict.fromkeys(args.agents):
        entry = existing(name)
        if isinstance(entry, dict) and "_config_error" in entry:
            print(f"{name}: CONFLICT: {entry['_config_error']}")
            status = 1
            continue
        if entry is not None:
            if matches(entry, relay):
                print(f"{name}: already configured")
            else:
                print(f"{name}: CONFLICT: existing {NAME} entry differs; left unchanged")
                status = 1
            continue
        exe, *options = CLIENTS[name]
        command = [shutil.which(exe) or exe, *options, *relay]
        if args.install:
            subprocess.run(command, check=True)
            if not matches(existing(name), relay):
                print(f"{name}: registration not verified")
                status = 1
                continue
            print(f"{name}: installed")
        elif args.check:
            print(f"{name}: missing")
            status = 1
        else:
            print(subprocess.list2cmdline(command))
    return status


if __name__ == "__main__":
    sys.exit(main())
