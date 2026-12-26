# War Lab

Rehearse Clash of Clans attacks at **Town Halls 9–19**. Watch a plan, practice each drop with timing cues, then try it from memory. War Lab runs on a Windows PC with a local Android worker. You play in the browser without signing in to a game account.

[Installation](INSTALL.md) · [Player guide](outputs/STATUS.md) · [CLI & API](outputs/AGENT.md) · [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md)

![War Lab deployment map showing the Dragon wave along the left side of the Citadel and the spell drops near the Town Hall](docs/images/deployment-map.png)

*The second Dragon goes down at 0:07.008. Select an order to find its tile, or use ↑ and ↓ to step through the attack.*

## Get started

You’ll need **Windows 11 x64**, hardware virtualization with an emulator accelerator, about **20 GiB** of free space, and an authorized copy of the **universal 19.32.4 APK**. Check the [package details and prerequisites](INSTALL.md#automated-install) before downloading dependencies. The game, artwork and personal saves stay out of this repository.

From a short, writable path in PowerShell, run the following commands. Replace the APK path with your own.

```powershell
git clone https://github.com/Violevo/war-lab.git
cd war-lab
.\Install.cmd -Apk "D:\Private\Clash.apk"
```

Once the installer reports a successful verification, run `.\outputs\Launch.cmd`. Keep the console open and use one practice tab. The first start can take a minute. Press **Ctrl+C** in the console to stop.

### Your first attack

Choose **Bases → TH9–19 → Load starter** for a practice layout and matching Dragon army. Open **Plans → Run and open example** to simulate the selected Town Hall’s drill, save it locally and unlock Watch and Guided. This loads the starter even if you have a custom base open.

The default TH15 Citadel keeps the [original Dragon orders](outputs/recommended.json). The other ten starters adapt Citadel to the buildings, merged defenses and levels available at each Town Hall. They are practice layouts with estimated levels. The following timing cues are for TH15.

**Upgrading an existing checkout?** [Rebuild the editor and building artwork](INSTALL.md#upgrading-town-hall-support) before starting practice.

| Mode | What to try |
| --- | --- |
| **Watch** | Follow the Queen at 9 o’clock. Look for the Blimp at 0:11 and the Warden ability at 0:16. |
| **Guided** | Wait for each cue, then click the ring. Hold to follow a wave. Tap the highlighted card for an ability. |
| **Solo** | Make the same entry without cues. Open **Compare deployment logs** afterward to see which drops moved or came late. |

**Plans → Deployment map** shows the saved orders. **Battle review → Deployment map** shows your actual inputs. **History** keeps the last 50 attempts in this browser.

## Rebuild a base

Use **Bases** to import a layout while keeping your army. Use **Editor** to change the defending Town Hall or **Army** to change the attacking side. The editor has two views of the same 44 × 44 layout. Use **Village** to match the screenshot angle and **Grid** for precise placement. Drag walls, move buildings with the arrow keys and export the geometry as JSON. In practice, open **Levels** to correct estimates and mark the buildings you’ve checked.

![The layout editor in Village view with 318 walls, 98 objects and the building inventory open](docs/images/layout-editor.png)

**Try the editor on its own.** With Python 3.12, run `python tools/build_editor.py` in a fresh checkout and open `outputs/Editor.html` in your browser. The editor works without an APK or emulator. If you provide `work/reference-original.png`, the generated HTML embeds that image. Keep the file private.

## Compare timings

With War Lab running, this PowerShell example changes just the Blimp launch time. Each row in the output refers to the same base, army and defense seed.

```powershell
function Invoke-WarLab { & .\work\python\python.exe .\outputs\agent.py @args }

$setup = Invoke-WarLab setup | ConvertFrom-Json
$runs = Invoke-WarLab batch $setup.setup outputs/recommended.json --sweep 21 second 9 11 13 | ConvertFrom-Json
$runs | Format-Table index, seed, stars, pct, accepted, unconfirmed, error
```

The [CLI guide](outputs/AGENT.md) covers checkpoints, hidden defenses, run exports and publishing a plan to your own practice library. A local agent can use the [optional War Lab skill](skills/war-lab/SKILL.md). The simulator makes no model calls.

## Reading a result

War Lab uses [Clash Battle Engine](https://github.com/NathanNT/clash-battle-engine) with a [pinned game build](game.json). The worker calculates damage and scores. The browser approximates animation and effects. A result belongs to that setup. Estimated levels, hidden traps, defending troops and later balance changes can all affect what happens in a real attack.

For startup problems, run `.\Install.cmd -Mode Doctor` and see [recovery and backups](INSTALL.md#diagnostics-and-repair). For development, start with the [portable checks](CONTRIBUTING.md#checks).

## License

War Lab is licensed under the [GNU General Public License v3.0](LICENSE) (`GPL-3.0-only`). Third-party dependencies and locally supplied game files retain their own terms.

War Lab is an unofficial fan project, unaffiliated with and unendorsed by Supercell. See [dependencies and assets](INSTALL.md#dependencies-and-assets).
