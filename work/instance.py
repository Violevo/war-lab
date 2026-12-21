"""Checkout-local service coordinates. Keep old installs on the original ports."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ISOLATED = (ROOT / "work/isolated.flag").exists()
WEB, ADB, EMULATOR, DEVICE = (
    (8799, 5051, 5594, "WarLabTest") if ISOLATED else (8789, 5041, 5584, "Dadz")
)
URL = f"http://127.0.0.1:{WEB}/lab"


def local_request(headers):
    host = headers.get("Host")
    return host in (f"127.0.0.1:{WEB}", f"localhost:{WEB}") and headers.get(
        "Origin"
    ) in (None, "http://" + host)
