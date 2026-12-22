# Pi defaults

[[ -n "$IS_WSL" ]] && return

# Default to short prompt caching (five minutes for Claude), preserving overrides.
export PI_CACHE_RETENTION="${PI_CACHE_RETENTION:-short}"

# Hide pi startup version update notifications.
export PI_SKIP_VERSION_CHECK="${PI_SKIP_VERSION_CHECK:-1}"
