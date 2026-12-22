"""Build private artwork locally from the owner's matching game package."""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    game = json.loads((ROOT / "game.json").read_text())
    with (ROOT / "work/Clash.apk").open("rb") as apk:
        if hashlib.file_digest(apk, "sha256").hexdigest() != game["sha256"]:
            raise SystemExit(
                f"Expected the matching universal {game['version']} package"
            )
    for stage in (
        "make",
        "levels",
        "base_view",
        "clips",
        "extend",
        "more",
        "icons",
        "pose",
        "motion",
        "effects",
    ):
        subprocess.run(
            [sys.executable, "-X", "utf8", f"work/{stage}.py"], cwd=ROOT, check=True
        )
    subprocess.run([sys.executable, "tools/build_scenery.py"], cwd=ROOT, check=True)
    subprocess.run([sys.executable, "tools/build_sounds.py"], cwd=ROOT, check=True)
    assets = ROOT / "work/sprites"
    for name in (
        "b.json",
        "levels.json",
        "base_view.json",
        "motion.json",
        "terrain.webp",
        "meadow.webp",
        "shore.webp",
        "lv35_15_1.webp",
        "4000008.webp",
        "28000001.webp",
    ):
        if not (assets / name).is_file():
            raise SystemExit(f"Missing {name} after build")


if __name__ == "__main__":
    main()
