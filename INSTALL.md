# Windows installation and recovery

This is the source tree for an existing local installation. Git alone cannot restore the game runtime or personal saves. Back up `outputs/practice.sqlite` while War Lab is stopped, the browser profile containing settings and history, and any layouts or locally supplied media separately. Keep the APK and generated media private.

## Already configured

Launch **outputs/Launch.cmd**. Startup can take a minute. Close extra practice tabs and keep the launcher console open. Use Ctrl+C there to stop it. The built-in offline worker is independent of installed game accounts.

## Provision a fresh checkout

The following describes the tested directory layout on Windows 11 x64. Use the repository root as your working directory. Supply an authorized matching game package locally. Do not commit it.

1. Install a local Python 3.12 x64 distribution with pip under `work/python`. The existing machine uses embedded 3.12.10. On embedded Python, append these lines to `work/python/python312._pth` after the standard library entries.

~~~text
../engine/tools/clash-replay
../engine/tools/village-viewer
Lib/site-packages
../engine/tools/share-link-resolver
../engine/tools/game-data
..
../sc
~~~

2. Install Git, then check out the two dependencies at their tested revisions.

~~~powershell
git clone https://github.com/NathanNT/clash-battle-engine.git work/engine
git -C work/engine checkout 7fcd85231e8d522beae285ef0760275d4acc382b
git clone https://github.com/rawnullbyte/SC-Studio.git work/sc
git -C work/sc checkout be656dcd12ac88d1ca7986c8985dacb812bf9506
.\work\python\python.exe -m pip install -r requirements-art.txt
~~~

3. Use Android SDK Manager with SDK root `work/sdk`. Install platform-tools, emulator and `system-images;android-34;default;x86_64`. Install the Windows NDK r30 under `work/tools/android-ndk-r30`. Hardware virtualization and a supported emulator accelerator are required. War Lab creates its dedicated Dadz device at emulator port 5584 with ADB port 5041. Leave both available. Startup verifies airplane mode and absence of default network routes before simulation.
4. Place the universal 19.32.4 package at `work/Clash.apk`. The verifier expects SHA-256 `99b5441d2a85602801d3eedb14f37240641716f6e295c1c8a8dac5809d210bb0`. Optionally place the original reference at `work/reference-original.png` before generating the editor. Without it the layout grid still works.
5. Build the editor, prepare the native runtime and local database, then generate artwork. The diagnostic needs the app stopped and port 8789 free. Use the pinned engine's setup guide if native compilation fails.

~~~powershell
.\work\python\python.exe -X utf8 tools/build_editor.py
.\work\python\python.exe -X utf8 outputs/backend.py
.\work\python\python.exe -X utf8 tools/build_art.py
.\work\python\python.exe -X utf8 -m unittest test_live_clock test_recorded_replay test_preview
.\outputs\Launch.cmd
~~~

The diagnostic saves its input copies in a timestamped outputs/runs folder. The --check option validates the editor geometry without writing files. It is separate from the updated level overrides applied at practice time. Keep custom fixtures elsewhere. The first checkout starts with no published plans. Use the [agent guide](outputs/AGENT.md) to submit recommended.json and publish its verified result.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Launch stops early | Inspect work/launch.log and work/boot.log. Verify emulator acceleration and the private ADB port. |
| Blank artwork | Check work/sprites/levels.json and terrain.webp. Rebuild artwork from the project root. |
| Old levels after opening a plan | Plans restore the exact saved setup. Apply edited levels and run a fresh simulation before publishing again. |
| No Watch or Guided | Open a matching published plan. Unplanned setups support Solo. |

## Dependencies and assets

[Clash Battle Engine](https://github.com/NathanNT/clash-battle-engine) is MIT licensed. [SC Studio](https://github.com/rawnullbyte/SC-Studio) is GPL v3 licensed and used by local artwork generation. Upstream source and license files remain in their separate checkouts. Game software and artwork belong to their respective rights holders. No permission to redistribute those materials is implied. This project has no official affiliation or endorsement.
