"""Start one checkout-local server and clean up only its own runtime."""

import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from contextlib import contextmanager
from pathlib import Path

from instance import ADB, DEVICE, EMULATOR, URL, WEB

W = Path(__file__).resolve().parent


def ready():
    try:
        with urllib.request.urlopen(URL, timeout=5) as response:
            return b"<title>War Lab" in response.read(65536)
    except OSError:
        return False


def occupied(port):
    with socket.socket() as sock:
        sock.settimeout(0.4)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def cleanup():
    from setup import adb, run, serial

    try:
        if occupied(ADB):
            if serial in run(adb, "devices"):
                names = run(adb, "-s", serial, "emu", "avd", "name").splitlines()
                if not names or names[0] != DEVICE:
                    return
                run(adb, "-s", serial, "emu", "kill")
            run(adb, "kill-server")
    except (OSError, subprocess.SubprocessError) as exc:
        print("Check emulator shutdown:", exc)


@contextmanager
def running(*command):
    for port in (WEB, ADB, EMULATOR, EMULATOR + 1):
        if occupied(port):
            raise RuntimeError(
                f"Port {port} in use. Check this profile before launching."
            )
    with open(W / "launch.log", "w", encoding="utf8") as log:
        server = subprocess.Popen(
            [sys.executable, "-u", *(command or (W / "lab.py",))],
            stdout=log,
            stderr=subprocess.STDOUT,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        try:
            limit = time.monotonic() + 360
            while not ready():
                if server.poll() is not None or time.monotonic() >= limit:
                    raise RuntimeError(f"Check {W / 'launch.log'}")
                time.sleep(1)
            yield server
        finally:
            try:
                if server.poll() is None:
                    server.terminate()
                    server.wait(timeout=15)
            finally:
                cleanup()


def main():
    if ready():
        print("Already running at", URL, "— use the existing practice tab.")
        return
    try:
        with running() as server:
            print("Open", URL, "— keep this window open. Press Ctrl+C to stop.")
            webbrowser.open(URL)
            if server.wait():
                raise RuntimeError(f"Check {W / 'launch.log'}")
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
