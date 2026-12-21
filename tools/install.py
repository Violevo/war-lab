"""Bootstrap and recovery orchestration. Run through Install.cmd."""

import argparse
import json
import os
import socket
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import provision as dep

W = dep.WORK
D = dep.ROOT / "outputs"


def check_runtime(repair=False):
    from prepare_game import DATA, DEFAULT_BUNDLE, matching_database, ready_bundle

    ok = True
    for path, check in [(DEFAULT_BUNDLE, ready_bundle), (DATA, matching_database)]:
        try:
            valid = check(path)
        except (ValueError, KeyError, OSError):
            valid = False
        if not valid:
            ok = False
            if repair:
                dep.preserve(path)
    return ok


def doctor():
    checks = {
        "APK": dep.APK.exists() and dep.digest(dep.APK) == dep.APK_HASH,
        "Python libraries": dep.packages_ok(),
        "Editor": dep.complete(D, ["Editor.html"]),
        "Artwork": dep.art_ok(),
    }
    for name in dep.ARCHIVES:
        checks[name] = dep.archive_ok(name)
    for name in dep.SOURCES:
        checks[name] = dep.source_ok(name)
    try:
        checks["Game database and native bridge"] = check_runtime()
    except ImportError:
        checks["Game database and native bridge"] = False
    for k, v in checks.items():
        print("OK  " if v else "FAIL", k)
    return all(checks.values())


def ports_free(ports):
    for port in ports:
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", port))
            except OSError as e:
                raise RuntimeError(
                    f"Port {port} in use. Stop this checkout before installing, or use a new clone with -Isolated."
                ) from e


def verify():
    import setup
    from instance import DEVICE

    try:
        dep.python("outputs/backend.py")
    finally:
        # Only shut down a test device started on our previously free ports.
        try:
            if setup.serial in setup.run(setup.adb, "devices"):
                actual = setup.run(
                    setup.adb, "-s", setup.serial, "emu", "avd", "name"
                ).splitlines()
                if actual and actual[0] == DEVICE:
                    setup.run(setup.adb, "-s", setup.serial, "emu", "kill")
            setup.run(setup.adb, "kill-server")
        except subprocess.SubprocessError as exc:
            print("Check emulator shutdown:", exc)
    latest = max(
        (D / "runs").glob("*/verified.json"), key=lambda p: p.stat().st_mtime_ns
    )
    data = json.loads(latest.read_bytes())
    if not all(
        (
            data["replayVerified"],
            data["directPool"]["firstCommandAccepted"],
            data["directPool"]["replayMatched"],
        )
    ):
        raise RuntimeError("Native verification failed")
    print("Native verification report:", latest)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--mode", type=str.lower, choices=["install", "repair", "doctor"], required=True
    )
    parser.add_argument("--isolated", action="store_true")
    parser.add_argument("--prepared", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--apk", type=Path, required=True)
    args = parser.parse_args()
    if args.mode == "doctor":
        if not doctor():
            raise SystemExit("Missing dependencies. Run Install.cmd -Mode Repair.")
        return
    flag = W / "isolated.flag"
    if args.isolated and not flag.exists():
        if (W / "avd").exists() or (D / "practice.sqlite").exists():
            raise ValueError("Use a new clone for -Isolated.")
        flag.touch()
    from instance import ADB, DEVICE, EMULATOR, WEB

    print(
        f"Installing in {dep.ROOT} ({DEVICE}, web {WEB}, ADB {ADB}, emulator {EMULATOR})",
        flush=True,
    )
    ports_free((WEB, ADB, EMULATOR, EMULATOR + 1))
    if not args.prepared:
        dep.install_apk(args.apk)
        dep.packages()
        for name in dep.SOURCES:
            dep.source(name)
        for name in dep.ARCHIVES:
            dep.archive(name)
        # Embedded Python resolves its search paths at process start. Restart
        # after cloning the module directories and installing dependencies.
        dep.python(
            "tools/install.py", "--prepared", "--mode", args.mode, "--apk", dep.APK
        )
        return
    # The editor is portable and may contain a private screenshot. Preserve it first.

    editor = D / "Editor.html"
    if editor.is_file():
        dep.preserve(editor)
    dep.python("tools/build_editor.py")
    check_runtime(repair=True)
    verify()
    if args.mode == "repair" or not dep.art_ok():
        dep.python("tools/build_art.py")
    dep.python("-m", "unittest", "discover", "-s", "tests")
    dep.python(
        "-m", "unittest", "test_live_clock", "test_recorded_replay", "test_preview"
    )
    dep.python("tools/install.py", "--mode", "doctor", "--apk", dep.APK)
    print("Verified. After the test emulator exits, run outputs/Launch.cmd.")


if __name__ == "__main__":
    os.environ.update(PYTHONUTF8="1", GIT_TERMINAL_PROMPT="0")
    main()
