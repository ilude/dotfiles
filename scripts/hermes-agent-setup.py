#!/usr/bin/env python3
"""Check or install the personal agent-comms integration in a Hermes home."""

from __future__ import annotations

import argparse
import hashlib
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
SOUL_BLOCK = """<!-- dotfiles:agent-comms:start -->
Use agent-comms over SSH to t3-home (always-on personal Linux LXC) for personal
remote T3 tasks and results. Follow the ask-agent skill. Never substitute a desktop.
Use workstations only for explicit or machine-bound tasks. Preserve existing alert
and schedule rules. Finish authorized steps, verify through the operator's client,
and state any gaps. Commit or publish only on request or as part of an authorized
workflow. Clean up task-owned leftovers only. Preserve unrelated work.
<!-- dotfiles:agent-comms:end -->"""
MCP_BLOCK = """  agent-comms:
    command: ssh
    args: ['-T', '-o', 'BatchMode=yes', 't3-home', 'python .dotfiles/scripts/agent-comms.py']
    enabled: true
    timeout: 60"""
START = "<!-- dotfiles:agent-comms:start -->"
END = "<!-- dotfiles:agent-comms:end -->"


OLD_SOUL_BLOCK = SOUL_BLOCK
SOUL_BLOCK = SOUL_BLOCK.replace(
    END,
    "For an explicit council request, load ask-agent and use the council route on T3 Home.\n" + END,
)

LEGACY_SKILL_SHA256 = {
    "f0b66721859feff90920ab00bd006d472b3e8cd607dc148ed7c4cb474004b085",
    "31a533df30d4df7ac20b65dc79a4a31ae44f05ced1a00a66cf1073c156e6324f",
    "872b493371c27d375cb22f34a31b24af2fdff993b345d84149f562639a5f5f62",
}
LEGACY_SOUL = (
    "Use t3-home (always-on personal Linux LXC, hostname t3) for personal remote T3 work, "
    "cross-agent T3 messages and results. Load the ask-agent skill. Never substitute a desktop "
    "if home is unavailable. Use workstations only for explicit or machine-bound tasks."
)


def merge_soul(text: str) -> str:
    if START in text or END in text:
        if START not in text or END not in text or text.index(START) > text.index(END):
            raise ValueError("incomplete or malformed managed SOUL paragraph")
        a, b = text.index(START), text.index(END) + len(END)
        if text[a:b] == OLD_SOUL_BLOCK:
            return text[:a] + SOUL_BLOCK + text[b:]
        if text[a:b] != SOUL_BLOCK:
            raise ValueError("managed SOUL paragraph was changed; refusing to overwrite it")
        return text
    if text.count(LEGACY_SOUL) > 1:
        raise ValueError("multiple legacy routing paragraphs; refusing ambiguous migration")
    if LEGACY_SOUL in text:
        return text.replace(LEGACY_SOUL, SOUL_BLOCK, 1)
    return text.rstrip() + "\n\n" + SOUL_BLOCK + "\n"


def merge_config(text: str) -> str:
    try:
        config = yaml.safe_load(text)
        if config is None:
            config = {}
        if not isinstance(config, dict):
            raise ValueError("expected a Hermes configuration mapping")
        servers = config.setdefault("mcp_servers", {})
        if not isinstance(servers, dict):
            raise ValueError("expected an MCP server mapping")
        desired = yaml.safe_load(MCP_BLOCK)["agent-comms"]
        if "agent-comms" in servers:
            if servers["agent-comms"] != desired:
                raise ValueError("existing agent-comms differs; left unchanged")
            return text
        servers["agent-comms"] = desired
        header = "mcp_servers:\n"
        if header in text.splitlines(keepends=True):
            pos = text.index(header) + len(header)
            result = text[:pos] + MCP_BLOCK + "\n" + text[pos:]
        elif "mcp_servers" not in (yaml.safe_load(text) or {}):
            result = text.rstrip() + "\n\n" + header + MCP_BLOCK + "\n"
        else:
            raise ValueError("unsupported mcp_servers formatting")
        if yaml.safe_load(result) != config:
            raise ValueError("unexpected YAML changes; left unchanged")
        return result
    except yaml.YAMLError:
        raise ValueError("cannot safely parse Hermes YAML") from None


def merge_skill(existing: str | None, desired: str) -> str:
    if existing is None:
        return desired
    if existing == desired:
        return existing
    digest = hashlib.sha256(existing.encode("utf-8")).hexdigest()
    if digest in LEGACY_SKILL_SHA256:
        return desired
    raise ValueError("existing operation skill differs; refusing to overwrite operator changes")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--home",
        type=Path,
        default=Path.home(),
        help="Hermes home directory (default: current user's home)",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="write missing managed content; default only checks",
    )
    args = parser.parse_args()
    home = args.home.expanduser()
    paths = {
        home / ".hermes/SOUL.md": lambda old: merge_soul(old),
        home / ".hermes/config.yaml": lambda old: merge_config(old),
        home / ".hermes/skills/operations/ask-agent/SKILL.md": lambda old: merge_skill(
            old, (ROOT / "config/hermes/ask-agent/SKILL.md").read_text(encoding="utf-8")
        ),
    }
    failed = False
    changes = {}
    for path, transform in paths.items():
        try:
            missing_skill = (
                path.name == "SKILL.md" and path.parent.name == "ask-agent" and not path.exists()
            )
            if not path.is_file() and not missing_skill:
                raise ValueError("required existing Hermes file is missing")
            old = path.read_text(encoding="utf-8") if path.is_file() else None
            new = transform(old)
            if old == new:
                print(f"OK {path}")
            elif args.apply:
                changes[path] = new
            else:
                print(f"NEEDS UPDATE {path}")
                failed = True
        except (OSError, ValueError) as exc:
            print(f"ERROR {path}: {exc}", file=sys.stderr)
            failed = True
    if failed:
        return 1
    for path, new in changes.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(new, encoding="utf-8")
        print(f"UPDATED {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
