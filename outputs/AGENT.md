# War Lab for local agents

War Lab executes and measures the exact attack orders you provide. The agent reconstructs the base, decides what to test, interprets results and publishes selected runs. The service runs on this PC. A remote chat without local tool access cannot call it.

## Quick start in PowerShell

Use the project root. Start outputs/Launch.cmd once if the service is offline. Keep the server running. The CLI uses checkout-local Python and the standard library. The isolated profile uses port 8799 for browser and HTTP requests. The CLI detects this automatically. This reproducible example uses the supplied TH15 layout and reference army.

~~~powershell
function Invoke-WarLab { & .\work\python\python.exe .\outputs\agent.py @args }
$setup = Invoke-WarLab setup | ConvertFrom-Json
$setup.cards
$runs = Invoke-WarLab batch $setup.setup outputs/recommended.json --sweep 21 second 9 11 13 | ConvertFrom-Json
$runs | Format-Table index,seed,stars,pct,accepted,unconfirmed,run,error
Invoke-WarLab get run $runs[1].run --field frames.3750.pct
Invoke-WarLab list
~~~

The example changes only the Blimp launch time. To run the original once without a CLI, choose **Plans → Run and open example**. Index 21 refers to the original file's zero-based order position. Each result preserves the input index. Select the run yourself. Publishing makes it available in **Plans** on this computer. It sends nothing externally.

~~~powershell
Invoke-WarLab publish $runs[1].run "Left entry" --note "Deploy the Blimp at 0:11."
~~~

## Setups

- Use **Plans → Save current setup for agent** in the browser to obtain an ID. Reuse the ID directly in batch. Retrieve an existing setup with `Invoke-WarLab get setup $id`. Omitted layout means the bundled TH15 layout. Keep the bundled village and defender profile unchanged to reproduce saved runs.
- For new bases use `Invoke-WarLab setup --layout enemy.json --army army.json --items`. Omit --items for compact output. This validates placement and returns a setup ID, card IDs and any footprint adjustments. Paste the ID in **Plans → Load setup** to inspect the map before testing.
- Layout accepts the editor HTML or JSON. The preferred JSON shape is [walls, buildings, edge] with walls as [x,y] pairs and buildings as [code,size,x,y] on the 44×44 editor grid. Preserve the editor edge value. See Editor.html and the code map in backend.py. The older two-array format is also accepted. The service checks bounds, overlaps, supported objects and the TH15 profile. Counts, levels and the legality of an army for a particular account require separate review.
- Use the version 2 Home Village format in army.json. For catalogue data query [the local catalogue](http://127.0.0.1:8789/api/army-catalogue) and filter locally. Optional --config file accepts title, attacker (townHall and wardenMode), hidden, seed, layout, army and armyName. Defaults are TH15 air, hidden false, seed 101. Use JSON booleans. Store files in UTF-8.

## Exact plans and reports

A plan is an array of orders. This minimal example spends one Dragon.

~~~json
[{"second":0,"kind":"troop","source_id":4000008,"count":1,"x":1,"y":48}]
~~~

Use the exact card source_id type. Kinds include troop, hero, spell, siege, castle, hero_ability and siege_release. Activations reuse their deployed unit ID and can omit x and y. Count defaults to one. Deployments use integer simulation tiles 0–49, with the editor origin at (3,3). Screen left is near (1,48), top near (1,1). Use elapsed second or tick, with 16 ms per tick and 11250 ticks per battle. Seconds round up to the next tick. Orders are sorted stably. Use tick alone when editing a normalized order to avoid conflicts.

- Batch accepts multiple files or a JSON object with a plans array. Optional --sweep changes one order's second, tick, count, x or y over explicit integer values. Optional --hidden --seeds 101 102 103 adds estimated missing defenses. Seeds alone preserve the setup's hidden flag. Use at most 256 battles per call, 1,000 commands per plan and 100 commands per tick. Counts expand before these limits are checked. Seeds must be integers from 0 through 99999.
- Results include stars, destruction percentage, accepted commands, observed end tick and progress. Tick is when the worker observed the result, not an exact clear time. Invalid, rejected or unreached orders return errors without a score. Only complete runs without rejections can be published. The `accepted` count includes queued commands. Its `unconfirmed` subset counts commands without an individual receipt, including multi-command waves on the same tick. Older runs may lack this field. For order errors, inputOrders gives zero-based indices in your original array. Compilation and native failures also include sortedOrders in chronological order. The stage field identifies input, compile or native rejection.
- Default checkpoint ticks represent 60, 90, 120 and 150 seconds. Override with --ticks followed by up to 32 integers. Only reached checkpoints are retained. To diagnose a failure use `get run RUN_ID --field frames.3750`. Actors begin with ID, type, x, y, HP and max HP. Divide x and y by 512 for tiles. Damaged building rows contain item index, HP and max HP. Use --field plan to retrieve replayable orders. Redirect to a file with PowerShell 7 for reuse.
- Runs, setups, checkpoints and published plans persist in practice.sqlite. Identical records reuse IDs. No model is called by simulation or practice. Local HTTP clients can POST JSON to /lab/agent using the operations in agent.py. Batch evaluation uses an independent native session and leaves browser practice intact. Avoid simultaneous browser practice tabs.
- Current limitations include inferred TH15 defender levels, guessed hidden placements and approximate visuals. Guided input can introduce small timing differences when multiple different cards are due on the same tick. Use Watch for exact scheduled playback. A simulated triple is conditional on the setup.


## Per-object levels

The external agent estimates levels from the supplied screenshot. War Lab performs no visual inference. For the bundled TH15 village, reference-levels.json holds the new estimates. Explicit custom layouts default to the TH15 type profile unless levels are provided. Never assume an estimate is confirmed.

In setup --config, levels is an object mapping "x,y" to an integer level at the top-left editor tile, before the simulation border. For example, {"levels":{"10,16":20},"confirmed":[]} edits one Archer Tower. Supplying levels replaces the bundled estimate map, so start from a saved setup or copy reference-levels.json to keep the rest. The optional confirmed array contains coordinate strings verified by the user. Use setup --items to check the resulting placements. The local /art/levels.json catalogue lists available building and wall artwork. Town Hall stays at 15. Hidden defenses, flags and traps are outside the visible level editor.

Use Plans → Save current setup for agent after making edits. The legacy editor layout file contains geometry only. Keep the saved setup ID or export its setup JSON to retain levels. After levels change, rerun the exact orders against the new setup and publish a new plan. Previous saved runs remain attached to their original levels.

## Discover the running version and take evidence with you

`Invoke-WarLab info` returns the API version, game build, pinned engine revision, batch limits and catalogue URLs for this profile. The catalogue and setup cards are the live reference for supported inputs. The example above illustrates the interface and carries no recommendation about current strategy.

`Invoke-WarLab export RUN_ID OTHER_RUN_ID` returns a JSON object with runs and setups keyed by ID. It includes checkpoint frames and normalized orders without scoring or sorting the alternatives. Each batch row identifies its effective setup, including any requested overrides. Historical runs may lack build metadata. Keep exports private since they can include base layouts and armies.
