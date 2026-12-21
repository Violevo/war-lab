import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

W = Path(__file__).resolve().parent
from instance import DEVICE
from instance import URL as url


def ready():
    try:
        with urllib.request.urlopen(url, timeout=2) as r:
            return b"<title>War Lab" in r.read(500)
    except OSError:
        return False


if ready():
    webbrowser.open(url)
    sys.exit(0)
with open(W / "launch.log", "w", encoding="utf8") as log:
    server = subprocess.Popen(
        [sys.executable, "-u", W / "lab.py"],
        stdout=log,
        stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    for _ in range(180):
        if server.poll() is not None:
            raise RuntimeError("Unable to start. See " + str(W / "launch.log"))
        if ready():
            break
        time.sleep(1)
    else:
        raise TimeoutError("Check " + str(W / "launch.log"))
    print("Open", url, "— keep this window open. Press Ctrl+C to stop.")
    webbrowser.open(url)
    try:
        server.wait()
    except KeyboardInterrupt:
        server.terminate()
    finally:
        from setup import adb, run, serial

        if run(adb, "-s", serial, "emu", "avd", "name").splitlines()[0] == DEVICE:
            run(adb, "-s", serial, "emu", "kill")
            run(adb, "kill-server")
