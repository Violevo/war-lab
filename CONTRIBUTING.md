# Contributing to War Lab

Start with [the architecture](ARCHITECTURE.md) for the browser, local service and worker boundaries. For a bug report, include the Windows version, browser, game build, steps to reproduce and what you expected to happen. Use the bundled example where possible. Remove names, absolute paths, account details and personal layouts from anything you share.

## Checks

Run the portable suite from the repository root with Python 3.12 and Node.js 24. No Android tools or game files are needed. On Windows the script prefers the checkout’s embedded Python if present.

```powershell
.\tools\check.ps1
```

This runs the Python and Node tests, checks browser script syntax and scans Git’s file list for common private artifacts. The same script runs on Windows in GitHub Actions. Use Ruff for Python and Prettier for browser code. Edit `outputs/editor.template.html` and regenerate the local copy with `python tools/build_editor.py`.

For changes to native sessions, replay, storage or practice, use a [configured checkout](INSTALL.md). Stop that profile first. Leave other profiles alone.

```powershell
.\Install.cmd -Mode Doctor
.\work\python\python.exe -X utf8 -m unittest test_live_clock test_recorded_replay test_preview
.\work\python\python.exe -X utf8 tools/smoke.py --halls
```

The smoke test starts a private worker with a temporary database. It checks an invalid order, level changes, a batch and the same sequence through interactive playback. The `--halls` option repeats batch and interactive playback on all eleven starters with and without estimated defenses and verifies setup round trips. Add `--browser` with Chrome and Python Playwright installed for the example, deployment map, Solo controls, review, export and history replay.

## Release review

- Check `git status --short`, `git diff --check` and `git diff --cached --name-only`. Review new files as well as tracked changes. Package only reviewed source files.
- Keep APKs, SDKs, extracted media, private screenshots, logs, browser exports, credentials and practice databases outside Git. The file check catches common names and extensions. It cannot identify private content inside a source file or screenshot.
- Use the bundled layout and a fresh browser profile for documentation screenshots. Capture only the schematic deployment map and the editor without a reference image. Inspect every capture before adding it.
- Verify README links in a clean copy. Check that the example opens with an empty practice library and compare the batch result with interactive playback. Record the build, setup, seed and any orders without individual confirmation.
