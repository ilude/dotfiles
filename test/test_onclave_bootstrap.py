"""Contracts for restoring the Onclave private bootstrap configuration."""

import importlib.util
from pathlib import Path
from types import SimpleNamespace

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "onclave-bootstrap.py"
SPEC = importlib.util.spec_from_file_location("onclave_bootstrap", SCRIPT)
assert SPEC is not None and SPEC.loader is not None
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def test_parse_exported_env_supports_shell_exports(tmp_path: Path) -> None:
    secrets = tmp_path / "secrets.env"
    secrets.write_text(
        "# private values\nexport BITWARDEN_ACCESS_KEY='token-value'\nPLAIN=value\n",
        encoding="utf-8",
    )

    assert MODULE.parse_exported_env(secrets) == {
        "BITWARDEN_ACCESS_KEY": "token-value",
        "PLAIN": "value",
    }


@pytest.mark.parametrize(
    ("output", "expected"),
    [
        ("go version go1.26.0 linux/amd64\n", (1, 26)),
        ("go version go1.27.3 darwin/arm64\n", (1, 27)),
        ("unexpected output\n", None),
    ],
)
def test_go_version_parses_supported_output(
    output: str, expected: tuple[int, int] | None, monkeypatch
) -> None:
    monkeypatch.setattr(
        MODULE.subprocess,
        "run",
        lambda *_args, **_kwargs: SimpleNamespace(returncode=0, stdout=output),
    )

    assert MODULE.go_version("go") == expected


@pytest.mark.parametrize(("system", "name"), [("Windows", "dolos.exe"), ("Linux", "dolos")])
def test_install_dolos_command_creates_shared_command_and_refreshes_it(
    tmp_path: Path, monkeypatch, system: str, name: str
) -> None:
    repo = tmp_path / "repo"
    home = tmp_path / "home"
    source = repo / "bin" / name
    source.parent.mkdir(parents=True)
    source.write_bytes(b"current dolos")
    target = home / ".local" / "bin" / name
    target.parent.mkdir(parents=True)
    target.write_bytes(b"stale dolos")
    monkeypatch.setattr(MODULE.platform, "system", lambda: system)
    monkeypatch.setattr(
        MODULE.subprocess, "run", lambda *_a, **_kw: SimpleNamespace(stdout="--if-plain-changed")
    )

    installed = MODULE.install_dolos_command(repo, home)

    assert installed == target
    assert installed.read_bytes() == b"current dolos"
    if system == "Windows":
        assert not installed.is_symlink()
    else:
        assert installed.is_symlink()
        assert installed.resolve() == source.resolve()


@pytest.mark.parametrize("stale", [False, True], ids=["missing", "legacy-status"])
def test_install_dolos_command_builds_missing_or_legacy_repository_binary(
    tmp_path: Path, monkeypatch, stale: bool
) -> None:
    repo = tmp_path / "repo"
    home = tmp_path / "home"
    monkeypatch.setattr(MODULE.platform, "system", lambda: "Linux")
    if stale:
        (repo / "bin").mkdir(parents=True)
        (repo / "bin/dolos").write_bytes(b"legacy")
        monkeypatch.setattr(
            MODULE.subprocess, "run", lambda *_a, **_kw: SimpleNamespace(stdout="pack private")
        )

    def fake_build(_repo: Path, target: Path) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"built dolos")

    monkeypatch.setattr(MODULE, "build_dolos", fake_build)

    installed = MODULE.install_dolos_command(repo, home)

    assert installed.read_bytes() == b"built dolos"
    assert installed.resolve() == repo / "bin" / "dolos"


def test_build_dolos_uses_docker_directly_for_old_go(tmp_path: Path, monkeypatch) -> None:
    calls: list[list[str]] = []

    def fake_run(command, **_kwargs):
        calls.append(command)
        return MODULE.subprocess.CompletedProcess(command, 0, stdout="cid\n")

    monkeypatch.setattr(MODULE, "find_go", lambda: "/usr/bin/go")
    monkeypatch.setattr(MODULE, "go_version", lambda _go: (1, 25))
    monkeypatch.setattr(
        MODULE.shutil, "which", lambda command: "/usr/bin/docker" if command == "docker" else None
    )
    monkeypatch.setattr(MODULE.platform, "system", lambda: "Darwin")
    monkeypatch.setattr(MODULE.platform, "machine", lambda: "arm64")
    monkeypatch.setattr(MODULE.subprocess, "run", fake_run)

    target = tmp_path / "bin" / "dolos"
    MODULE.build_dolos(tmp_path, target)

    assert calls == [
        ["/usr/bin/docker", "info"],
        ["/usr/bin/docker", "build", "-t", "dolos-build", str(tmp_path / "tools" / "dolos")],
        ["/usr/bin/docker", "create", "dolos-build"],
        ["/usr/bin/docker", "cp", "cid:/out/dolos-darwin-arm64", str(target)],
        ["/usr/bin/docker", "rm", "-f", "cid"],
    ]


def test_build_dolos_rejects_old_go_without_docker(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(MODULE, "find_go", lambda: "/usr/bin/go")
    monkeypatch.setattr(MODULE, "go_version", lambda _go: (1, 25))
    monkeypatch.setattr(MODULE.shutil, "which", lambda _command: None)

    with pytest.raises(MODULE.BootstrapError, match="Go 1.26 or newer"):
        MODULE.build_dolos(tmp_path, tmp_path / "bin" / "dolos")


def test_restore_private_uses_personal_identity_and_dolos(tmp_path: Path, monkeypatch) -> None:
    repo = tmp_path / "repo"
    home = tmp_path / "home"
    archive = repo / ".dolos" / "artifacts" / "private.tar.gz.age"
    identity = home / ".ssh" / "id_ed25519-personal"
    archive.parent.mkdir(parents=True)
    archive.write_bytes(b"encrypted")
    identity.parent.mkdir(parents=True)
    identity.write_text("identity", encoding="utf-8")
    calls: list[tuple[Path, Path, Path]] = []

    def fake_build(_repo: Path, target: Path) -> None:
        target.parent.mkdir(parents=True)
        target.write_text("dolos", encoding="utf-8")

    def fake_unpack(dolos: Path, root: Path, selected_identity: Path) -> None:
        calls.append((dolos, root, selected_identity))
        secrets = root / "private" / "secrets.env"
        secrets.parent.mkdir()
        secrets.write_text(
            "BITWARDEN_ACCESS_KEY=token\n"
            "BITWARDEN_API_SERVER=https://vault.example.internal/api\n"
            "ONCLAVE_BWS_PROJECT_ID=3b241101-e2bb-4255-8caf-4136c566a962\n",
            encoding="utf-8",
        )

    monkeypatch.setattr(MODULE, "build_dolos", fake_build)
    monkeypatch.setattr(MODULE, "run_unpack", fake_unpack)

    restored = MODULE.restore_private(repo, home, {})

    assert restored == repo / "private" / "secrets.env"
    assert calls == [(MODULE.dolos_target(repo), repo, identity)]


def test_restore_private_refuses_existing_incomplete_private_dir(tmp_path: Path) -> None:
    repo = tmp_path / "repo"
    (repo / "private").mkdir(parents=True)

    with pytest.raises(MODULE.BootstrapError, match="refusing to overwrite"):
        MODULE.restore_private(repo, tmp_path / "home", {})


def test_validate_secrets_requires_bitwarden_bootstrap_values(tmp_path: Path) -> None:
    secrets = tmp_path / "secrets.env"
    secrets.write_text("UNRELATED=value\n", encoding="utf-8")

    with pytest.raises(MODULE.BootstrapError, match="BITWARDEN_ACCESS_KEY"):
        MODULE.validate_secrets(secrets)


def test_validate_secrets_rejects_invalid_bws_project_id(tmp_path: Path) -> None:
    secrets = tmp_path / "secrets.env"
    secrets.write_text(
        "BITWARDEN_ACCESS_KEY=token\n"
        "BITWARDEN_API_SERVER=https://vault.example.internal/api\n"
        "ONCLAVE_BWS_PROJECT_ID=not-a-project-id\n",
        encoding="utf-8",
    )

    with pytest.raises(MODULE.BootstrapError, match="invalid ONCLAVE_BWS_PROJECT_ID"):
        MODULE.validate_secrets(secrets)


def test_validate_secrets_accepts_bws_bootstrap_values(tmp_path: Path) -> None:
    secrets = tmp_path / "secrets.env"
    secrets.write_text(
        "BITWARDEN_ACCESS_KEY=token\n"
        "BITWARDEN_API_SERVER=https://vault.example.internal/api\n"
        "ONCLAVE_BWS_PROJECT_ID=3b241101-e2bb-4255-8caf-4136c566a962\n",
        encoding="utf-8",
    )

    MODULE.validate_secrets(secrets)


def test_validate_secrets_rejects_insecure_bws_api_server(tmp_path: Path) -> None:
    secrets = tmp_path / "secrets.env"
    secrets.write_text(
        "BITWARDEN_ACCESS_KEY=token\n"
        "BITWARDEN_API_SERVER=http://vault.example.internal/api\n"
        "ONCLAVE_BWS_PROJECT_ID=3b241101-e2bb-4255-8caf-4136c566a962\n",
        encoding="utf-8",
    )

    with pytest.raises(MODULE.BootstrapError, match="invalid BITWARDEN_API_SERVER"):
        MODULE.validate_secrets(secrets)
