"""Tests for scripts/codex-setup.py."""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/codex-setup.py"


def run_setup(codex_home: Path):
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--codex-home", str(codex_home), "--repo-root", str(ROOT)],
        capture_output=True,
        text=True,
        check=True,
    )


def ours(group):
    return [h for h in group["hooks"] if "damage-control-hook.mjs" in h["command"]]


def test_fresh_setup_is_idempotent_and_leaves_trust_alone(tmp_path):
    first = run_setup(tmp_path)
    hooks = json.loads((tmp_path / "hooks.json").read_text(encoding="utf-8"))["hooks"]["PreToolUse"]
    assert [g["matcher"] for g in hooks] == ["Bash|apply_patch"]
    assert ours(hooks[0])[0]["onFailure"] == "block"
    trust_instruction = "Review and trust it once with /hooks in Codex; untrusted hooks do not run."
    assert trust_instruction in first.stdout

    second = run_setup(tmp_path)
    assert "unchanged" in second.stdout
    assert trust_instruction not in second.stdout
    assert not (tmp_path / "config.toml").exists()


def test_replaces_only_its_own_handler(tmp_path):
    sibling = {"type": "command", "command": "echo audit"}
    stale = {
        "type": "command",
        "command": 'node "/old/scripts/damage-control-hook.mjs" --harness codex',
    }
    other = {"matcher": "custom", "hooks": [{"command": "echo other"}]}
    (tmp_path / "hooks.json").write_text(
        json.dumps(
            {
                "hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [sibling, stale]}, other]},
                "extra": True,
            }
        ),
        encoding="utf-8",
    )

    run_setup(tmp_path)
    config = json.loads((tmp_path / "hooks.json").read_text(encoding="utf-8"))
    groups = config["hooks"]["PreToolUse"]
    assert config["extra"] is True
    assert groups[0] == {"matcher": "Bash", "hooks": [sibling]}
    assert groups[1] == other
    assert len([h for g in groups for h in ours(g)]) == 1
    assert "/old/" not in json.dumps(groups)
