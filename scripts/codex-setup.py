#!/usr/bin/env python3
"""Configure Codex Damage Control PreToolUse hooks without editing trust state."""

import argparse
import json
import os
import sys
from pathlib import Path

HOOK_SCRIPT = Path("scripts/damage-control-hook.mjs")
HOOK_MATCHER = "Bash|apply_patch"


def reject_constant(token: str) -> None:
    raise ValueError(f"invalid JSON constant: {token}")


def read_json_object(path: Path, *, optional: bool = False) -> dict:
    try:
        value = json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_constant)
    except FileNotFoundError:
        if optional:
            return {}
        raise
    except ValueError as exc:
        raise ValueError(f"{path}: invalid JSON ({exc})") from exc
    if not isinstance(value, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return value


def is_damage_control_group(group: object) -> bool:
    if not isinstance(group, dict):
        return False
    handlers = group.get("hooks")
    if not isinstance(handlers, list):
        return False
    for handler in handlers:
        if not isinstance(handler, dict):
            continue
        command = handler.get("command")
        if (
            isinstance(command, str)
            and "damage-control-hook.mjs" in command
            and "--harness codex" in command
        ):
            return True
    return False


def merge_hooks_config(path: Path, hook_script: Path) -> bool:
    config = read_json_object(path, optional=True)
    hooks = config.get("hooks")
    if hooks is None:
        hooks = {}
    elif not isinstance(hooks, dict):
        raise ValueError(f"{path}: hooks must be a JSON object")

    pre_tool_use = hooks.get("PreToolUse")
    if pre_tool_use is None:
        pre_tool_use = []
    elif not isinstance(pre_tool_use, list):
        raise ValueError(f"{path}: hooks.PreToolUse must be an array")

    desired = {
        "matcher": HOOK_MATCHER,
        "hooks": [
            {
                "type": "command",
                "command": f'node "{hook_script.as_posix()}" --harness codex',
                "onFailure": "block",
                "timeout": 15,
                "statusMessage": "Checking Damage Control policy",
            }
        ],
    }

    updated_groups: list = []
    replaced = False
    for group in pre_tool_use:
        if is_damage_control_group(group):
            if not replaced:
                updated_groups.append(desired)
                replaced = True
            continue
        updated_groups.append(group)
    if not replaced:
        updated_groups.append(desired)

    if config.get("hooks") is not None and hooks.get("PreToolUse") == updated_groups:
        return False

    hooks["PreToolUse"] = updated_groups
    config["hooks"] = hooks
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(config, indent=2) + "\n").encode("utf-8"))
    return True


def default_codex_home() -> Path:
    configured = os.environ.get("CODEX_HOME", "").strip()
    return Path(configured) if configured else Path.home() / ".codex"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codex-home", type=Path, default=default_codex_home())
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()

    try:
        repo = args.repo_root.expanduser().resolve()
        home = args.codex_home.expanduser().absolute()
        hooks_path = home / "hooks.json"
        changed = merge_hooks_config(hooks_path, (repo / HOOK_SCRIPT).resolve())
    except (OSError, ValueError) as exc:
        print(f"Codex setup failed: {exc}", file=sys.stderr)
        return 1

    state = "updated" if changed else "unchanged"
    print(f"Codex Damage Control hooks {state}: {hooks_path}")
    print("Trust note: review and approve the hook once via /hooks in Codex before it runs.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
