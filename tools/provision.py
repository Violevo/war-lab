"""Provision pinned tools inside a single checkout, without changing machine PATH."""

import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "work"
APK = WORK / "Clash.apk"
GAME = json.loads((ROOT / "game.json").read_text())
APK_HASH = GAME["sha256"]
GOOGLE = "https://dl.google.com/android/repository/"
ARCHIVES = {
    "sdk/platform-tools": (
        "platform-tools_r37.0.3-win.zip",
        "89d108360a3bf2924d3bea837239edaccc22fd6ff5befd3787c4348a9fe4f09d",
        ["adb.exe", "AdbWinApi.dll"],
    ),
    "sdk/emulator": (
        "emulator-windows_x64-16970787.zip",
        "d069eab462ea1da4a18e21b0887c4f95ea240ffba26a1760db056a6f1b0c0338",
        ["emulator.exe", "qemu/windows-x86_64/qemu-system-x86_64-headless.exe"],
    ),
    "sdk/system-images/android-34/default/x86_64": (
        "sys-img/android/x86_64-34_r04.zip",
        "b57f6386af25b0fe5488e77196b43c03778c6760e6f4311611d090391b9cb2b3",
        ["system.img", "ramdisk.img", "kernel-ranchu", "userdata.img", "vendor.img"],
    ),
    "tools/android-ndk-r30": (
        "android-ndk-r30-windows.zip",
        "b830098aaf18b67a42eb831c404e15e5f2990a474f054ac145b0bc957ac6d729",
        ["toolchains/llvm/prebuilt/windows-x86_64/bin/clang.exe"],
    ),
}
SOURCES = {
    "engine": (
        "NathanNT/clash-battle-engine",
        GAME["engine"],
    ),
    "sc": ("rawnullbyte/SC-Studio", "be656dcd12ac88d1ca7986c8985dacb812bf9506"),
}


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def run(*args):
    subprocess.run(args, check=True, cwd=ROOT)


def python(*args):
    run(sys.executable, "-B", "-X", "utf8", *args)


def preserve(path):
    if path.exists():
        dest = WORK / "recovery" / uuid.uuid4().hex / path.name
        dest.parent.mkdir(parents=True)
        print("Preserving old files in", dest, flush=True)
        path.rename(dest)


def install_apk(path):
    if digest(path) != APK_HASH:
        raise ValueError("Incorrect APK checksum")
    if path.resolve() != APK.resolve():
        if APK.exists():
            if digest(APK) == APK_HASH:
                return
            raise ValueError(
                "Different work/Clash.apk present. Back it up before replacing."
            )
        staging = APK.with_suffix(".partial")
        shutil.copyfile(path, staging)
        if digest(staging) != APK_HASH:
            raise ValueError("Failed to verify copied APK")
        staging.rename(APK)


def complete(directory, required):
    return all(
        (directory / f).is_file() and (directory / f).stat().st_size for f in required
    )


def archive_ok(name):
    folder = WORK / name
    _, sha, required = ARCHIVES[name]
    if not complete(folder, required):
        return False
    record = folder / ".war-lab-install.json"
    if not record.exists():
        # Existing manual installations can be adopted without overwriting their SDK.
        return True
    try:
        data = json.loads(record.read_bytes())
        return data["archive"] == sha and all(
            digest(folder / f) == data["files"][f] for f in required
        )
    except (ValueError, KeyError, TypeError, OSError):
        return False


def archive(name):
    remote, sha, required = ARCHIVES[name]
    dest = WORK / name
    if archive_ok(name):
        return
    cache = WORK / "downloads" / Path(remote).name
    cache.parent.mkdir(exist_ok=True)
    if not cache.exists() or digest(cache) != sha:
        print("Downloading", remote, flush=True)
        partial = cache.with_suffix(".partial")
        run(
            "curl.exe",
            "-fsSL",
            "--retry",
            "3",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            GOOGLE + remote,
            "-o",
            partial,
        )
        if digest(partial) != sha:
            raise ValueError("Checksum mismatch: " + remote)
        partial.replace(cache)
    print("Extracting", name, flush=True)
    with tempfile.TemporaryDirectory(dir=WORK) as stage:
        run("tar.exe", "-xf", cache, "-C", stage)
        built = Path(stage) / dest.name
        if not complete(built, required):
            raise RuntimeError("Incomplete archive: " + name)
        record = {"archive": sha, "files": {f: digest(built / f) for f in required}}
        (built / ".war-lab-install.json").write_text(json.dumps(record))
        dest.parent.mkdir(parents=True, exist_ok=True)
        preserve(dest)
        built.rename(dest)


def source_ok(name):
    folder = WORK / name
    if not (folder / ".git").exists():
        return False
    sha = subprocess.run(
        ["git", "-C", folder, "rev-parse", "HEAD"], capture_output=True, text=True
    )
    return (
        sha.stdout.strip() == SOURCES[name][1]
        and subprocess.run(
            ["git", "-C", folder, "diff", "--quiet", "HEAD", "--"]
        ).returncode
        == 0
    )


def source(name):
    if source_ok(name):
        return
    folder = WORK / name
    repo, rev = SOURCES[name]
    if (folder / ".git").exists():
        raise ValueError(
            f"{name} contains changes or a different revision. Preserve that checkout before retrying."
        )
    print("Fetching", repo, flush=True)
    with tempfile.TemporaryDirectory(dir=WORK) as stage:
        target = Path(stage) / name
        run("git", "init", "-q", target)
        run(
            "git",
            "-C",
            target,
            "remote",
            "add",
            "origin",
            f"https://github.com/{repo}.git",
        )
        run("git", "-C", target, "fetch", "--depth=1", "origin", rev)
        run("git", "-C", target, "checkout", "-q", "--detach", rev)
        preserve(folder)
        target.rename(folder)


def packages_ok():
    from importlib.metadata import PackageNotFoundError, version

    for filename in ["requirements-art.txt", "requirements-runtime.txt"]:
        for line in (ROOT / filename).read_text().splitlines():
            if "==" not in line:
                continue
            name, pin = line.split("==")
            try:
                if version(name) != pin:
                    return False
            except PackageNotFoundError:
                return False

    imports = "import lz4.frame,pyzstd,jsonschema,numpy,flatbuffers,PyQt6.QtWidgets,texture2ddecoder,zstandard,PIL.Image"
    return (
        subprocess.run(
            [sys.executable, "-B", "-c", imports], capture_output=True
        ).returncode
        == 0
    )


def packages():
    args = [
        "-m",
        "pip",
        "--isolated",
        "install",
        "--disable-pip-version-check",
        "--no-warn-script-location",
        "--only-binary=:all:",
        "-r",
        "requirements-runtime.txt",
    ]
    python(*args)
    if not packages_ok():
        python(*args, "--force-reinstall")
    python("-m", "pip", "check")


def art_ok():
    folder = WORK / "sprites"
    if not complete(
        folder,
        [
            "levels.json",
            "motion.json",
            "b.json",
            "terrain.webp",
            "4000008.webp",
            "28000001.webp",
            "lv35_15_1.webp",
        ],
    ):
        return False
    try:
        catalog = json.loads((folder / "levels.json").read_bytes())
        if not all(
            str(level) in catalog.get(name, {})
            for name, level in (
                ("Town Hall", 19),
                ("Wall", 20),
                ("Firecracker Tower", 2),
            )
        ):
            return False
        motion = json.loads((folder / "motion.json").read_bytes())
        if not motion.get("sheets") or not motion.get("models"):
            return False
        if not complete(
            folder,
            [
                *(sheet["image"] + ".webp" for sheet in motion["sheets"].values()),
                *(f"model_{actor}.webp" for actor in motion["models"]),
            ],
        ):
            return False
        return all(
            complete(folder, [asset + ".webp"])
            for group in catalog.values()
            for asset in group.values()
        )
    except (ValueError, AttributeError, KeyError, TypeError):
        return False
