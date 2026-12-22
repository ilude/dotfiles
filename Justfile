# Update the Dotbot submodule, then rerun the installer. Review and commit the gitlink yourself.
update:
  git submodule update --remote --merge dotbot
  ./install

# Fast-forward dotfiles and every pinned submodule to origin; reports anything it cannot move.
sync:
  uv run python scripts/repo-sync
