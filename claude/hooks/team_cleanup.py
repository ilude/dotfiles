#!/usr/bin/env python
import os
import shutil
import sys
import time
from pathlib import Path


def remove_old_dirs(base_dir: Path, max_age_secs: int = 86400) -> None:
    if not base_dir.is_dir():
        return
    cutoff = time.time() - max_age_secs
    for item in base_dir.iterdir():
        if item.is_dir() and item.stat().st_mtime < cutoff:
            shutil.rmtree(item, ignore_errors=True)


def main() -> None:
    home = Path(os.path.expanduser("~"))
    claude = home / ".claude"

    max_age = 72 * 3600  # 72 hours
    remove_old_dirs(claude / "teams", max_age_secs=max_age)
    remove_old_dirs(claude / "tasks", max_age_secs=max_age)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
