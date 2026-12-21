# War Lab agent guide

Start in the repository root. Read [INSTALL.md](INSTALL.md) for provisioning, [ARCHITECTURE.md](ARCHITECTURE.md) before changing runtime code, and [outputs/AGENT.md](outputs/AGENT.md) before proposing attacks.

## Restore and verify

- Use a short, writable path on Windows x64 with hardware virtualization. Git, curl, tar and Windows PowerShell are prerequisites. Supply the authorized universal game APK locally. Never commit packages, generated media, saves or credentials.
- Run `Install.cmd -Apk "C:\path\Clash.apk"` in a new checkout. Add `-Isolated` for a separate test clone alongside a running installation. This persists in work/isolated.flag. Never share an AVD, SDK, database or browser origin between running instances.
- Check dependencies with `Install.cmd -Mode Doctor`. Stop only this instance before `Install.cmd -Mode Repair`. Preserve user files and dependency checkouts with local changes. Review the most recent outputs/runs folder and verify both replay matching and interactive command acceptance.
- Launch outputs/Launch.cmd. Normal HTTP port is 8789. Isolated port is 8799. The CLI selects the checkout's port automatically. Use a single practice tab. A clean clone has no published plans. Follow the agent guide to simulate and publish the example if desired.

## Ownership and tests

The agent interprets screenshots, assigns estimated levels, designs orders and chooses recommendations. The app simulates exactly the submitted inputs. Label uncertainty and keep scores tied to their setup. Never infer a win probability from a few simulations.

Run the portable and upstream suites from INSTALL.md. On runtime changes, verify cold launch, a real batch and interactive playback. Do not alter the user's active practice session to test a different checkout. Review git status and staged paths before pushing.
