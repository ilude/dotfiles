# Aliases (interactive shells)

if ! is_wsl; then
    # Coding agent wrappers
    claude() { command claude "$@"; }
    opencode() { command opencode "$@"; }
    pi() {
        # The separate Bash process resolves the real Pi binary, not this function.
        command bash "${ZDOTDIR:-$HOME}/.dotfiles/scripts/pi-profile-launch" "$@"
    }

    # Claude Code YOLO mode
    _run_claude() {
        local claude_bin
        claude_bin="$(whence -p claude 2>/dev/null)" || return 127

        # Native Windows executables (WinGet's claude.exe) run directly; handing
        # an EXE to bun makes bun lex MZ-header bytes as JS and emits gibberish.
        if [[ "$claude_bin" == *.exe ]]; then
            command "$claude_bin" "$@"
            return
        fi

        if (( ${+commands[node]} )); then
            command "$claude_bin" "$@"
            return
        fi

        if (( ${+commands[bun]} )); then
            bun "$claude_bin" "$@"
            return
        fi

        command "$claude_bin" "$@"
    }

    ccyl() {
        local bedrock=0
        if [[ "$1" == -b || "$1" == --bedrock ]]; then
            bedrock=1
            shift
        fi
        clear
        printf '\033]0;%s\007' "${PWD:t}"
        if (( bedrock )); then
            DOTFILES_CLAUDE_PROVIDER=bedrock CLAUDE_CODE_USE_BEDROCK=1 AWS_REGION=us-east-2 \
                ANTHROPIC_DEFAULT_OPUS_MODEL='us.anthropic.claude-opus-5-5[1m]' \
                ANTHROPIC_DEFAULT_SONNET_MODEL='us.anthropic.claude-sonnet-4-6' \
                _run_claude --dangerously-skip-permissions --chrome "$@"
        else
            ( unset CLAUDE_CODE_USE_BEDROCK ANTHROPIC_MODEL ANTHROPIC_DEFAULT_OPUS_MODEL \
                  ANTHROPIC_DEFAULT_SONNET_MODEL ANTHROPIC_DEFAULT_HAIKU_MODEL ANTHROPIC_SMALL_FAST_MODEL
              DOTFILES_CLAUDE_PROVIDER=subscription _run_claude --dangerously-skip-permissions --chrome "$@" )
        fi
    }
    claude-install() {
        if [[ "$OSTYPE" == "darwin"* ]] && (( ${+commands[brew]} )); then
            brew install --cask claude-code
            return
        fi

        curl -fsSL https://claude.ai/install.sh | bash
    }
fi

# NixOS
alias nix-gc='nix-store --gc'
alias nix-rs='sudo nixos-rebuild switch'
alias nix-code='code /etc/nixos/configuration.nix'

# Environment and shell
alias es='env | sort'
alias sz='source ${ZDOTDIR:-$HOME}/.zshrc'
alias ez='$EDITOR ${ZDOTDIR:-$HOME}/.zshrc'
alias history="history 1"

# Docker
alias dps='tput rmam; docker ps --format="table {{.Names}}\\t{{.ID}}\\t{{.Image}}\\t{{.RunningFor}}\\t{{.State}}\\t{{.Status}}" | (sed -u 1q; sort); tput smam'

# =============================================================================
# Tool fallback chains - modern tools with graceful degradation
# =============================================================================

# ls: eza > exa > ls
if (( ${+commands[eza]} )); then
    alias ls='eza --color=auto --group-directories-first'
    alias l='eza -la --group-directories-first --group'
    alias ll='eza -la --group-directories-first --group'
    alias tree='eza --tree --level=2'
elif (( ${+commands[exa]} )); then
    alias ls='exa --color=auto --group-directories-first'
    alias l='exa -la --group-directories-first'
    alias ll='exa -la --group-directories-first'
    alias tree='exa --tree --level=2'
else
    alias ls='ls --color=auto'
    alias l='ls -lhA --color=auto --group-directories-first'
    alias ll='ls -lhA --color=auto --group-directories-first'
fi

# cat: bat > batcat > cat (batcat is Debian/Ubuntu package name)
if (( ${+commands[bat]} )); then
    alias cat='bat --paging=never'
    alias less='bat'
elif (( ${+commands[batcat]} )); then
    alias cat='batcat --paging=never'
    alias less='batcat'
fi

# find: fd > fdfind > find (fdfind is Debian/Ubuntu package name)
if (( ${+commands[fd]} )); then
    alias find='fd'
elif (( ${+commands[fdfind]} )); then
    alias find='fdfind'
fi

# grep: rg > grep
(( ${+commands[rg]} )) && alias grep='rg'
