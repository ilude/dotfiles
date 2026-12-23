# Cross-platform zprofile for Linux and Windows (Git Bash/MSYS2)
#
# On MSYS2/Git Bash, the system zprofile sources /etc/profile which
# loads git-prompt.sh -> git-completion.bash, causing errors in zsh.
# We skip that and handle everything in .zshrc instead.

if [[ "$OSTYPE" == "msys" || "$OSTYPE" == "cygwin" ]]; then
  # Windows: Skip /etc/profile sourcing (causes git-completion.bash error)
  # Just ensure PATH includes common locations
  export PATH="$HOME/.local/bin:$HOME/bin:$PATH"
else
  # Linux: Source profile if it exists and hasn't been sourced
  if [[ -z "$_PROFILE_SOURCED" && -f /etc/profile ]]; then
    # Debian's /etc/profile resets PATH, which .zshenv has already set. Keep ours first.
    _zshenv_path=("${path[@]}")
    emulate sh -c 'source /etc/profile'
    typeset -U path
    path=("${_zshenv_path[@]}" "${path[@]}")
    unset _zshenv_path
    export _PROFILE_SOURCED=1
  fi
fi

# Added by OrbStack: command-line tools and integration
# This won't be added again if you remove it.
source ~/.orbstack/shell/init.zsh 2>/dev/null || :
