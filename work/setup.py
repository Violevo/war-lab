import os
import subprocess as sp
import time
from pathlib import Path

from instance import ADB, DEVICE, EMULATOR

W = Path(__file__).resolve().parent
E = W / "engine/tools"

sdk = W / "sdk"
avd = W / "avd"
home = W / "android-user"
name = DEVICE
device = avd / (name + ".avd")
adb = sdk / "platform-tools/adb.exe"
serial = f"emulator-{EMULATOR}"
ndk = W / "tools/android-ndk-r30"
os.environ.update(
    ANDROID_HOME=str(sdk),
    ANDROID_SDK_ROOT=str(sdk),
    ANDROID_USER_HOME=str(home),
    ANDROID_SDK_HOME=str(home),
    ANDROID_EMULATOR_HOME=str(home),
    ANDROID_AVD_HOME=str(avd),
    ADB_SERVER_SOCKET=f"tcp:localhost:{ADB}",
    ANDROID_ADB_SERVER_PORT=str(ADB),
    PYTHONUTF8="1",
    PATH=str(adb.parent) + ";" + os.environ["PATH"],
)


def run(*args):
    return sp.check_output(args, text=True, timeout=90).strip()


def shell(*args):
    return run(adb, "-s", serial, "shell", *args)


def boot():
    home.mkdir(exist_ok=True)
    device.mkdir(parents=True, exist_ok=True)
    (avd / f"{name}.ini").write_text(
        f"avd.ini.encoding=UTF-8\npath={device}\ntarget=android-34\n"
    )
    (device / "config.ini").write_text(rf"""AvdId={name}
avd.ini.displayname={name}
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=4
hw.ramSize=3072
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.lcd.height=1280
hw.lcd.width=720
hw.lcd.density=320
hw.audioInput=no
hw.audioOutput=no
hw.gps=no
hw.camera.back=none
hw.camera.front=none
hw.sdCard=no
image.sysdir.1=system-images\android-34\default\x86_64\
tag.id=default
tag.display=Default
disk.dataPartition.size=4096M
""")
    run(adb, "start-server")
    if serial not in run(adb, "devices"):
        with open(W / "boot.log", "w") as log:
            proc = sp.Popen(
                [
                    sdk / "emulator/emulator.exe",
                    "-avd",
                    name,
                    "-no-window",
                    "-no-snapshot",
                    "-no-boot-anim",
                    "-no-audio",
                    "-no-metrics",
                    "-port",
                    str(EMULATOR),
                    "-gpu",
                    "swiftshader",
                    "-no-location-ui",
                ],
                stdout=log,
                stderr=sp.STDOUT,
                creationflags=sp.CREATE_NO_WINDOW,
            )
        for i in range(90):
            if serial + "\tdevice" in run(adb, "devices"):
                break
            if proc.poll() is not None:
                raise RuntimeError("Check boot.log")
            time.sleep(2)
    if run(adb, "-s", serial, "emu", "avd", "name").splitlines()[0] != name:
        raise RuntimeError("Wrong VM")
    for i in range(120):
        if shell("getprop", "sys.boot_completed") == "1":
            break
        time.sleep(2)
    else:
        raise RuntimeError("Android boot timed out")
    shell("svc", "wifi", "disable")
    shell("svc", "data", "disable")
    shell("cmd", "connectivity", "airplane-mode", "enable")
    time.sleep(2)
    if (
        shell("settings", "get", "global", "airplane_mode_on") != "1"
        or "default" in shell("ip", "route")
        or "default" in shell("ip", "-6", "route")
    ):
        raise RuntimeError("VM network active")
    print(
        name,
        serial,
        shell("getprop", "ro.product.cpu.abi"),
        "API",
        shell("getprop", "ro.build.version.sdk"),
        "offline",
        flush=True,
    )


if __name__ == "__main__":
    boot()
