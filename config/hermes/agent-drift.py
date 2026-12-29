"""Hermes no-agent job. Print only new issues; --check does not consume alerts."""

import argparse
import json
import subprocess
from pathlib import Path

HOME = Path.home() / ".hermes"
NAME = "Agent configuration drift"
SCRIPT = "agent-drift.py"
REMOTE = ["ssh", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "t3-home"]


def install(schedule, deliver):
    jobs = HOME / "cron/jobs.json"
    rows = json.loads(jobs.read_text())["jobs"] if jobs.exists() else []
    existing = [j for j in rows if j.get("name") == NAME or j.get("script") == SCRIPT]
    if existing:
        job = existing[0]
        if (
            len(existing) != 1
            or job["name"] != NAME
            or job.get("script") != SCRIPT
            or not job.get("no_agent")
            or not job.get("enabled")
            or job.get("deliver") != deliver
            or job.get("schedule", {}).get("expr") != schedule
        ):
            raise SystemExit("Existing Hermes job differs; inspect with hermes cron list --all")
    target = HOME / "scripts" / SCRIPT
    content = Path(__file__).read_bytes()
    if target.exists() and target.read_bytes() != content:
        raise SystemExit("Existing script differs; compare and update it explicitly")
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    if not existing:
        subprocess.run(
            [
                "hermes",
                "cron",
                "create",
                schedule,
                "--name",
                NAME,
                "--script",
                SCRIPT,
                "--no-agent",
                "--deliver",
                deliver,
            ],
            check=True,
        )
    else:
        print("Already configured")


def audit():
    problems = []
    checks = {
        "published revision lookup": "git fetch --quiet --no-recurse-submodules origin main",
        "instructions, skills or checkout": (
            "uv run --frozen python scripts/agent-fleet.py --published --json"
        ),
        "personal client registrations": (
            "uv run --frozen python scripts/agent-comms-setup.py --check claude codex antigravity"
        ),
        "T3 or communications services": (
            "for unit in t3code agent-comms agent-comms-grok; do "
            'systemctl --user is-active --quiet "$unit" || exit 1; done'
        ),
    }
    for label, command in checks.items():
        try:
            result = subprocess.run(
                [*REMOTE, "cd ~/.dotfiles || exit 1; " + command], capture_output=True, timeout=40
            )
        except (OSError, subprocess.TimeoutExpired):
            return ["audit unavailable"]
        if result.returncode == 255:
            return ["SSH unavailable"]
        if result.returncode:
            problems.append(label)
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--check", action="store_true")
    modes.add_argument("--install", metavar="CRON")
    parser.add_argument("--deliver", choices=["local", "telegram"], default="local")
    args = parser.parse_args()
    if args.install:
        install(args.install, args.deliver)
        return 0
    issues = audit()
    if args.check:
        print(json.dumps({"target": "t3-home", "issues": issues}))
        return int(bool(issues))
    state = HOME / "cron/agent-drift.json"
    previous = json.loads(state.read_text()) if state.exists() else []
    if previous != issues:
        state.write_text(json.dumps(issues))
    new = [i for i in issues if i not in previous]
    if new:
        print("T3 Home agent check failed: " + ", ".join(new) + ". See docs/agent-fleet.md.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
