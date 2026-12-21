"""Exercise Antigravity setup with isolated user homes and real directory links."""

import json
import os
import runpy
import stat
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/antigravity-setup.py"
SKILLS_DIR = Path("pi/profiles/default/skills")
YT_SKILL = Path("modules/onclave/extensions/onclave-mcp/skills/yt")
RULE = "config/t3-code/antigravity-orchestrator.md"


@pytest.fixture
def setup(tmp_path, monkeypatch):
    user_home = tmp_path / "user home"
    monkeypatch.setenv("HOME", str(user_home))
    monkeypatch.setenv("USERPROFILE", str(user_home))
    home = tmp_path / "custom gemini home"
    repo = user_home / "checkout [test]"
    skills = repo / SKILLS_DIR
    config = home / "config/skills.json"
    hooks = home / "config/hooks.json"
    gemini_md = home / "GEMINI.md"
    yt = home / "config/skills/yt"
    source = repo / YT_SKILL
    source.mkdir(parents=True)
    (source / "SKILL.md").write_text("youtube skill", encoding="utf-8")
    for name in ("testing", "prompting"):
        directory = skills / name
        directory.mkdir(parents=True)
        (directory / "SKILL.md").write_text(name, encoding="utf-8")
    rules = repo / RULE
    rules.parent.mkdir(parents=True)
    rules.write_text("T3 instructions", encoding="utf-8")
    allowlist = repo / "config/antigravity/pi-skills.json"
    allowlist.parent.mkdir()
    allowlist.write_text('{"include_only": ["testing"]}', encoding="utf-8")

    def run(*args):
        return subprocess.run(
            [
                sys.executable,
                str(SCRIPT),
                "--repo-root",
                str(repo),
                "--gemini-home",
                str(home),
                *map(str, args),
            ],
            capture_output=True,
            text=True,
            cwd=tmp_path,
            timeout=20,
        )

    return SimpleNamespace(
        repo=repo,
        home=home,
        user_home=user_home,
        skills=skills,
        config=config,
        hooks=hooks,
        gemini_md=gemini_md,
        yt=yt,
        source=source,
        run=run,
    )


def fingerprint(path):
    return path.read_bytes(), path.stat().st_mtime_ns


def test_fresh_setup_and_idempotence(setup):
    untouched = [
        setup.home / "config/mcp_config.json",
        setup.home / "config/settings.json",
        setup.home / "config/config.json",
        setup.home / "antigravity-cli/auth.json",
    ]
    for path in untouched:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"leave me alone")
    before = [fingerprint(path) for path in untouched]
    result = setup.run()
    assert result.returncode == 0, result.stderr
    assert json.loads(setup.config.read_text(encoding="utf-8")) == {
        "entries": [{"path": str(setup.skills), "include_only": ["testing"]}]
    }
    expected_hook_script = (setup.repo / "scripts/damage-control-hook.mjs").resolve().as_posix()
    hooks_data = json.loads(setup.hooks.read_text(encoding="utf-8"))
    assert hooks_data["damage-control"]["PreToolUse"][0]["hooks"] == [
        {
            "type": "command",
            "command": f'node "{expected_hook_script}" --harness antigravity',
            "timeout": 15,
        }
    ]
    expected_include = f"@[T3 Code orchestration](~/checkout [test]/{RULE})\n"
    assert setup.gemini_md.read_bytes() == expected_include.encode()
    assert setup.yt.resolve(strict=True) == setup.source
    if os.name == "nt":
        assert setup.yt.lstat().st_reparse_tag == stat.IO_REPARSE_TAG_MOUNT_POINT
    else:
        assert setup.yt.is_symlink()
    tracked = [setup.config, setup.hooks, setup.gemini_md]
    configured = [fingerprint(path) for path in tracked]
    link = setup.yt.lstat()

    result = setup.run()
    assert result.returncode == 0, result.stderr
    assert [fingerprint(path) for path in tracked] == configured
    assert setup.yt.lstat().st_ino == link.st_ino
    assert setup.yt.lstat().st_mtime_ns == link.st_mtime_ns
    assert [fingerprint(path) for path in untouched] == before


def test_merges_only_managed_entry_and_preserves_instructions(setup, tmp_path):
    setup.config.parent.mkdir(parents=True)
    matching = str(setup.skills.parent / "skills") + os.sep + "."
    if os.name == "nt":
        matching = matching.swapcase().replace("\\", "/")
    other_entry = {"path": "user skills", "exclude": ["private-skill"]}
    original = {
        "inherits": [{"path": "../shared/skills.json"}],
        "future_key": {"keep": "unchanged"},
        "entries": [
            other_entry,
            {"path": matching, "include_only": ["testing"], "exclude": ["local"], "extra": True},
        ],
    }
    setup.config.write_text(json.dumps(original), encoding="utf-8")
    rules = b"# My existing instructions\r\n\r\nKeep all of this."
    setup.gemini_md.write_bytes(rules)
    allowlist = tmp_path / "override.json"
    allowlist.write_text('{"include_only": ["prompting", "testing"]}', encoding="utf-8")

    result = setup.run("--skills-config", allowlist)
    assert result.returncode == 0, result.stderr
    original["entries"][1]["path"] = str(setup.skills)
    original["entries"][1]["include_only"] = ["prompting", "testing"]
    assert json.loads(setup.config.read_text(encoding="utf-8")) == original
    assert setup.gemini_md.read_bytes() == (
        rules + f"\r\n\r\n@[T3 Code orchestration](~/checkout [test]/{RULE})\r\n".encode()
    )


@pytest.mark.parametrize("style", ["native", "portable", "default checkout"])
def test_existing_include_and_semantically_equal_config_are_not_rewritten(setup, style):
    setup.config.parent.mkdir(parents=True)
    compact = {"entries": [{"path": str(setup.skills), "include_only": ["testing"]}]}
    setup.config.write_text(json.dumps(compact), encoding="utf-8")
    include = {
        "native": str(setup.repo / RULE),
        "portable": f"~/checkout [test]/{RULE}",
        "default checkout": f"~/.dotfiles/{RULE}",
    }[style]
    setup.gemini_md.write_bytes(f"\ufeff# Header\r\n@[My own label]({include})".encode())
    before = [fingerprint(setup.config), fingerprint(setup.gemini_md)]

    result = setup.run()
    assert result.returncode == 0, result.stderr
    assert [fingerprint(setup.config), fingerprint(setup.gemini_md)] == before


@pytest.mark.parametrize("contents", [b"{invalid", b"[]", b'{"entries": "invalid"}', b'{"x": NaN}'])
def test_malformed_skills_config_is_not_overwritten(setup, contents):
    setup.config.parent.mkdir(parents=True)
    setup.config.write_bytes(contents)
    before = fingerprint(setup.config)
    result = setup.run()
    assert result.returncode != 0
    assert str(setup.config) in result.stderr
    assert fingerprint(setup.config) == before
    assert not setup.hooks.exists()
    assert not setup.gemini_md.exists()
    assert not setup.yt.exists()


def test_preserves_unrelated_hooks_and_rejects_malformed_hooks(setup):
    setup.hooks.parent.mkdir(parents=True, exist_ok=True)
    user_hook = {"PreToolUse": [{"matcher": "custom", "hooks": [{"command": "echo hi"}]}]}
    setup.hooks.write_text(json.dumps({"user-hook": user_hook}), encoding="utf-8")
    result = setup.run()
    assert result.returncode == 0, result.stderr
    hooks_data = json.loads(setup.hooks.read_text(encoding="utf-8"))
    assert hooks_data["user-hook"] == user_hook
    assert "damage-control" in hooks_data

    setup.hooks.write_bytes(b"{not-json")
    before = fingerprint(setup.hooks)
    result = setup.run()
    assert result.returncode != 0
    assert str(setup.hooks) in result.stderr
    assert fingerprint(setup.hooks) == before


def test_skips_missing_yt_source_and_uses_native_include_outside_home(setup, tmp_path, monkeypatch):
    setup.source.rename(setup.source.with_name("not-installed"))
    outside_home = tmp_path / "different home"
    monkeypatch.setenv("HOME", str(outside_home))
    monkeypatch.setenv("USERPROFILE", str(outside_home))
    result = setup.run()
    assert result.returncode == 0, result.stderr
    assert setup.config.is_file()
    expected_include = f"@[T3 Code orchestration]({setup.repo / RULE})\n"
    assert setup.gemini_md.read_bytes() == expected_include.encode()
    assert not os.path.lexists(setup.yt)


@pytest.mark.parametrize("directory", [True, False])
def test_preserves_real_local_yt_content(setup, directory):
    setup.yt.parent.mkdir(parents=True)
    if directory:
        setup.yt.mkdir()
    local = setup.yt / "SKILL.md" if directory else setup.yt
    local.write_bytes(b"local content")
    before = fingerprint(local)

    result = setup.run()
    assert result.returncode == 0, result.stderr
    assert "preserving local" in result.stderr
    assert fingerprint(local) == before
    assert setup.yt.resolve(strict=True) == setup.yt


@pytest.mark.parametrize("where", ["same checkout", "outside checkout", "broken"])
def test_changes_only_stale_links_owned_by_setup(setup, tmp_path, where):
    stale = (tmp_path if where == "outside checkout" else setup.repo) / "old yt"
    stale.mkdir()
    create_link = runpy.run_path(str(SCRIPT))["create_skill_link"]
    create_link(setup.yt, stale)
    if where == "broken":
        stale.rmdir()
    else:
        (stale / "SKILL.md").write_bytes(b"keep me")

    result = setup.run()
    assert result.returncode == 0, result.stderr
    expected = stale if where == "outside checkout" else setup.source
    assert setup.yt.resolve(strict=True) == expected
    if where == "outside checkout":
        assert "outside the checkout" in result.stderr
    if where != "broken":
        assert (stale / "SKILL.md").read_bytes() == b"keep me"


@pytest.mark.parametrize("name", ["missing-skill", "TESTING"])
def test_fails_before_writing_when_allowlist_references_missing_skill(setup, tmp_path, name):
    allowlist = tmp_path / "bad allowlist.json"
    allowlist.write_text(json.dumps({"include_only": [name]}), encoding="utf-8")
    result = setup.run("--skills-config", allowlist)
    assert result.returncode != 0
    assert name in result.stderr
    assert str(allowlist) in result.stderr
    assert not setup.home.exists()


def test_defaults_use_curated_skills_from_script_checkout(setup):
    result = subprocess.run(
        [sys.executable, str(SCRIPT)],
        capture_output=True,
        text=True,
        cwd=setup.home.parent,
        timeout=20,
    )
    assert result.returncode == 0, result.stderr
    config = setup.user_home / ".gemini/config/skills.json"
    assert json.loads(config.read_text(encoding="utf-8")) == {
        "entries": [
            {
                "path": str(ROOT / SKILLS_DIR),
                "include_only": [
                    "code-review",
                    "git-workflow",
                    "modern-web-guidance",
                    "prompting",
                    "repo-setup",
                    "skill-creation",
                    "testing",
                    "typescript",
                ],
            }
        ],
    }
