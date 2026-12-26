# Architecture

## Boundaries

~~~mermaid
flowchart LR
    A[External agent] --> C[CLI or local HTTP]
    C --> T[Setup and batch adapter]
    T --> S[(SQLite)]
    T --> W[Independent simulation session]
    B[Browser] --> H[Local viewer]
    H --> S
    H --> P[Interactive session]
    W --> R[ReplayPool]
    P --> R
    R --> D[Offline Android worker]
~~~

- **Runtime** — [setup.py](work/setup.py) selects a dedicated Android environment. [launch.py](work/launch.py) starts and checks the server. [lab.py](work/lab.py) subclasses the upstream viewer and uses its server entry point on loopback. The engine provides native simulation and the army catalogue.
- **Practice** — one browser world owns a live worker lease. A lock serializes practice requests. Preparing a new base validates a candidate before replacing the previous world. Session IDs protect against commands from a stale tab. An independent batch lock serializes agent batches and leaves the other worker available for practice.
- **Agent** — [agent.py](outputs/agent.py) is a standard-library CLI. [toolkit.py](work/toolkit.py) validates, normalizes and runs only submitted orders. A plan can be published only after all inputs were accepted. The worker queues simultaneous commands without individual receipts. These count toward both `accepted` and `unconfirmed`. Failures remain errors. No automatic optimizer runs on setup changes.
- **Storage** — [records.py](work/records.py) stores immutable setup, run and plan documents in a local SQLite file. IDs derive from canonical JSON and record kind. Keep serialization stable. Plans are associated with a fingerprint of the effective setup. The browser separately stores the last setup and up to 50 attempts.
- **Browser** — [lab.js](outputs/lab.js) coordinates playback and input. [ui](outputs/ui) separates canvas drawing, dialogs, review, level editing and styling. Scripts share a single page scope and initialize on DOMContentLoaded. The renderer interpolates native state and approximates effects. It does not calculate damage. The [deployment map](outputs/ui/deployment-map.js) uses the same tile projection to show plans and attempt logs on the starting layout without reading game artwork.
- **Editor** — [backend.py](outputs/backend.py) translates editor objects into engine footprints and provides the standalone reference diagnostic. The generated editor retains geometry. Level overrides and verification flags belong to the setup, keyed by editor origin.

## Town Hall profiles

[Home Village profiles](work/town_halls.py) read the pinned local database. Empty Town Hall count and unlock cells inherit the previous row. Available building levels cap the level editor and native inputs. The starter builder consumes merged components, reuses Citadel footprints and trims outer walls for smaller villages. Imported placements keep their coordinates. Users review counts and merge legality on custom layouts.

The original TH15 fixture and type defaults remain separate. Other starters materialize their layout and army when saved. The Town Hall placement is part of the existing fingerprint. The attacker has its own Town Hall, and worker preparation receives both independently.

## Coordinates and time

The editor uses a 44 × 44 grid. Simulation tiles add a three-tile border on each side. Deployment coordinates are zero-based integers. The canvas projects tile centers onto an isometric diamond. One engine tick is 16 ms. Commands at the same tick retain input order. The practice clock caps elapsed catch-up to avoid large jumps after browser stalls.

## Troop playback

`work/motion.py` combines level assignments, animation tables and local
directional clips. It preserves each frame's origin, scale, rate and embedded
shadow. Troops use the building projection of two source pixels per canvas
unit. `work/pose.py` makes procedural walk, idle and attack poses for the
supported hero and pet models. Their body sizes and flight heights are estimates.

The renderer tracks movement, team, target and flight by actor ID. It uses
distance for ground strides and interpolated ticks for flight and attacks.
Stationary target locks and catalogue attack periods estimate gestures.
A new projectile can align the release frame when its type and origin point
to one shooter. Breath, beams, projectile heights and timing are visual
approximations. Only the worker supplies damage and results.

## Change checks

1. Run the [portable checks](CONTRIBUTING.md#checks).
2. On a configured PC run the three upstream suites in INSTALL.md.
3. Use the agent guide to prepare the sample and submit the example orders. Confirm accepted inputs and inspect any rejected commands. Check that invalid coordinates produce an error.
4. Open a published plan. Verify editor round-trip, a single level edit, bulk walls, replay and manual deployment. Changes to levels must invalidate stale plan matches.
5. Review the staged file list. Exclude packages, extracted media, reference screenshots, logs, generated build products, credentials and personal histories.

The local service is intended for one trusted machine. Keep it on loopback. There is no remote authentication layer.

## Updating the game

The game.json manifest pins the supported package and engine. The installer, artwork check, diagnostic, setup fingerprint and agent interface read it. A pin change alone does not establish compatibility. Validate the schema, catalogue, level map, coordinate rules, tick duration and native bridge on an isolated checkout. Recheck the fixture and refresh the guides with observed behavior. Keep historical evidence tied to its original version. If an engine-only change alters results, revise the practice fingerprint before publishing new plans.
