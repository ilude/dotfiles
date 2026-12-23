#!/usr/bin/env python3
"""Send one task to Hermes, Grok Bot or the home T3 server and print the answer.

Usage: ask-agent.py hermes|grok|t3 [options] < task.txt
       ask-agent.py hermes "short task"

Uses the SSH aliases hermes-home and t3-home. Grok's answer arrives in a T3
thread, so that route always runs on the home T3 server.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import shlex
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERMES, T3 = "hermes-home", "t3-home"
T3_HOSTNAME = "t3"
REMOTE_SELF = ".dotfiles/scripts/ask-agent.py"
SECRETS_FILE = Path(__file__).resolve().parents[1] / "private" / "secrets.env"


class AskError(RuntimeError):
    pass


def run(command: list[str], task: str, timeout: float) -> str:
    try:
        result = subprocess.run(
            command, input=task, capture_output=True, text=True, encoding="utf-8", timeout=timeout
        )
    except subprocess.TimeoutExpired as error:
        raise AskError(
            f"No answer within {timeout:.0f} seconds. The work may still be running; "
            "do not send it again without checking."
        ) from error
    except OSError as error:
        raise AskError(f"Could not start {command[0]}: {error.strerror}") from error
    if result.returncode:
        detail = (result.stderr.strip() or result.stdout.strip())[-600:]
        raise AskError(f"{command[0]} exited {result.returncode}: {detail}")
    return result.stdout


def ssh(host: str, remote: str, task: str, timeout: float) -> str:
    command = ["ssh", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, remote]
    return run(command, task, timeout)


def ask_hermes(task: str, timeout: float) -> str:
    # The CLI needs the gateway's extra packages to reach Hermes's MCP servers.
    remote = (
        'export PYTHONPATH="$HOME/.hermes/tools/python-extras"; '
        'exec /usr/local/bin/hermes chat -Q --query="$(cat)"'
    )
    return re.sub(r"(?m)^session_id: \S+\n?", "", ssh(HERMES, remote, task, timeout)).strip()


def t3(arguments: list[str], task: str, timeout: float) -> dict:
    binary = shutil.which("t3") or str(Path.home() / ".local" / "bin" / "t3")
    return json.loads(run([binary, *arguments, "--json"], task, timeout))


def start_thread(project: str, title: str, task: str, timeout: float) -> dict:
    arguments = ["thread", "start", os.path.expanduser(project), "-", "--title", title, "--wait"]
    thread = t3(arguments, task, timeout)
    if thread.get("status") != "completed":
        raise AskError(f"T3 thread {thread.get('threadId')} is {thread.get('status')}")
    return thread


def bws_records() -> dict[str, str]:
    environment = dict(os.environ)
    if "BITWARDEN_ACCESS_KEY" not in environment:
        for line in SECRETS_FILE.read_text(encoding="utf-8").splitlines():
            if match := re.match(r"\s*(?:export\s+)?(\w+)=(.*)$", line):
                environment[match[1]] = match[2].strip().strip("'\"")
    environment["BWS_ACCESS_TOKEN"] = environment["BITWARDEN_ACCESS_KEY"]
    server = environment["BITWARDEN_API_SERVER"].rstrip("/")
    environment["BWS_SERVER_URL"] = server.removesuffix("/api")
    binary = shutil.which("bws") or str(Path.home() / ".local" / "bin" / "bws")
    result = subprocess.run(
        [binary, "secret", "list", environment["ONCLAVE_BWS_PROJECT_ID"], "--output", "json"],
        env=environment,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if result.returncode:
        raise AskError("Could not read the Grok webhook from Bitwarden")
    return {record["key"]: record["value"] for record in json.loads(result.stdout)}


def find_result(thread: dict, request_id: str) -> str | None:
    marker = f"GROK-RESULT {request_id}"
    for message in thread.get("messages", []):
        text = message.get("text") or ""
        if message.get("role") == "user" and text.lstrip().startswith(marker):
            return text.lstrip()[len(marker) :].strip()
    return None


def ask_grok(task: str, timeout: float) -> str:
    deadline = time.monotonic() + timeout
    records = bws_records()
    thread = start_thread(
        "~/.dotfiles",
        "Grok request",
        "Reply READY. When a message starting with GROK-RESULT arrives later, "
        "reply only: received.",
        300,
    )
    request_id, thread_id = secrets.token_hex(6), thread["threadId"]
    body = json.dumps({"request_id": request_id, "thread_id": thread_id, "task": task})
    request = urllib.request.Request(
        records["GROK_ROUTINE_WEBHOOK_URL"],
        body.encode(),
        {
            "authorization": "Bearer " + records["GROK_ROUTINE_WEBHOOK_KEY"],
            "content-type": "application/json",
            "user-agent": "ask-agent/1",
        },
    )
    try:
        urllib.request.urlopen(request, timeout=30).close()
    except urllib.error.HTTPError as error:
        raise AskError(f"Grok did not accept the request (HTTP {error.code})") from error
    while time.monotonic() < deadline:
        time.sleep(5)
        answer = find_result(t3(["thread", "show", thread_id], "", 60), request_id)
        if answer is not None:
            return answer
    raise AskError(f"Grok has not answered yet. Its answer will appear in T3 thread {thread_id}.")


def on_home_t3() -> bool:
    return socket.gethostname().split(".")[0] == T3_HOSTNAME


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("agent", choices=["hermes", "grok", "t3"])
    parser.add_argument("task", nargs="?", help="task text; read from stdin when omitted")
    parser.add_argument("--project", default="~/.dotfiles", help="T3 project path on the T3 server")
    parser.add_argument("--timeout", type=float, default=1800, help="seconds to wait")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    task = args.task if args.task is not None else sys.stdin.read()
    if not task.strip():
        parser.error("the task is empty")
    try:
        if args.agent == "hermes":
            answer = ask_hermes(task, args.timeout)
        elif not on_home_t3():
            options = ["--project", args.project, "--timeout", str(args.timeout)]
            remote = shlex.join(["python3", REMOTE_SELF, args.agent, *options])
            answer = ssh(T3, remote, task, args.timeout + 60).strip()
        elif args.agent == "grok":
            answer = ask_grok(task, args.timeout)
        else:
            thread = start_thread(
                args.project, task.strip().splitlines()[0][:80], task, args.timeout
            )
            answer = f"{thread['reply']}\n\n[T3 thread {thread['threadId']}]"
    except (AskError, KeyError, ValueError, OSError) as error:
        detail = f"missing setting {error}" if isinstance(error, KeyError) else error
        print(f"ask-agent: {detail}", file=sys.stderr)
        return 1
    print(answer)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
