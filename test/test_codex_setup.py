"""Exercise Codex Damage Control hook setup with isolated CODEX_HOME directories."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/codex-setup.py"


def run_setup(codex_home: Path, repo_root: Path):
    return subprocess.run(
        [
            sys.executable,
            str(SCRIPT),
            "--codex-home",
            str(codex_home),
            "--repo-root",
            str(repo_root),
        ],
        capture_output=True,
        text=True,
        timeout=20,
    )


def fingerprint(path: Path):
    return path.read_bytes(), path.stat().st_mtime_ns


def test_fresh_setup_idempotence_and_no_config_toml_write(tmp_path):
    codex_home = tmp_path / "codex home"
    repo = tmp_path / "dotfiles checkout"
    hooks_path = codex_home / "hooks.json"

    result = run_setup(codex_home, repo)
    assert result.returncode == 0, result.stderr
    assert "/hooks" in result.stdout
    assert not (codex_home / "config.toml").exists()

    expected_script = (repo / "scripts/damage-control-hook.mjs").resolve().as_posix()
    data = json.loads(hooks_path.read_text(encoding="utf-8"))
    assert data == {
        "hooks": {
            "PreToolUse": [
                {
                    "matcher": "Bash|apply_patch",
                    "hooks": [
                        {
                            "type": "command",
                            "command": f'node "{expected_script}" --harness codex',
                            "onFailure": "block",
                            "timeout": 15,
                            "statusMessage": "Checking Damage Control policy",
                        }
                    ],
                }
            ]
        }
    }

    before = fingerprint(hooks_path)
    rerun = run_setup(codex_home, repo)
    assert rerun.returncode == 0, rerun.stderr
    assert fingerprint(hooks_path) == before


def test_replaces_existing_entry_and_preserves_unrelated_hooks(tmp_path):
    codex_home = tmp_path / "codex"
    codex_home.mkdir()
    hooks_path = codex_home / "hooks.json"
    other_group = {"matcher": "mcp_.*", "hooks": [{"type": "command", "command": "echo other"}]}
    stop_group = [{"hooks": [{"type": "command", "command": "echo stop"}]}]
    hooks_path.write_text(
        json.dumps(
            {
                "hooks": {
                    "PreToolUse": [
                        other_group,
                        {
                            "matcher": "Bash",
                            "hooks": [
                                {
                                    "type": "command",
                                    "command": (
                                        'node "/old/path/scripts/damage-control-hook.mjs"'
                                        " --harness codex"
                                    ),
                                }
                            ],
                        },
                        {
                            "matcher": "Bash|apply_patch",
                            "hooks": [
                                {
                                    "type": "command",
                                    "command": (
                                        'node "/dup/scripts/damage-control-hook.mjs"'
                                        " --harness codex"
                                    ),
                                }
                            ],
                        },
                    ],
                    "Stop": stop_group,
                }
            }
        ),
        encoding="utf-8",
    )

    repo = tmp_path / "new checkout"
    result = run_setup(codex_home, repo)
    assert result.returncode == 0, result.stderr
    data = json.loads(hooks_path.read_text(encoding="utf-8"))
    assert data["hooks"]["Stop"] == stop_group
    pre_tool_use = data["hooks"]["PreToolUse"]
    assert len(pre_tool_use) == 2
    assert pre_tool_use[0] == other_group
    expected_script = (repo / "scripts/damage-control-hook.mjs").resolve().as_posix()
    assert pre_tool_use[1]["hooks"][0]["command"] == f'node "{expected_script}" --harness codex'
    assert pre_tool_use[1]["hooks"][0]["onFailure"] == "block"


@pytest.mark.parametrize(
    "content",
    [
        b"{invalid",
        b"[]",
        b'{"hooks": []}',
        b'{"hooks": {"PreToolUse": {}}}',
        b'{"x": NaN}',
    ],
)
def test_malformed_hooks_json_is_not_overwritten(tmp_path, content):
    codex_home = tmp_path / "codex"
    codex_home.mkdir()
    hooks_path = codex_home / "hooks.json"
    hooks_path.write_bytes(content)
    before = fingerprint(hooks_path)

    result = run_setup(codex_home, tmp_path / "repo")
    assert result.returncode != 0
    assert str(hooks_path) in result.stderr
    assert fingerprint(hooks_path) == before
