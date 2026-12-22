#!/bin/bash

# Bash builtins and /usr/bin paths only: when WSL is installed, System32 can
# precede Git's tools on PATH, and its find.exe and bash.exe are not the Unix ones.
find_winget_binary() {
    local package_id="$1"
    local target_exe="$2"
    local relative_path="$3"

    [[ -x /usr/bin/cygpath ]] || return 0

    local winget_pkgs
    winget_pkgs="$(/usr/bin/cygpath -u "$LOCALAPPDATA")/Microsoft/WinGet/Packages"
    [[ -d "$winget_pkgs" ]] || return 0

    local package_dirs=() dir package_dir=""
    for dir in "$winget_pkgs/${package_id}_"*/; do
        [[ -d "$dir" ]] && package_dirs+=("${dir%/}")
    done
    (( ${#package_dirs[@]} )) || return 0
    for dir in "${package_dirs[@]}"; do
        [[ -z "$package_dir" || "$dir" -nt "$package_dir" ]] && package_dir="$dir"
    done
    if (( ${#package_dirs[@]} > 1 )); then
        echo "Found multiple package directories for ${package_id}; using newest" >&2
    fi

    if [[ -n "$relative_path" ]]; then
        [[ -f "$package_dir/$relative_path/$target_exe" ]] && echo "$package_dir/$relative_path/$target_exe"
        return 0
    fi

    local exe
    shopt -s globstar nullglob
    for exe in "$package_dir"/**/"$target_exe"; do
        if [[ -f "$exe" ]]; then
            echo "$exe"
            break
        fi
    done
    shopt -u globstar nullglob
    return 0
}
