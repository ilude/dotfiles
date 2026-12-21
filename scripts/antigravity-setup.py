#!/usr/bin/env python3
"""Set up portable Antigravity skills and rules without managing user state."""

import argparse
import errno
import json
import os
import re
import stat
import subprocess
import sys
from pathlib import Path

SKILLS_DIR = Path("pi/profiles/default/skills")
ORCHESTRATOR_RULE = Path("config/t3-code/antigravity-orchestrator.md")
YT_SKILL = Path("modules/onclave/extensions/onclave-mcp/skills/yt")
HOOK_SCRIPT = Path("scripts/damage-control-hook.mjs")
HOOK_MATCHER = (
    "run_command|shell_exec|write_file|write_to_file|edit_file|"
    "replace_file_content|multi_replace_file_content|file_change|code_action|"
    "read_file|view_file|delete_directory"
)
RULE_INCLUDE = re.compile(r"[ \t]*@\[[^\]]*\]\((.+)\)[ \t]*")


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


def load_allowlist(path: Path, skills_dir: Path) -> list[str]:
    names = read_json_object(path).get("include_only")
    if not isinstance(names, list) or not names:
        raise ValueError(f"{path}: include_only must be a nonempty list of skill directory names")
    # agy filters literal directory names even on case-insensitive filesystems.
    directory_names = {item.name for item in skills_dir.iterdir()} if skills_dir.is_dir() else set()
    for name in names:
        if (
            not isinstance(name, str)
            or name in ("", ".", "..")
            or any(char in name for char in "/\\:\0")
        ):
            raise ValueError(f"{path}: expected a literal skill directory name, got {name!r}")
        if name not in directory_names or not (skills_dir / name / "SKILL.md").is_file():
            raise ValueError(f"{path}: missing skill {name!r} in {skills_dir}")
    return names


def normalized_path(path: Path) -> str:
    return os.path.normcase(os.path.normpath(path))


def merge_skills_config(path: Path, skills_dir: Path, names: list[str]) -> None:
    config = read_json_object(path, optional=True)
    entries = config.get("entries")
    if entries is None:
        entries = []
    elif not isinstance(entries, list):
        raise ValueError(f"{path}: entries must be an array or null")

    desired = {"path": str(skills_dir), "include_only": names}
    matched = changed = False
    for entry in entries:
        entry_path = entry.get("path") if isinstance(entry, dict) else None
        # Like agy, compare relative paths from the config's directory without expanding ~.
        if not isinstance(entry_path, str) or normalized_path(
            path.parent / entry_path
        ) != normalized_path(skills_dir):
            continue
        matched = True
        if any(entry.get(key) != value for key, value in desired.items()):
            entry.update(desired)
            changed = True
    if not matched:
        entries.append(desired)
        changed = True
    if changed:
        config["entries"] = entries
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes((json.dumps(config, indent=2) + "\n").encode("utf-8"))


def merge_hooks_config(path: Path, hook_script: Path) -> None:
    config = read_json_object(path, optional=True)
    desired = {
        "PreToolUse": [
            {
                "matcher": HOOK_MATCHER,
                "hooks": [
                    {
                        "type": "command",
                        "command": f'node "{hook_script.as_posix()}" --harness antigravity',
                        "timeout": 15,
                    }
                ],
            }
        ]
    }
    if config.get("damage-control") == desired:
        return
    config["damage-control"] = desired
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(config, indent=2) + "\n").encode("utf-8"))


def ensure_rule_include(path: Path, rule: Path) -> None:
    home = Path.home().resolve()
    include_path = (
        f"~/{rule.relative_to(home).as_posix()}" if rule.is_relative_to(home) else str(rule)
    )
    try:
        original = path.read_bytes()
    except FileNotFoundError:
        original = b""
    default_rule = home / ".dotfiles" / ORCHESTRATOR_RULE
    existing_rules = {normalized_path(rule), normalized_path(default_rule)}
    for line in original.decode("utf-8-sig").splitlines():
        match = RULE_INCLUDE.fullmatch(line)
        if match:
            included = match[1]
            candidate = (
                home / included[2:] if included.startswith(("~/", "~\\")) else Path(included)
            )
            if normalized_path(candidate) in existing_rules:
                return

    newline = b"\r\n" if b"\r\n" in original else b"\n"
    separator = b""
    if original:
        if not original.endswith(newline):
            separator += newline
        if not original.endswith(newline * 2):
            separator += newline
    with path.open("ab") as file:
        file.write(separator + f"@[T3 Code orchestration]({include_path})".encode() + newline)


def create_skill_link(link: Path, source: Path) -> None:
    link.parent.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        # Use Windows PowerShell's junction support: no Developer Mode or elevation required.
        command = (
            "$ErrorActionPreference = 'Stop'; "
            "$source = [System.Management.Automation.WildcardPattern]::Escape($env:AGY_YT_SOURCE); "
            "New-Item -ItemType Junction -Path $env:AGY_YT_LINK -Target $source "
            "| Out-Null"
        )
        subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command],
            env={**os.environ, "AGY_YT_LINK": str(link), "AGY_YT_SOURCE": str(source)},
            check=True,
        )
    else:
        link.symlink_to(source, target_is_directory=True)


def ensure_yt_link(link: Path, source: Path, repo_root: Path) -> None:
    if not source.is_dir():
        return

    try:
        info = link.lstat()
    except FileNotFoundError:
        create_skill_link(link, source)
        return

    junction = os.name == "nt" and info.st_reparse_tag == stat.IO_REPARSE_TAG_MOUNT_POINT
    if not junction and not stat.S_ISLNK(info.st_mode):
        print(f"Warning: preserving local file or directory at {link}", file=sys.stderr)
        return

    try:
        current = link.resolve(strict=True)
    except (FileNotFoundError, NotADirectoryError, RuntimeError):
        current = None
    except OSError as exc:
        if exc.errno != errno.ELOOP:
            raise
        current = None

    if current is not None:
        if normalized_path(current) == normalized_path(source.resolve()):
            return
        if not current.is_relative_to(repo_root):
            print(f"Warning: preserving link outside the checkout at {link}", file=sys.stderr)
            return

    if junction:
        link.rmdir()
    else:
        link.unlink()
    create_skill_link(link, source)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gemini-home", type=Path, default=Path.home() / ".gemini")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--skills-config", type=Path)
    args = parser.parse_args()

    try:
        repo = args.repo_root.expanduser().resolve()
        home = args.gemini_home.expanduser().absolute()
        allowlist = args.skills_config or repo / "config/antigravity/pi-skills.json"
        skills_dir = (repo / SKILLS_DIR).resolve()
        names = load_allowlist(allowlist.expanduser(), skills_dir)
        merge_skills_config(home / "config/skills.json", skills_dir, names)
        merge_hooks_config(home / "config/hooks.json", (repo / HOOK_SCRIPT).resolve())
        ensure_rule_include(home / "GEMINI.md", repo / ORCHESTRATOR_RULE)
        ensure_yt_link(home / "config/skills/yt", repo / YT_SKILL, repo)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"Antigravity setup failed: {exc}", file=sys.stderr)
        return 1

    print(f"Antigravity user configuration ready at {home}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
