"""Check the current checkout's shared instructions and machine-local harness links."""

import argparse
import json
import os
import runpy
import stat
import subprocess
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
PI = ROOT / "pi/profiles/default"
AGY = runpy.run_path(str(ROOT / "scripts/antigravity-setup.py"))
RULE = ROOT / AGY["ORCHESTRATOR_RULE"]


def managed_links(home):
    yield home / ".pi/agent", PI
    for item in yaml.safe_load((ROOT / "install.conf.yaml").read_text(encoding="utf-8")):
        for dest, spec in item.get("link", {}).items():
            if dest in ("~/.claude", "~/.codex/AGENTS.md") or dest.startswith("~/.codex/skills/"):
                yield home / dest[2:], ROOT / (spec if isinstance(spec, str) else spec["path"])


def junction(path):
    return os.name == "nt" and path.lstat().st_reparse_tag == stat.IO_REPARSE_TAG_MOUNT_POINT


def check(home, apply, issues, changed):
    def prefs(path):
        return path.read_text(encoding="utf-8").split("\n## ", 1)[0].strip()

    rules = [PI / "AGENTS.md", ROOT / "claude/CLAUDE.md", ROOT / "config/codex/AGENTS.md", RULE]
    if len({prefs(p) for p in rules}) != 1 or not prefs(rules[0]).startswith(
        "# Working preferences"
    ):
        issues.append("Working preferences differ or are missing in repository sources")

    for dest, source in managed_links(home):
        if not source.exists() or (
            source.parent.name == "skills" and not (source / "SKILL.md").is_file()
        ):
            issues.append(f"Missing source: {source}")
            continue
        if not os.path.lexists(dest) and apply:
            dest.parent.mkdir(parents=True, exist_ok=True)
            if source.is_dir():
                AGY["create_skill_link"](dest, source)
            else:
                dest.symlink_to(source)
            changed.append(str(dest))
        if not dest.exists() or not dest.samefile(source):
            issues.append(f"Missing or conflicting link: {dest}")

    old = home / ".codex/skills/summarize"
    if os.path.lexists(old):
        if (
            apply
            and (old.is_symlink() or junction(old))
            and old.resolve() == PI / "skills/summarize"
        ):
            old.rmdir() if junction(old) else old.unlink()
            changed.append(str(old))
        else:
            issues.append(f"Retired skill: {old}")

    for folder in (PI / "prompts", ROOT / "claude/commands"):
        for name in ("catchup", "handoff"):
            if not (folder / f"{name}.md").is_file():
                issues.append(f"Missing {name} prompt in {folder}")
        if (folder / "summarize.md").exists():
            issues.append(f"Retired summarize prompt in {folder}")
    for name in ("design-principles", "empirical-research", "project-goals", "ask-agent"):
        if not (ROOT / "claude/skills" / name / "SKILL.md").is_file():
            issues.append(f"Missing Claude skill: {name}")

    for name in ("catchup", "handoff"):
        prompt = PI / f"prompts/{name}.md"
        command = ROOT / f"claude/commands/{name}.md"
        for wrapper in (prompt, command):
            if wrapper.is_file() and f"skills/{name}/SKILL.md" not in wrapper.read_text(
                encoding="utf-8"
            ):
                issues.append(f"Wrong shared skill reference: {wrapper}")

    for folder, pattern in (("skills", "*/SKILL.md"), ("agents", "*.md")):
        for path in (PI / folder).glob(pattern):
            name = path.parent.name if folder == "skills" else path.stem
            parts = path.read_text(encoding="utf-8").split("---", 2)
            fields = yaml.safe_load(parts[1]) if len(parts) == 3 and not parts[0].strip() else None
            if (
                not isinstance(fields, dict)
                or fields.get("name") != name
                or not fields.get("description")
            ):
                issues.append(f"Invalid {folder} metadata: {name}")

    gemini = home / ".gemini"
    config = gemini / "config/skills.json"
    rules_file = gemini / "GEMINI.md"
    skills = PI / "skills"
    names = AGY["load_allowlist"](ROOT / "config/antigravity/pi-skills.json", skills)
    yt = gemini / "config/skills/yt"
    source = ROOT / AGY["YT_SKILL"]
    if apply:
        for path, fn, args in [
            (config, "merge_skills_config", (skills, names)),
            (rules_file, "ensure_rule_include", (RULE,)),
        ]:
            before = path.read_bytes() if path.exists() else None
            AGY[fn](path, *args)
            if path.read_bytes() != before:
                changed.append(str(path))
        if not os.path.lexists(yt) or (
            (yt.is_symlink() or junction(yt))
            and yt.resolve() == ROOT / "modules/onclave/extensions/onclave-mcp/skills/yt"
        ):
            AGY["ensure_yt_link"](yt, source, ROOT)
            if yt.exists() and yt.samefile(source):
                changed.append(str(yt))
    entries = AGY["read_json_object"](config, optional=True).get("entries") or []
    matches = [
        e
        for e in entries
        if isinstance(e, dict)
        and isinstance(e.get("path"), str)
        and AGY["normalized_path"](config.parent / e["path"]) == AGY["normalized_path"](skills)
    ]
    if not matches or any(e.get("include_only") != names for e in matches):
        issues.append("Antigravity skill allowlist missing or stale")
    lines = rules_file.read_text(encoding="utf-8-sig").splitlines() if rules_file.is_file() else []
    if not any(
        (m := AGY["RULE_INCLUDE"].fullmatch(line)) and Path(m[1]).expanduser() == RULE
        for line in lines
    ):
        issues.append("Antigravity orchestration include missing or stale")
    if not (source / "SKILL.md").is_file() or not yt.exists() or not yt.samefile(source):
        issues.append("Antigravity yt missing or stale; check the Onclave pin and link")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, default=Path.home())
    parser.add_argument("--apply", action="store_true", help="repair missing managed configuration")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--published", action="store_true", help="compare with fetched origin/main")
    args = parser.parse_args()
    issues, changed = [], []
    revision = None
    try:
        revision = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
        ).strip()
        if args.published:
            pending = subprocess.check_output(
                ["git", "rev-list", "--count", "HEAD..origin/main"], cwd=ROOT, text=True
            ).strip()
            if pending != "0":
                issues.append(f"Missing {pending} published commits")
        drift = subprocess.check_output(
            [
                "git",
                "diff",
                "--name-only",
                "HEAD",
                "--",
                "pi/profiles/default/AGENTS.md",
                "pi/profiles/default/skills",
                "pi/profiles/default/agents",
                "pi/profiles/default/prompts",
                "claude/CLAUDE.md",
                "claude/skills",
                "claude/commands",
                "config/codex/AGENTS.md",
                "config/antigravity/pi-skills.json",
                "config/t3-code/antigravity-orchestrator.md",
            ],
            cwd=ROOT,
            text=True,
        )
        issues.extend(f"Local guidance change: {p}" for p in drift.splitlines())
        check(args.home.expanduser().absolute(), args.apply, issues, changed)
        code = int(bool(issues))
    except (
        OSError,
        ValueError,
        TypeError,
        RuntimeError,
        subprocess.SubprocessError,
        yaml.YAMLError,
    ) as exc:
        issues.append(str(exc))
        code = 2
    result = {
        "ok": not code,
        "revision": revision,
        "issues": issues,
        "changed": changed,
    }
    print(json.dumps(result, indent=None if args.json else 2))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
