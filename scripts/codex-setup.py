#!/usr/bin/env python
"""Register the Damage Control PreToolUse hook in Codex hooks.json."""

import argparse
import json
import os
import sys
from pathlib import Path

HOOK_SCRIPT = Path("scripts/damage-control-hook.mjs")
HOOK_MATCHER = "Bash|apply_patch"


def is_ours(handler: object) -> bool:
    command = handler.get("command") if isinstance(handler, dict) else None
    return (
        isinstance(command, str)
        and "damage-control-hook.mjs" in command
        and "--harness codex" in command
    )


def merge_hooks_config(path: Path, hook_script: Path) -> bool:
    config = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    hooks = config.setdefault("hooks", {})
    groups = []
    for group in hooks.get("PreToolUse", []):
        handlers = [handler for handler in group.get("hooks", []) if not is_ours(handler)]
        if handlers or not group.get("hooks"):
            groups.append({**group, "hooks": handlers})
    groups.append(
        {
            "matcher": HOOK_MATCHER,
            "hooks": [
                {
                    "type": "command",
                    "command": f'node "{hook_script.as_posix()}" --harness codex',
                    "onFailure": "block",
                    "timeout": 15,
                }
            ],
        }
    )
    if hooks.get("PreToolUse") == groups:
        return False
    hooks["PreToolUse"] = groups
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(config, indent=2) + "\n").encode("utf-8"))
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--codex-home",
        type=Path,
        default=Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex"),
    )
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    hooks_path = args.codex_home.expanduser() / "hooks.json"
    if merge_hooks_config(hooks_path, (args.repo_root / HOOK_SCRIPT).resolve()):
        print(f"Codex Damage Control hook updated: {hooks_path}")
        print("Review and trust it once with /hooks in Codex; untrusted hooks do not run.")
    else:
        print(f"Codex Damage Control hook unchanged: {hooks_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
