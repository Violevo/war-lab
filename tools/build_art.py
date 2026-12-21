"""Build private artwork locally from the owner's matching game package."""

import hashlib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    with (ROOT / "work/Clash.apk").open("rb") as apk:
        if (
            hashlib.file_digest(apk, "sha256").hexdigest()
            != "99b5441d2a85602801d3eedb14f37240641716f6e295c1c8a8dac5809d210bb0"
        ):
            raise SystemExit("Expected the matching universal 19.32.4 package")
    for stage in ("make", "levels", "clips", "extend", "more", "icons", "pose"):
        subprocess.run(
            [sys.executable, "-X", "utf8", f"work/{stage}.py"], cwd=ROOT, check=True
        )
    assets = ROOT / "work/sprites"
    for name in (
        "b.json",
        "levels.json",
        "terrain.webp",
        "lv35_15_1.webp",
        "4000008.webp",
        "28000001.webp",
    ):
        if not (assets / name).is_file():
            raise SystemExit(f"Missing {name} after build")


if __name__ == "__main__":
    main()
