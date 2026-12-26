"""Check Git's file list for private War Lab artifacts before publication."""

import re
import subprocess
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
SCREENSHOTS = {"docs/images/deployment-map.png", "docs/images/layout-editor.png"}
PRIVATE = {
    ".apk",
    ".apks",
    ".xapk",
    ".aab",
    ".zip",
    ".sc",
    ".webp",
    ".png",
    ".jpg",
    ".jpeg",
    ".ogg",
    ".mp3",
    ".mp4",
    ".db",
    ".log",
    ".pem",
    ".key",
    ".p12",
}


def private(path):
    if path in SCREENSHOTS:
        return False
    file = PurePosixPath(path.lower())
    return (
        file.suffix in PRIVATE
        or ".sqlite" in file.name
        or file.name.startswith((".env", "war-lab-practice", "war-lab-army"))
        or re.match(r"th[0-9]+-(edited|layout)", file.name) is not None
        or file.as_posix() == "outputs/editor.html"
        or (file.parts[0] == "work" and (len(file.parts) != 2 or file.suffix != ".py"))
        or file.parts[:2] in {("outputs", "backups"), ("outputs", "runs")}
    )


def main():
    paths = (
        subprocess.check_output(
            ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            cwd=ROOT,
        )
        .decode("utf-8")
        .split("\0")
    )
    blocked = [path for path in paths if path and private(path)]
    if blocked:
        raise SystemExit(
            "Remove private artifacts from the release:\n" + "\n".join(blocked)
        )
    print("Release file list passed")


if __name__ == "__main__":
    main()
