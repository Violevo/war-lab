# War Lab | Local practice guide

**Practice supports TH9 through TH19.** Double-click [Launch.cmd](Launch.cmd), keep the window open and use [War Lab](http://127.0.0.1:8789/lab). Cold startup may take a minute. Keep the outputs and work folders together. Use one active practice tab at a time. Opening a second session replaces the first. Keep the tab in the foreground for accurate pacing.

## Choose a Town Hall

In **Bases**, select the defending Town Hall and **Load starter** to open Citadel with a matching Dragon army. Each starter has its own example in **Plans**. An example always loads the starter for that level. Use Solo or publish orders for your own setup to keep a custom layout.

To practice a different matchup, use **Army** to choose an attacking Town Hall and army independently. Choosing a starter army sets its attacker level. Editing only the attacker number keeps your troop choices and levels. Check their availability against your account. The optional trap and Tesla estimates use the defender’s unlocks, counts and seed.

Use **Editor** to change the defending Town Hall on the existing geometry. Replace unavailable buildings or choose **Clear to Town Hall** to start a blank layout. Applying a different Town Hall resets level edits and confirmations. Use **Plans → Save current setup for agent** first to keep the old setup. Layout JSON and editable HTML retain the Town Hall and positions. Only setup saves preserve level edits.

## First session at TH15

1. Start with the included layout and [reference army](army.json). In **Army**, check levels, equipment, pets, siege, garrison and donated spells against your account. The preset is a near-max TH15 example. No account was accessed. Use **Army editor** to save an army, select it and apply it, or import a version 2 Home Village army JSON. Export a copy after changing donations.
2. Choose **Plans → Run and open example** to simulate the bundled orders and save **Dragons · Left entry** locally. You can also open any previously published plan. Opening a plan restores its base, army and defense settings. Choose **Save current setup for agent** to share an ID with a local agent, or paste an ID to load a reconstructed base. New setups without a plan open in Solo. See the [agent guide](AGENT.md).
3. **Watch** the 9 o’clock entry. The Queen opens on the left. Activate her at 0:01, deploy the Duke at 0:02 and Baby Dragon at 0:03, then follow the Balloon and Dragon waves. Watch the Blimp at 0:11 and Warden ability at 0:16. The timeline uses elapsed time. See [recommended.json](recommended.json) for exact orders.
4. **Guided** pauses at each cue and preselects the card. Click the ring, hold to follow a wave or tap the illuminated ability card. Close inputs within two tiles snap to the plan.
5. **Solo** removes cues. Select a card and click the field. Number keys select troops, Z selects the siege machine, Q W E R select heroes and A S D F select spells. Use the same key again to activate a deployed hero or release the siege payload. Wheel zooms and right-drag pans. Use Space to pause outside Solo.
6. Open **Compare deployment logs** to see the plan and actual inputs at each tick. History shows your latest Solo scores and keeps up to 50 attempts in this browser. **Export setup and attempts** saves the current setup and its matching attempts as a private JSON file for agent review.

The embedded base editor accepts the existing corrected editor layout. The installer builds a separate compatible copy at `outputs/Editor.html`. Export browser-local edits from the original editor to transfer them. Keep the original files as backups. Unsupported labels and overlapping placements can prevent conversion.

## Read the deployment map

In **Plans**, open **Deployment map** to inspect the loaded plan. In **Battle review**, the same button shows the inputs from the attempt you just finished. Select an order or use ↑ and ↓ to move the crosshair. Green dots mark deployment tiles and purple circles mark spell centers. Card activations have no tile. The map shows the starting layout and omits hidden defenses. Hover over a building for its name and level.

The timer in the list shows elapsed time to the nearest 16 ms engine tick. Multiple units in a single order share one row. The worker can accept an entire wave without confirming every placement separately. Battle review shows how many inputs lacked individual confirmation.

## Archived benchmark before the agent refactor

The direct verification finalized at three stars and 100% destruction. The recording matched on replay. ReplayPool accepted a live level 90 Queen at tick zero at (1.5, 48.5). The local recording can be inspected in the [engine viewer](http://127.0.0.1:8789/).

144 simulated battles used the reference army. Each row tested 24 deployment variants.

| Defense | Three stars | Recommended entry |
| --- | ---: | ---: |
| Reconstructed layout, seed 101 | 24 | 100% |
| Estimated hidden defenses, seed 101 | 14 | 100% |
| Seed 102 | 17 | 100% |
| Seed 103 | 11 | 100% |
| Seed 104 | 12 | 100% |
| Seed 105 | 11 | 100% |

Nine plans cleared all five estimated scenarios. Each added 49 inferred objects to this base. These are sensitivity tests. They cannot establish a probability of winning a clan war.

## Accuracy and scope

- [Clash Battle Engine](https://github.com/NathanNT/clash-battle-engine) revision 7fcd852 drives combat using the supplied 19.32.4 game runtime. Live commands use the native worker. No connection to a live game or account is required. Future balance changes may differ.
- The reconstructed base has 318 walls and 98 other entries. Levels, defense modes, defenders and missing hidden objects are assumptions. The conversion maps B.O.B’s Hut to its 2×2 engine footprint at the same origin and retains the three Bomb Tower labels. Review [defender.json](defender.json) before drawing conclusions. The other starters adapt this geometry using the local game tables. Their layouts and sample orders are for practice. No account or war outcome is implied.
- You or a local agent choose which orders to run. War Lab runs only requested tests. Changing a base or army does not launch simulations. The saved example uses the revised screenshot estimates. The editor exposes the engine catalogue. Every army, level and interaction has not been individually verified. Donated spells sharing a spell ID use the camp level.
- Battlefield graphics use local artwork from the supplied package with separate building and unit rendering. Some animations, facings, level variants, trap reveals and effects are approximations. Less common assets may use simplified representations. [SC Studio](https://github.com/rawnullbyte/SC-Studio) was used for asset tooling. Preserve local licenses in work/engine and work/sc. Keep game files and derived art private. Unofficial project, unaffiliated with Supercell.

## Verification and troubleshooting

The local installation report records the package hash, database, runtime, Android connectivity checks and native results. The dedicated Dadz emulator uses Android API 34 x86_64, emulator port 5584 and private ADB port 5041. The worker was built with NDK r30. The live-clock, preview and recorded-replay suites passed 31 tests. Browser checks covered guided deployment through 100%, Solo, history playback, editor access and custom army import.

Use Ctrl+C in the launcher window to stop the local service. If launch fails, inspect work/launch.log and work/boot.log. [Verify.cmd](Verify.cmd) is a diagnostic for the original fixture and requires the service to be stopped. It uses the same port. Use the [smoke test](../tools/smoke.py) to compare the current example with interactive playback.

## Inspect a base

Before starting an attack, select **View base** next to the zoom buttons to
fill the window. Drag to pan, scroll to zoom and select the percentage to
recenter. The grid outlines the 44 × 44 buildable area. **Esc** or **Exit view**
returns to the previous camera and grid. From **Levels**, the viewer includes
unapplied changes. Inspecting the base cannot deploy troops.

The viewer uses the reconstructed building types and levels. Full stores,
lighting and turret directions are illustrative. Live practice uses the same
terrain and buildings, with a 50 × 50 grid that includes the deployment border.

## Screenshot-based level revision

Use **Plans → Run and open example** to load the current estimates. Use **Levels** to click a building, Shift-click matching pieces or choose **All of type**. Choose a level, optionally mark it confirmed, press **Set level**, then **Apply levels**. The editor shows changed artwork before applying. Level changes are stored in War Lab setup data separately from the standalone editor geometry.

The new default assumes level 15 walls, level 20 Archer Towers, level 12 Air Defenses and other visual estimates in reference-levels.json. Exact levels, occupied hero flags, defending troops, hidden traps and combat modes cannot all be determined from the screenshot. The updated 41-input example cleared the revised layout and five optional estimated trap sets, seeds 101–105. The previous 144-battle benchmark used different level assumptions.
