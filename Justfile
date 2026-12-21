# Update the Dotbot submodule, then rerun the installer. Review and commit the gitlink yourself.
update:
  git submodule update --remote --merge dotbot
  ./install
