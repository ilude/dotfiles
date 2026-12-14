---
description: Sync Brewfile with installed Homebrew packages
model: haiku
---

Update only the dotfiles root Brewfile. Use `brew leaves --installed-on-request` for formulae, `brew list --cask` for casks, and `brew tap` for non-default taps. If Brew is unavailable, report it and stop.

Use commented taps, formulae, and casks sections in that order. Sort entries within each section, preserve non-default tap prefixes, and exclude transitive dependencies. Report added, removed, and unchanged counts. Do not run install, uninstall, or bundle.
