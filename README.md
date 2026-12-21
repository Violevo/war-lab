# War Lab

A local Windows practice environment for reconstructed Town Hall 15 bases. An external agent proposes deployment orders. War Lab runs those orders against a pinned native battle engine and lets the player rehearse the result.

[Player guide](outputs/STATUS.md) · [Agent API and examples](outputs/AGENT.md) · [Installation](INSTALL.md) · [Architecture](ARCHITECTURE.md)

## First installation

On Windows x64, run `.\Install.cmd -Apk "D:\Private\Clash.apk"` from the project root. See [installation and recovery](INSTALL.md) for prerequisites, isolation and repair. [AGENTS.md](AGENTS.md) is the starting point for local agents.

## On a configured PC

1. Run [Launch.cmd](outputs/Launch.cmd). Keep its console open. The launcher opens [War Lab](http://127.0.0.1:8789/lab) when the offline emulator is ready.
2. Import a layout or use the base editor. Check the **Levels** panel and choose an **Army**.
3. Open **Plans** to share the setup ID with a local agent. Without a published plan you can practice in **Solo**.
4. Open a published plan to restore its particular base, army and defense settings. Use **Watch**, then **Guided**, then **Solo**. **History** keeps recent attempts in the browser.

The repository is source-only. On a fresh machine follow [Installation](INSTALL.md) first. Game binaries, generated artwork, the reference screenshot, emulator images and saved practice records stay local.

## What a score means

A score describes a particular simulation on game build 19.32.4. The sample defense levels are visual estimates. Trap scenarios, defensive settings and reinforcements can differ from the real base. Guided mode helps with placement and timing. Solo and a real mobile attack can still differ in input latency, rendering and behavior.

The site makes no model calls. Strategy, screenshot interpretation, selection of test cases and recommendations belong to the external agent. The included Dragon orders are an example with an assumed army.

## Development

Run the portable tests from the repository root with Python 3.12. They use temporary storage and require no game assets.

~~~powershell
python -m unittest discover -s tests -v
node --check outputs/lab.js
Get-ChildItem outputs/ui/*.js | ForEach-Object { node --check $_.FullName }
~~~

Use Ruff for Python and Prettier for the browser sources. Edit the editor template, then run `python tools/build_editor.py` to rebuild the local standalone editor. Keep the generated file and its embedded screenshot out of Git.

Unofficial project. No affiliation with Supercell. See [dependency and asset notes](INSTALL.md#dependencies-and-assets).

## Agent skill

[War Lab skill](skills/war-lab/SKILL.md) is optional. Point an agent at the file or copy its folder into a skill directory. The [interface guide](outputs/AGENT.md) stays with the checkout so the skill can follow the installed version.

Run .\tools\check.ps1 from the checkout root with Python 3.12 and Node installed. GitHub Actions runs this same command on Windows for pushes and pull requests. The [native smoke test](tools/smoke.py) runs separately on a configured PC.
