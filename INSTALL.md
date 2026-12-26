# Windows installation and recovery

A checkout includes the source code and example fixtures. Installation builds the game runtime locally. Back up `outputs/practice.sqlite` while War Lab is stopped, the browser profile containing settings and history, and any layouts or locally supplied media separately. Keep the APK and generated media private.

## Already configured

Launch **outputs/Launch.cmd**. Startup can take a minute. Close extra practice tabs and keep the launcher console open. Use Ctrl+C there to stop it. The built-in offline worker is independent of installed game accounts.

## Automated install

Use Windows 11 x64, hardware virtualization with an emulator accelerator, Git for Windows, Windows PowerShell 5.1, curl.exe and tar.exe. Choose a short writable path and allow roughly 20 GiB free for dependencies and temporary files. Review the Android SDK terms and use only dependencies you are authorized to install. The installer makes no system PATH changes and does not enable Windows features.

From the checkout root in PowerShell, run the following command.

~~~powershell
.\Install.cmd -Apk "D:\Private\Clash.apk"
~~~

Supply the universal 19.32.4 APK, build 190032005. The installer checks its SHA-256 against [game.json](game.json). You can also place it at work/Clash.apk and omit -Apk. A supplied external file is copied after verification. The optional reference screenshot goes in work/reference-original.png. Without that file the editor uses its grid.

The installer checks the APK, downloads embedded Python, pip and Android archives over HTTPS with pinned SHA-256 digests, installs version-pinned Python wheels and checks out exact Git revisions. It builds the native worker, game data, editor and local artwork, runs the native replay and live command checks, then runs both test suites. The package archives are cached in work/downloads. Check the latest outputs/runs directory for the native report.

Once verification finishes, use outputs/Launch.cmd. A clean checkout contains example orders and an estimated level map. It has no personal history or published plans. Choose **Plans → Run and open example** for a first rehearsal. For custom orders, see the [agent guide](outputs/AGENT.md).

### Separate test checkout

To keep an existing instance running, use a **new** clone and add `-Isolated` on first install. The flag persists locally. Each clone owns its SDK, Android settings, virtual disk, browser origin, generated assets and database.

| Profile | Web | ADB | Emulator | AVD |
| --- | ---: | ---: | ---: | --- |
| Standard | 8789 | 5041 | 5584 | Dadz |
| Isolated | 8799 | 5051 | 5594 | WarLabTest |

Do not run two installers in the same checkout or two simultaneous instances of one profile. Installation checks for occupied ports before launching Android.

### Diagnostics and repair

~~~powershell
.\Install.cmd -Mode Doctor
.\Install.cmd -Mode Repair
~~~

Doctor checks local files, metadata and imports without starting a VM or submitting a battle. It is a dependency check, not a full integrity audit. Repair needs the matching APK and a stopped instance. It can reuse verified downloads, restore missing tools, regenerate the portable editor and artwork, rebuild native components and repeat verification. It never resets practice.sqlite or your browser profile. Back up edits made directly to generated files before rebuilding. Keep custom layouts separately. Incomplete dependency trees are preserved when replaced. Modified upstream repositories require manual review so local edits survive.

If a download fails, rerun the same command. A matching archive in work/downloads avoids a repeat transfer. An APK digest mismatch must be resolved by providing the correct file. If Git or virtualization is unavailable, install the prerequisite first. Do not point multiple checkouts at the same runtime directory.

## Manual provisioning fallback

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
.\work\python\python.exe -m pip install -r requirements-runtime.txt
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
| No Watch or Guided | Open a matching published plan or use **Plans → Run and open example**. Unplanned setups support Solo. |

## Dependencies and assets

[Clash Battle Engine](https://github.com/NathanNT/clash-battle-engine) is MIT licensed. [SC Studio](https://github.com/rawnullbyte/SC-Studio) is GPL v3 licensed and used by local artwork generation. Upstream source and license files remain in their separate checkouts. Game software and artwork belong to their respective rights holders. No permission to redistribute those materials is implied. This project has no official affiliation or endorsement.

Use tools/build_editor.py --check to compare the generated editor with the template and reference image. Rebuilding a changed editor saves the previous file under work/recovery. Use outputs/backend.py --check for layout geometry.

### Upgrading Town Hall support

Fresh installs include the full building catalogue. To upgrade an existing TH15 installation with the matching APK, decoded database and art dependencies, stop this profile and run the following from the project root.

~~~powershell
.\work\python\python.exe -X utf8 tools/build_editor.py
.\work\python\python.exe -X utf8 work/levels.py
.\work\python\python.exe -X utf8 work/base_view.py
.\Install.cmd -Mode Doctor
~~~

Restart and refresh the practice tab. Choose **Bases** to load a starter or import a layout. Keep generated images and the editor copy private. The existing TH15 setup, orders and practice database need no conversion.

### Updating the base viewer

New artwork builds include the static viewer. On an existing installation with
the local artwork and building files already in place, run
`./work/python/python.exe work/base_view.py` from the repository root and
refresh War Lab between attempts. This rebuilds only the viewer stills and
`work/sprites/base_view.json`. Keep these files private. If the manifest is
absent, the viewer falls back to the older building artwork.

### Practice audio

New artwork builds include sound effects. For an existing installation, run
`./work/python/python.exe tools/build_sounds.py` from the root with the matching
local package. Keep `work/sprites/sounds.json` private. Refresh the practice
tab between attempts. The speaker beside the grid controls the volume for
this browser. Playback starts after a click, tap or keypress. Camera movement, hover, focus and typing are silent. Both embedded editors share the volume setting.
Run the build command above again to add the new clips to an older sound bank.

### Village scenery

New installs build both village and war scenery. For an existing installation,
run `./work/python/python.exe tools/build_scenery.py` from the root with the
matching local package. Refresh between attempts. The scenery button beside
the grid switches views without changing the layout. Without the optional
layers, practice keeps the war background. Keep both WebP files private.

### Army setup portraits

To update the Army setup screen on an existing installation, run
`./work/python/python.exe work/icons.py --loadout-only` from the root with the
matching local package and game database. New installs include these portraits.
Keep the WebP files and `work/sprites/loadout.json` private.

If the Battle Blimp card shows a Stone Slammer, rebuild the deployment portraits
with `./work/python/python.exe work/icons.py` and refresh the practice tab.

### Battle effects

New artwork builds include the battle effects atlas. On an existing installation,
run `./work/python/python.exe work/effects.py` from the root using the matching
local package and refresh between battles. Keep `work/sprites/effects.webp` and
`work/sprites/effects.json` private. The viewer also works without the atlas.

### Updating troop artwork

Fresh builds include the motion sheets. On an existing installation with the
matching private package, decoded tables and legacy sprites, run these commands
from the repository root between attempts.

~~~powershell
.\work\python\python.exe -X utf8 work/pose.py
.\work\python\python.exe -X utf8 work/motion.py
.\Install.cmd -Mode Doctor
~~~

If you already have motion sheets, rerun just `work/pose.py` with the command
above to upgrade heroes and pets from three viewing angles to five.
Refresh the practice tab after the build. Keep the sheets and `motion.json`
under `work/sprites` private. The viewer can still use the original strips
when the animation manifest is missing.

### Practice snapshots

The first server start each day copies an existing database to outputs/backups before migration. Snapshots are private and retained until you remove them. Keep a separate copy off the machine. With War Lab stopped, use the following commands, substituting the snapshot filename.

~~~powershell
.\work\python\python.exe work/records.py backup
.\work\python\python.exe work/records.py restore outputs/backups/practice-YYYY-MM-DD.sqlite
~~~

Restore merges missing records, checks their IDs and keeps newer records. Browser history, settings and external layouts are separate.

Run .\work\python\python.exe tools/smoke.py on a stopped, configured profile to cold-start the offline worker, validate a batch and replay it through the practice API. The test uses a temporary database, leaves the browser closed and shuts down the test runtime.

For the optional browser test, install Playwright for Python in the development interpreter and have Chrome available. Run the same smoke command with `--browser`. It uses a disposable headless Chrome profile for the example, deployment map, Solo deployment, side-by-side review, export and history replay. The application and the default smoke test have no Playwright dependency.
