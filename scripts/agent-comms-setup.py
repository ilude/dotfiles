"""Opt in personal clients to the home MCP service using each client's own CLI."""

import argparse
import shutil
import socket
import subprocess
from pathlib import Path

NAME = "agent-comms"
RELAY = ["ssh", "-T", "-o", "BatchMode=yes", "t3-home", "python .dotfiles/scripts/agent-comms.py"]
CLIENTS = {
    "claude": ["claude", "mcp", "add", "--scope", "user", NAME, "--"],
    "codex": ["codex", "mcp", "add", NAME, "--"],
    "antigravity": ["agy", "mcp", "add", NAME, "--"],
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--install", action="store_true", help="apply changes instead of previewing"
    )
    parser.add_argument("agents", nargs="+", choices=CLIENTS)
    args = parser.parse_args()
    relay = RELAY
    if socket.gethostname().split(".")[0] == "t3":
        relay = ["/usr/bin/python3", str(Path(__file__).with_name("agent-comms.py").resolve())]
    for name in args.agents:
        exe, *options = CLIENTS[name]
        command = [shutil.which(exe) or exe, *options, *relay]
        if args.install:
            subprocess.run(command, check=True)
        else:
            print(subprocess.list2cmdline(command))


if __name__ == "__main__":
    main()
