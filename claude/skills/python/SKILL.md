---
name: python
description: Apply the local uv, Ruff, pytest, and dependency-install policies when working on Python projects.
---

# Python

- Use `uv` for new Python projects. Respect the package manager already used by an existing project; do not mix managers.
- In uv projects, use `uv run python` (not `python3`) and `uv run pytest`. Do not activate an environment or run its executables by path. Use `python -m` for modules, not script files.
- Use Ruff for linting and formatting and pytest for tests unless the project already uses other tools. Keep dotfiles code compatible with Python 3.9.
- Before resolving new dependencies, set these under `[tool.uv]` in `pyproject.toml` or at the top level of `uv.toml`:

```toml
exclude-newer = "3 days"
index-strategy = "first-index"
no-sources = true
no-build = true
```

- Prefer `uv sync --locked` for verification and CI. Do not use ad hoc unpinned installs. Source overrides or source builds need an explicitly reviewed and documented exception.
