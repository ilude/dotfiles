# Dotfiles

Dotfiles for macOS, Linux, Windows (PowerShell, Git Bash/MSYS2), and WSL.
Dotbot manages symlinks, the shell setup shares a zsh configuration, and Git
selects identities by directory and remote URL. Start with [AGENTS.md](AGENTS.md)
for repository rules.

## Prerequisites

**macOS / Linux / Git Bash / WSL:**
- git
- curl
- python3 (for running tests)

**Windows:**
- [winget](https://learn.microsoft.com/en-us/windows/package-manager/winget/) (included with Windows 11; [install on Windows 10](https://github.com/microsoft/winget-cli))

## Installation

Before cloning recursively, configure a local `forgejo` SSH alias with your
[authorized personal key](#git-identity-system). Keep the service address in
local SSH configuration. The private submodules are `git@forgejo:mike/onclave.git`,
`git@forgejo:mike/hatchery.git`, `git@forgejo:mike/story-workshop.git`, and
`git@forgejo:mike/research-vault.git`. Onclave tracks `feature/v2-broker-core`;
its other historical branches remain in the unarchived GitHub repository.
Clone and install do not initialize retired `modules/homelab-infra/`.

> Back up existing configuration, including `~/.claude/`, before installing.
> Dotbot uses `force: true` and can replace files at link targets.

### macOS / Linux / Git Bash / MSYS2

```bash
git clone --recursive https://github.com/ilude/dotfiles.git ~/.dotfiles
~/.dotfiles/install
```

The installer does not prompt for elevation. On Linux, package setup requires
root or non-interactive `sudo -n` access and stops if neither is available.

Interactive zsh and PowerShell expose `pi`; it selects the default profile unless
passed `--profile <name>`. Both installers configure only default with
`bash scripts/pi-default-setup` and check runtime loading and launch configuration
offline. Verify subscription access with `/login` and an authenticated request.
See [Pi setup](pi/profiles/default/docs/setup.md).

### Windows PowerShell

```powershell
git clone --recursive https://github.com/ilude/dotfiles.git $HOME\.dotfiles
~\.dotfiles\install.ps1                # Ensure core packages and update installed apps/tools
~\.dotfiles\install.ps1 -Work          # + AWS, Terraform, Helm, etc.
~\.dotfiles\install.ps1 -ITAdmin       # + AD, Graph, Exchange modules
~\.dotfiles\install.ps1 -NoElevate     # Skip elevation (Developer Mode)
~\.dotfiles\install.ps1 -SkipPackages  # Configuration only, no application/tool updates
~\.dotfiles\install.ps1 -ListPackages  # Show available packages
```

Edit `winget/configuration/{core,work,dev}.dsc.yaml` to change the WinGet DSC
package lists. `install.ps1` runs `winget configure` for each selected group.
Keep `id: <id>  # <Display Name>` (two spaces before `#`) for `-ListPackages`.

Normal runs then execute `winget upgrade --all --include-unknown`, including apps
outside the lists and previously installed work/dev tools without those flags.
WinGet pins still apply; unknown versions may be offered again. `-ForcePackages`
is accepted for compatibility; `.dotfiles.lock` no longer blocks maintenance.

Managed pnpm globals, PowerShell modules, Python hook dependencies, and uv tools
update through their own managers, without bulk-upgrading user pnpm/uv packages.
Pi and Herdr keep their latest-stable install paths and source fallbacks. Existing
supply-chain settings, frozen dependency installs, and pins such as
`lizard==1.21.3` and the checksum-pinned BWS release still apply.

An existing MSYS2 installation is excluded from the WinGet bootstrap configuration.
The installer adds a blocking WinGet pin for `MSYS2.MSYS2` when no pin already exists,
without replacing user pins, and updates MSYS2 through separate `pacman -Syu`
passes before ensuring zsh is installed. Close MSYS2/Git Bash terminals before
running maintenance; if a runtime update fails, close them and rerun the installer.

`-SkipPackages` skips application and tool updates (including global Pi), as well
as WSL setup and its package installation. Dotfiles configuration and repository
runtime dependency setup still run. WSL setup does not bulk-upgrade WSL apps.

See the transcript for package diagnostics and the summary for updates, current
versions, skips, failures, and reboot requirements. Exit codes: `0` success,
`1` failure, `2` failed or cancelled elevation, `3010` success pending reboot.
Elevated runs propagate the child exit code. The installer does not reboot.

### Google Antigravity and `agy`

The desktop app and the terminal CLI are separate packages. Normal package setup
installs both where a desktop is available:

| Platform | Package setup |
| --- | --- |
| Windows | `install.ps1` installs both with WinGet. No `-Dev` flag is needed. `-SkipPackages` skips both. |
| macOS | `./install` uses Homebrew and `Brewfile` for both casks. Homebrew must already be installed; the desktop app requires macOS 13 or later. |
| Linux (x86-64 and ARM64) | `./install` installs `agy` into `~/.local/bin` and adds the AppImage to the application menu on graphical systems that meet [Google's Linux requirements](https://antigravity.google/download). Headless setup installs only the CLI. |
| Ubuntu WSL | Windows package setup installs the native Linux CLI in Ubuntu, with the desktop app on the Windows host. From WSL directly, use `./wsl/install --packages` to install the Linux CLI. |

To check your terminal installation, open a fresh terminal and run
`agy --version`. Run `agy` to sign in if prompted, or open **Google Antigravity**
from your application menu to use the desktop app. Setup does not sign in for
you. See [Google's authentication guide](https://antigravity.google/docs/install)
for supported personal and work sign-in options.

The Windows, macOS/Linux, and WSL installers also run
[`antigravity-setup.py`](scripts/antigravity-setup.py) to configure the current
user's `~/.gemini`, even when package installation is skipped. This adds the
[curated Pi skills](config/antigravity/pi-skills.json), the T3 orchestrator rule
include, and the Onclave `yt` skill when present, without changing authentication,
MCP settings, or T3-managed profiles.

**Which client?** Use `agy` for terminal work. Run `agy models` to see that
account's model IDs and `agy usage --json` for its quota. Use T3's
[Antigravity ACP provider](modules/t3code/docs/user/providers-antigravity.md)
for a T3 thread with approvals, history, and file diffs. It has its own sign-in,
model picker, and **Usage > Limits** view. Don't assume the two clients share
model IDs, credentials, or quota. Use [Pi](pi/profiles/default/docs/subagents.md)
for named roles with fixed tool permissions or when you need to control their
child sessions.

### Research vault

The private [`docs/research/obsidian-vault/`](docs/research/obsidian-vault/README.md)
submodule keeps the existing vault path, links, and research output paths. It is
separate from Onclave's content-ingestion and search service. Recursive clones
include it; initialize it in an existing checkout after pulling the migration:

```sh
git submodule update --init -- docs/research/obsidian-vault
```

Read the vault's `AGENTS.md` and topic instructions before writing notes. Commit
notes in the vault before updating its gitlink in dotfiles; when publishing, push
the vault first. See the vault's [repository workflow](docs/research/obsidian-vault/README.md#repository-workflow).

### Forgejo CLI (`fj`)

For the configured Forgejo URL, use this read-only BWS lookup from the dotfiles
root rather than searching infrastructure source files:

```sh
uv run python scripts/bws-lookup.py forgejo_root_url
```

It uses the ignored workstation locator at `config/bws/settings.local.json` and
the existing BWS access environment, prints only that field, and starts no tooling
container. See [workstation BWS setup](config/bws/README.md).

Normal installation includes `fj` from the
[`forgejo-cli` project](https://codeberg.org/forgejo-contrib/forgejo-cli):

- macOS uses the `forgejo-cli` Homebrew formula in `Brewfile`.
- Windows x86-64 and GNU/Linux x86-64/ARM64 use upstream release binaries,
  installed into `~/.local/bin` by `scripts/install-forgejo-cli.py`.
- WSL package setup uses the same Linux installer. Windows `-SkipPackages`
  skips the download/update stage.

There is currently no WinGet package for this CLI. The helper checks the latest
stable upstream release, skips an equal or newer installed version, and verifies
`fj version` before replacing its managed binary. It does not configure a host
or authenticate. To install/update it independently on Windows/Linux:

```sh
python scripts/install-forgejo-cli.py
fj version
fj auth add-token --host https://forgejo.example.com
```

For a self-hosted instance, first reuse an existing suitably scoped token from
its authorized credential store. Create one under
`https://forgejo.example.com/user/settings/applications` only if no suitable
stored token is available. Supply it on stdin to `add-token` (`add-key` is an
alias). Browser-based `fj auth login` supports
only selected hosts, not arbitrary self-hosted instances. Use your actual Forgejo
URL; do not put tokens in command arguments or shell history. Tokens and
machine-specific host configuration stay outside the repository. Windows ARM64 has no upstream
release binary in the researched release (v0.7.0). Its Linux x86-64 binary requires
glibc 2.39 (as provided by Ubuntu 24.04); older distributions need a compatible
distro package or source build rather than this release binary.

### Herdr desktop configuration

On Windows, normal package installation runs the [official desktop installer](https://releases.herdr.dev/app/install.ps1).
It selects the latest Windows x64 release from `https://releases.herdr.dev/app/latest.json`,
verifies the download checksum, installs into `%LOCALAPPDATA%\Programs\herdr-app`,
and adds `herdr-app` to the user PATH and Herdr to the Start menu. It also installs
`herdr-core` if missing. Rerunning setup updates the app without closing an open
window; quit and reopen it to use the new binary. The app also supports automatic
updates. Windows `-SkipPackages` skips this download. Desktop installation on other
platforms is not added by this Windows setup change.

`~/.config/herdr-app/` links to [`config/herdr-app/`](config/herdr-app/) on
Windows, macOS, Linux and WSL. Settings, keybindings, themes and personal layouts
and mods belong there. Herdr's generated support files, shipped layouts/mods and
local runtime state stay Git-ignored. Clone shipped layouts or mods before editing
them because Herdr replaces its own copies on startup.

This is separate from the existing Herdr TUI configuration in `config/herdr/`;
its configuration and workflows remain unchanged.

### T3 Code alongside Herdr

Normal installation adds the T3 desktop app on Windows/macOS and the CLI on
supported platforms, without changing Herdr. Windows uses the latest published
GitHub nightly from `pingdotgg/t3code`, not WinGet stable, and does not uninstall
existing stable builds. The separate CLI uses the official stable installer.
Windows `-SkipPackages` skips downloads but still configures T3.

To configure an existing installation without running the full installer:

```sh
node scripts/t3-code-setup.mjs
```

Restart idle T3, refresh Pi in **Settings > Providers**, and start a new thread.
Setup shares the default Pi profile and its existing login, applies portable
preferences from `config/t3-code/`, and passes selected Bitwarden/Onclave values
from Dolos-managed `private/secrets.env` without tracking them. Other local
settings, remote access, and background services are unchanged. See [T3 setup,
provider updates, and operator limits](docs/t3-code.md).

### Optional Windows SSH server

The normal installers do **not** enable inbound SSH. To enable it explicitly,
run this command from an **administrator PowerShell** in the repository:

```powershell
.\scripts\windows-ssh-setup.ps1
.\scripts\windows-ssh-setup.ps1 -AllowTailscale  # Optional Tailscale interface access
```

This installs the built-in Windows OpenSSH Server capability (not the WinGet
preview package), sets `sshd` to automatic startup, and starts it. The standard
local SSH firewall rule allows TCP 22 on Domain/Private networks only. Use Private
only for trusted networks. `-AllowTailscale` adds a separate interface-scoped rule
that also works when the physical connection is Public; Tailscale ACLs still apply.
Tailscale must already be installed. Reruns are safe; omitting the switch preserves
an existing Tailscale exception. A requested Windows restart is reported with exit
code `3010`; restart and rerun to finish setup.

The script preserves SSH configuration, authorized keys, unrelated firewall rules,
and managed policy. Other existing allow rules may still grant broader access;
this is not a machine-wide firewall lockdown. It does not rename the machine,
create DNS records, or prove remote login works.

Authorize the connecting machine's public key using the
[Windows OpenSSH key-management guidance](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement).
Windows uses `%USERPROFILE%\.ssh\authorized_keys` for standard users and normally
`%ProgramData%\ssh\administrators_authorized_keys` for administrators, with the
permissions described there. Never copy the private key to the server. Test
`ssh <user>@<host>` from the intended client before using Herdr remote attachment.
See the [remote workstation access runbook](docs/remote-workstation-access.md)
for network policy and verification limits.

macOS and Linux often include SSH clients, but their servers may also require
installation or explicit enablement. This command is Windows-only.

### Temporary install hooks

End-of-install temporary fixes live in root `install.d/` and run in lexical order:

- `install` runs `install.d/*.sh` and common `install.d/*.py` hooks.
- `install.ps1` runs `install.d/*.ps1` and common `install.d/*.py` hooks.
- Move a hook to `install.d/disabled/` to turn it off.

Hook rules:

- Name hooks `NN-short-description.{sh,ps1,py}`.
- Prefer `*.py` for common cross-platform logic; use `*.sh`/`*.ps1` only for platform-specific behavior.
- Hooks must be idempotent, safe to skip, and must not replace core installer steps.
- Hooks are soft-fail by design: failures warn and the installer continues.
- Temporary hooks should include an `install.d` metadata comment with `reason`, `remove_when`, `safe_to_skip`, and `idempotent`.

### WSL (from Windows)

```bash
~/.dotfiles/wsl/install              # Install dotfiles into WSL
~/.dotfiles/wsl/install --packages   # Also install apt packages
```

## Windows Requirements

For proper operation on Windows with Git Bash and MSYS2:

### Git for Windows Installation Options

When installing Git for Windows, select:
- **Line ending**: "Checkout as-is, commit Unix-style line endings" (LFOnly)
- **Symbolic links**: Enable symbolic links
- **Terminal**: Use MinTTY (recommended)

### MSYS2 HOME Resolution

If using MSYS2's zsh from Git Bash, the `nsswitch.conf` must have `db_home` configured correctly:

```text
# C:\msys64\etc\nsswitch.conf
db_home: env windows cygwin desc
```

The `install.ps1` script automatically detects and fixes this if needed. Without this fix, HOME resolves to `/c/msys64/home/username` instead of `/c/Users/username`, causing config files to be missed.

## Shell Architecture

Git Bash, WSL, and Linux shells share zsh completion, autosuggestions, and syntax
highlighting:

```text
.bash_profile -> sets ZDOTDIR -> exec zsh
                                |
                                v
                           .zshenv -> zsh/env.d/*.zsh (WINHOME, locale, PATH)
                                |
                                v
                           .zshrc -> zsh/rc.d/*.zsh (completions, plugins, prompt, aliases)
```

## Git Identity System

Automatic identity switching based on directory or remote URL:

- **Directory-based** (Windows): `C:/Projects/Work/` -> professional identity
- **URL-based** (universal): GitHub org matching via `includeIf hasconfig:remote.*.url`
- **SSH keys**: Auto-detected by `git-ssh-setup`, written to gitignored local configs

On older checkouts, `~/.gitconfig` can override `~/.config/git/config`. The installer no longer removes it. Check `git config --global --show-origin --list` and migrate any settings you still need before retiring the old file.

## Structure

| Path | Purpose |
|------|---------|
| `install` | Main installer (bash) |
| `install.ps1` | Windows installer with package management |
| `install.d/` | End-of-install temporary hooks (`*.py` common, `*.sh`/`*.ps1` platform-specific) |
| `wsl/` | WSL installer, packages, and validation |
| `install.conf.yaml` | Dotbot symlink configuration |
| `docs/research/obsidian-vault/` | Private Forgejo research-vault submodule |
| `zsh/env.d/` | Environment modules (WINHOME, locale, PATH) |
| `zsh/rc.d/` | Interactive modules (completions, plugins, prompt, aliases) |
| `powershell/profile.ps1` | PowerShell profile |
| `config/git/` | Git config and global ignore (XDG-compliant) |
| `config/ohmyposh/` | Oh My Posh prompt theme |
| `pi/` | Pi runtime configuration, extensions, skills, prompts, and tests |
| `claude/` | Claude Code-specific runtime config, hooks, commands, and local state |
| `opencode/` | OpenCode global config (linked to `~/.config/opencode`) |
| `test/` | Cross-platform Python, PowerShell, and shell tests |
| `plugins/` | Zsh plugins (auto-downloaded) |
| `dotbot/` | Dotbot submodule |
| `modules/onclave/` | Onclave product and Pi adapter submodule |
| `modules/hatchery/` | Hatchery generic compute, configuration and service facilities |
| `config/bws/` | Workstation BWS locator example and setup; actual locator stays ignored |
| `modules/story-workshop/` | Private story, book, and shared-universe brainstorming submodule |

Live site composition, deployment/backup commands and local operation-image build
source are maintained in the independent private `homelab-config` repository.
An existing ignored `modules/homelab-infra/` checkout is retained locally because
its nested independent private `values/` repository holds backups/artifacts.
Removing the submodule does not delete, relocate or replace that data store.

## Agent Surfaces

- [AGENTS.md](AGENTS.md) covers repository-wide rules.
- [CLAUDE.md](CLAUDE.md) covers Claude Code in this repo; [claude/CLAUDE.md](claude/CLAUDE.md) owns global instructions. [claude/commands/](claude/commands/) is the shared command source.
- [pi/AGENTS.md](pi/AGENTS.md) and [pi/README.md](pi/README.md) cover Pi.
- [opencode/AGENTS.md](opencode/AGENTS.md) covers OpenCode. [opencode/commands/](opencode/commands/) holds its overrides and links to shared commands.

## Development

### Testing

```bash
make test          # Run portable tests without requiring zsh
make test-zsh      # Run executable zsh runtime contracts
make test-docker   # Run portable tests in Ubuntu 24.04
make test-quick    # Run core tests only
```

### Default Pi validation

Install and link the default profile's dependencies, then check runtime readiness,
types, and tests:

```bash
pnpm --dir pi/profiles/default install --frozen-lockfile
bash scripts/pi-deps-link-setup --profile default
make check-pi-default
```

Damage Control loads on normal `pi` launches with the default profile. Use
`/reload` for an existing session; see [Damage Control setup and recovery](pi/profiles/default/docs/damage-control-setup.md).

### Onclave backfill operations

The installer builds and registers the short-lived TypeScript worker in `tools/onclave-backfill` as a native per-user daily and login-triggered job. It is local-first, fail-fast, and nonfatal to the rest of installation: missing Node, endpoint configuration, or a supported native scheduler produces a warning and no cron fallback. The worker reads `~/.dotfiles/yt/onclave-backfill.json`, uses the configured key path without copying key material, catches up after missed runs, and removes local cache directories only after verified upload. Use its `--status`, `--disable`, and ownership-checked `--uninstall` operations for migration and recovery. Claude's retired API wrappers, `/yt` command, circuit hooks, and detached backfill are not compatibility fallbacks; use default Pi's discovered vault tools or explicit `/yt-local`.

### Linting

The retained local fetchers are tested independently from the retired API wrappers:

```bash
cd tools/onclave-youtube && uv run pytest tests/test_fetch_transcript.py
cd tools/onclave-backfill && pnpm test
```

```bash
make lint               # Run ShellCheck and Ruff checks
make lint-shell-format  # Check shell formatting with shfmt
make format             # Format Python with Ruff
make check              # Run lint, tests, and default Pi validation
```

### Updating

```bash
just update        # Update dotbot, commit, and reinstall
python scripts/get_latest_agent_version.py pi
python scripts/get_latest_agent_version.py herdr
```

The version helper reads each project's latest stable GitHub release. Installers use those versions when available, while preserving their existing package-source fallback if GitHub cannot be reached.

## Conventions

- All scripts are idempotent (safe to re-run)
- LF line endings only (no CRLF)
- VS Code as default editor/diff/merge tool
- Default branch is `main`
