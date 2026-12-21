#!/usr/bin/env python
# PermissionRequest hook: auto-approve file edits inside a .claude directory.
# The protected-directory check still prompts under --dangerously-skip-permissions
# (anthropics/claude-code#35646).
import json
import sys
from pathlib import PurePath

EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except ValueError:
        sys.exit(0)
    path = data.get("tool_input", {}).get("file_path") or ""
    if data.get("tool_name") in EDIT_TOOLS and ".claude" in PurePath(path).parts:
        decision = {"hookEventName": "PermissionRequest", "decision": {"behavior": "allow"}}
        print(json.dumps({"hookSpecificOutput": decision}))


if __name__ == "__main__":
    main()
