# Installer hooks

The installers run hooks in filename order near the end of installation.
Use an `NN-description` stem. Move a hook into `disabled/` to skip it.

| Extension | Installer | Invocation |
| --- | --- | --- |
| `.sh` | Bash | `bash` with `DOTFILES_ROOT` in the environment |
| `.ps1` | PowerShell | PowerShell with `-DotfilesRoot` |
| `.py` | Both | Python with no arguments. Bash also exports `DOTFILES_ROOT`. |

Bash reuses the Python 3 interpreter verified at startup. PowerShell uses
`python` and warns if it is not on PATH. Hooks must be idempotent and unattended.
A hook failure warns without stopping the remaining hooks.
