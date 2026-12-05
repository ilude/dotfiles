#!/usr/bin/env python3
"""Add the Pi release-age exception to the existing global pnpm settings."""

import json
import subprocess
import sys

PI_PACKAGE_FAMILY = "@earendil-works/pi-*"
SETTING = "minimumReleaseAgeExclude"


def configure() -> None:
    current = subprocess.check_output(
        ["pnpm", "config", "get", "--global", "--json", SETTING], text=True
    ).strip()
    exclusions = json.loads(current) if current not in ("", "undefined", "null") else []
    if isinstance(exclusions, str):
        exclusions = [exclusions]
    if not isinstance(exclusions, list) or not all(isinstance(item, str) for item in exclusions):
        raise ValueError(f"Expected a list of package names or patterns in {SETTING}")
    if PI_PACKAGE_FAMILY not in exclusions:
        subprocess.run(
            [
                "pnpm",
                "config",
                "set",
                "--global",
                "--json",
                SETTING,
                json.dumps([*exclusions, PI_PACKAGE_FAMILY]),
            ],
            check=True,
        )


if __name__ == "__main__":
    try:
        configure()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Could not configure pnpm's Pi release-age exception: {error}")
