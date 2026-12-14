# Subprocesses and path boundaries

Use `lib/path-identity.ts` for repository identity/comparison, not shell conversion. Windows Git Bash uses `Get-GitBash` from `powershell/lib/path-utils.ps1`; bare `bash` may be WSL. Verify the actual Node-to-subprocess boundary on the affected host.

Launch Pi via its installed shim or manifest `bin.pi`. Do not execute unbundled CLI or experimental server modules or add `@earendil-works/pi-server` to the default profile to fix tests.
