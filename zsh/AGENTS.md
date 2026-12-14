# Zsh instructions

- Startup converges through `.bash_profile -> .zshenv -> .zshrc`. In MSYS2 and Git Bash, pass `ZDOTDIR` through `env` when execing Zsh.
- Use `${ZDOTDIR:-$HOME}` for config and prompt paths crossing Git Bash/MSYS2. Compare Windows-home paths case-insensitively during WSL prompt normalization.
- Use the platform helpers in `rc.d/00-helpers.zsh`; duplicate detection only in scripts that must stay self-contained.
- Windows MSYS2 `nsswitch.conf` must use `db_home: env windows cygwin desc`.
