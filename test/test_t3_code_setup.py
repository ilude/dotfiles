"""T3 runtime state stays local while setup merges portable preferences and Pi."""

import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
PREFERENCES = ROOT / "config/t3-code"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="node unavailable")


@pytest.fixture
def t3_setup(tmp_path):
    home = tmp_path / "T3 home with spaces"
    settings = home / "userdata/settings.json"
    settings.parent.mkdir(parents=True)
    binary = tmp_path / "Pi shim with spaces.cmd"
    binary.write_text("fixture, not executed")

    def run(secrets_file=None):
        return subprocess.run(
            [
                NODE,
                str(ROOT / "scripts/t3-code-setup.mjs"),
                "--base-dir",
                str(home),
                "--pi-binary",
                str(binary),
                "--secrets-file",
                str(secrets_file or tmp_path / "missing secrets.env"),
            ],
            capture_output=True,
            text=True,
            timeout=15,
        )

    return settings, binary, run


def test_default_setup_creates_a_repeatable_repo_owned_adapter(tmp_path):
    home = tmp_path / "T3 home with spaces"
    command = [
        NODE,
        str(ROOT / "scripts/t3-code-setup.mjs"),
        "--base-dir",
        str(home),
        "--secrets-file",
        str(tmp_path / "missing.env"),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=15)
    assert result.returncode == 0, result.stdout + result.stderr
    settings = json.loads((home / "userdata/settings.json").read_text())
    launcher = Path(settings["providerInstances"]["pi"]["config"]["binaryPath"])
    assert launcher.parent == home / "bin"
    assert launcher.name in ("t3-pi", "t3-pi.cmd")
    content = launcher.read_text()
    assert str(ROOT / "scripts/t3-pi.mjs") in content
    assert "pnpm" not in str(launcher).lower()
    assert "global/v" not in content
    before = launcher.read_bytes(), launcher.stat().st_mtime_ns
    result = subprocess.run(command, capture_output=True, text=True, timeout=15)
    assert result.returncode == 0, result.stdout + result.stderr
    assert (launcher.read_bytes(), launcher.stat().st_mtime_ns) == before


def test_creates_native_default_pi_configuration_and_is_repeatable(t3_setup):
    settings, binary, run = t3_setup
    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    content = settings.read_text()
    parsed = json.loads(content)
    pi = parsed["providerInstances"]["pi"]
    assert pi["enabled"] is True
    assert pi["config"]["binaryPath"] == str(binary)
    environment = {entry["name"]: entry["value"] for entry in pi["environment"]}
    assert Path(environment["PI_CODING_AGENT_DIR"]) == ROOT / "pi/profiles/default"
    assert environment["HERDR_ENV"] == "0"
    portable = json.loads((PREFERENCES / "settings.json").read_text())
    assert parsed["defaultModelSelection"] == portable["defaultModelSelection"]
    assert "defaultRuntimeMode" not in parsed
    assert "authentication" in result.stdout.lower()
    before = settings.stat().st_mtime_ns
    assert run().returncode == 0
    assert settings.read_text() == content
    assert settings.stat().st_mtime_ns == before


def test_preserves_user_settings_other_providers_and_secret_references(t3_setup):
    settings, _, run = t3_setup
    original = {
        "idleCompaction": "off",
        "unknownFutureSetting": {"keep": True},
        "projectSettingsOverrides": {"local-project": {"defaultAutoPull": False}},
        "defaultRuntimeMode": "approval-required",
        "defaultModelSelection": {"instanceId": "claudeAgent", "model": "user-model"},
        "providerInstances": {
            "claudeAgent": {"driver": "claudeAgent", "enabled": False},
            "pi": {
                "driver": "pi",
                "displayName": "My Pi",
                "accentColor": "#123456",
                "config": {"launchArgs": "--thinking low", "binaryPath": "old"},
                "environment": [
                    {"name": "PI_CODING_AGENT_DIR", "value": "old", "sensitive": False},
                    {"name": "HERDR_ENV", "value": "1", "sensitive": False},
                    {"name": "API_KEY", "value": "", "sensitive": True, "secret": {"id": "keep"}},
                ],
            },
        },
    }
    settings.write_text(json.dumps(original))
    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    parsed = json.loads(settings.read_text())
    for key in ("unknownFutureSetting", "projectSettingsOverrides", "defaultRuntimeMode"):
        assert parsed[key] == original[key]
    portable = json.loads((PREFERENCES / "settings.json").read_text())
    for key, value in portable.items():
        assert parsed[key] == value
    assert (
        parsed["providerInstances"]["claudeAgent"] == original["providerInstances"]["claudeAgent"]
    )
    pi = parsed["providerInstances"]["pi"]
    assert pi["displayName"] == "My Pi"
    assert pi["accentColor"] == "#123456"
    assert pi["config"]["launchArgs"] == "--thinking low"
    assert pi["environment"][0] == original["providerInstances"]["pi"]["environment"][2]
    assert len(pi["environment"]) == 3


def test_wires_selected_dolos_private_values_without_logging_them(t3_setup, tmp_path):
    settings, _, run = t3_setup
    secrets_file = tmp_path / "private secrets.env"
    names = (
        "BITWARDEN_ACCESS_KEY",
        "BITWARDEN_API_SERVER",
        "BITWARDEN_IDENTITY_SERVER",
        "BITWARDEN_ORG_ID",
        "ONCLAVE_BWS_PROJECT_ID",
    )
    values = {
        name: f"fixture-value-{index} with spaces $NOT_EXPANDED" for index, name in enumerate(names)
    }
    secrets_file.write_text(
        "# Dolos-managed local source\n"
        + "\n".join(f'export {name}="{value}"' for name, value in values.items())
        + '\nexport UNRELATED_PRIVATE_VALUE="not-for-t3"\n'
    )
    settings.write_text(
        json.dumps(
            {
                "providerInstances": {
                    "pi": {
                        "environment": [
                            {
                                "name": names[0],
                                "value": "",
                                "sensitive": True,
                                "valueRedacted": True,
                            },
                            {
                                "name": names[4],
                                "value": "",
                                "secret": {"provider": "old", "reference": "old"},
                            },
                            {"name": "KEEP_LOCAL", "value": "keep", "sensitive": False},
                        ]
                    }
                }
            }
        )
    )
    result = run(secrets_file)
    assert result.returncode == 0, result.stdout + result.stderr
    entries = json.loads(settings.read_text())["providerInstances"]["pi"]["environment"]
    for name, value in values.items():
        assert [entry for entry in entries if entry["name"] == name] == [
            {"name": name, "value": value, "sensitive": True}
        ]
        assert value not in result.stdout + result.stderr
    assert any(entry["name"] == "KEEP_LOCAL" for entry in entries)
    assert not any(entry["name"] == "UNRELATED_PRIVATE_VALUE" for entry in entries)
    before = settings.read_bytes(), settings.stat().st_mtime_ns
    assert run(secrets_file).returncode == 0
    assert (settings.read_bytes(), settings.stat().st_mtime_ns) == before


@pytest.mark.parametrize("source_exists", [False, True])
def test_missing_or_empty_private_values_preserve_existing_entries(
    t3_setup, tmp_path, source_exists
):
    settings, _, run = t3_setup
    secrets_file = tmp_path / "optional secrets.env"
    if source_exists:
        secrets_file.write_text(
            'export BITWARDEN_ACCESS_KEY=""\nexport ONCLAVE_BWS_PROJECT_ID=" "\n'
        )
    original = [
        {"name": "BITWARDEN_ACCESS_KEY", "value": "", "sensitive": True, "valueRedacted": True},
        {"name": "ONCLAVE_BWS_PROJECT_ID", "value": "local-project", "sensitive": False},
    ]
    settings.write_text(json.dumps({"providerInstances": {"pi": {"environment": original}}}))
    result = run(secrets_file)
    assert result.returncode == 0, result.stdout + result.stderr
    entries = json.loads(settings.read_text())["providerInstances"]["pi"]["environment"]
    assert entries[:2] == original
    assert len(entries) == 4
    assert "Existing entries are preserved" in result.stderr


@pytest.mark.parametrize("wrapped_client", [False, True])
def test_merges_client_preferences_and_keybindings_preserving_local_state(t3_setup, wrapped_client):
    settings, _, run = t3_setup
    client_path = settings.with_name("client-settings.json")
    bindings_path = settings.with_name("keybindings.json")
    local = {
        "chatWidth": "comfortable",
        "browserProfiles": [{"id": "local-browser", "name": "Keep"}],
        "browserDefaultProfileId": "local-browser",
        "voiceMicrophone": "local-device",
        "onboardingCompletedAt": "local-timestamp",
        "sidebarProjectGroupingOverrides": {"local-project": "none"},
        "unknownFutureSetting": True,
    }
    document = {"settings": local, "metadata": "keep"} if wrapped_client else local
    client_path.write_text(json.dumps(document))
    portable_bindings = json.loads((PREFERENCES / "keybindings.json").read_text())
    managed = portable_bindings[0]
    conflict = {**managed, "command": "local-old-command"}
    local_binding = {"key": "mod+alt+f12", "command": "chat.new"}
    different_context = {**managed, "when": "localContext", "command": "chat.new"}
    bindings_path.write_text(json.dumps([conflict, local_binding, different_context]))

    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    applied_document = json.loads(client_path.read_text())
    if wrapped_client:
        assert applied_document["metadata"] == "keep"
    client = applied_document["settings"] if wrapped_client else applied_document
    portable_client = json.loads((PREFERENCES / "client-settings.json").read_text())
    assert client == {**local, **portable_client}
    bindings = json.loads(bindings_path.read_text())
    assert bindings == [local_binding, different_context, *portable_bindings]
    paths = [settings, client_path, bindings_path]
    before = [(path.read_bytes(), path.stat().st_mtime_ns) for path in paths]
    assert run().returncode == 0
    assert [(path.read_bytes(), path.stat().st_mtime_ns) for path in paths] == before


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("client-settings.json", "not JSON"),
        ("client-settings.json", "[]"),
        ("client-settings.json", '{"settings": []}'),
        ("keybindings.json", "{}"),
        ("keybindings.json", '[{"key": "mod+x", "command": 42}]'),
    ],
)
def test_invalid_client_configuration_leaves_all_files_unchanged(t3_setup, name, content):
    settings, _, run = t3_setup
    settings.write_text('{"unknownFutureSetting": true}')
    invalid = settings.with_name(name)
    invalid.write_text(content)
    assert run().returncode != 0
    assert settings.read_text() == '{"unknownFutureSetting": true}'
    assert invalid.read_text() == content


@pytest.mark.parametrize(
    "content",
    [
        "not JSON",
        "[]",
        '{"providerInstances": []}',
        '{"providerInstances": {"pi": {"driver": "codex"}}}',
        '{"providerInstances": {"pi": {"environment": "invalid"}}}',
    ],
)
def test_invalid_settings_are_not_overwritten(t3_setup, content):
    settings, _, run = t3_setup
    settings.write_text(content)
    assert run().returncode != 0
    assert settings.read_text() == content


def test_non_antigravity_home_creates_no_antigravity_directory(t3_setup):
    settings, _, run = t3_setup
    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    assert not (settings.parent / "providers/antigravity").exists()


def test_syncs_antigravity_profile_hooks_preserving_unrelated_entries(t3_setup):
    settings, _, run = t3_setup
    instance_id = "antigravity"
    key = hashlib.sha256(instance_id.encode()).hexdigest()
    hooks_path = settings.parent / "providers/antigravity" / key / "config/hooks.json"
    hooks_path.parent.mkdir(parents=True)
    user_hook = {"PreToolUse": [{"matcher": "custom", "hooks": [{"command": "echo keep"}]}]}
    hooks_path.write_text(json.dumps({"user-hook": user_hook}))
    settings.write_text(
        json.dumps({"providerInstances": {instance_id: {"driver": "antigravity", "enabled": True}}})
    )

    result = run()
    assert result.returncode == 0, result.stdout + result.stderr
    data = json.loads(hooks_path.read_text())
    assert data["user-hook"] == user_hook
    expected_script = (ROOT / "scripts/damage-control-hook.mjs").resolve().as_posix()
    assert data["damage-control"]["PreToolUse"][0]["hooks"] == [
        {
            "type": "command",
            "command": f'node "{expected_script}" --harness antigravity',
            "timeout": 15,
        }
    ]
    before = hooks_path.read_bytes(), hooks_path.stat().st_mtime_ns
    assert run().returncode == 0
    assert (hooks_path.read_bytes(), hooks_path.stat().st_mtime_ns) == before


def test_malformed_antigravity_hooks_aborts_before_writing_settings(t3_setup):
    settings, _, run = t3_setup
    instance_id = "antigravity"
    key = hashlib.sha256(instance_id.encode()).hexdigest()
    hooks_path = settings.parent / "providers/antigravity" / key / "config/hooks.json"
    hooks_path.parent.mkdir(parents=True)
    hooks_path.write_text("{invalid")
    original_settings = json.dumps(
        {"providerInstances": {instance_id: {"driver": "antigravity", "enabled": True}}}
    )
    settings.write_text(original_settings)

    result = run()
    assert result.returncode != 0
    assert settings.read_text() == original_settings
    assert hooks_path.read_text() == "{invalid"
