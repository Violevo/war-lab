"use strict";
function library() {
  const halls = Array.from({ length: 11 }, (_, i) => i + 9);
  modalBox(
    "Choose a base",
    `<b>Defender Town Hall</b>
    <div class="hallPicker" role="group" aria-label="Defender Town Hall">
      ${halls.map((th) => `<button data-th="${th}" aria-pressed="false"><img alt="" src="/art/${levelArt["Town Hall"][th]}.webp">TH${th}</button>`).join("")}
    </div>
    <div class="card">
      <b id="starterTitle"></b>
      <p>Start with an editable practice base and a matching Dragon army. Levels are estimates.</p>
      <button class="green wide" id="starter">Load starter</button>
    </div>
    <b>Use your own layout</b>
    <p>Import editor JSON or HTML and keep your current army. Older files use the Town Hall selected above.</p>
    <input aria-label="Layout" class="wide" id=file type=file accept=".json,.html">
    <p id="baseError" role="alert"></p>`,
  );
  let selected;
  const choices = modal.querySelectorAll("[data-th]");
  function choose(th) {
    selected = th;
    for (const button of choices) {
      const active = +button.dataset.th === th;
      button.setAttribute("aria-pressed", active);
      button.classList.toggle("primary", active);
    }
    $("starterTitle").textContent = "TH" + th + " · Citadel";
  }
  choose(session.defenderTownHall);
  for (const button of choices)
    button.onclick = () => choose(+button.dataset.th);
  $("starter").onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const { setup } = await agent("setup", {
        config: { defenderTownHall: selected },
      });
      const config = await agent("get", { kind: "setup", id: setup });
      if (!modal.open || !button.isConnected) return;
      modal.close();
      await prepare(config);
    } catch (e) {
      if (button.isConnected) $("baseError").textContent = e.message;
      button.disabled = false;
    }
  };
  $("file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const s = await f.text(),
        m = s.match(/<script type="application\/json" id="seed">([^<]+)/i);
      const data = m ? JSON.parse(m[1]).current : JSON.parse(s);
      if (!Array.isArray(data) || ![2, 3, 4].includes(data.length))
        throw Error("Choose a War Lab layout file.");
      const th = data.length === 4 ? data[3] : selected;
      if (!halls.includes(th)) throw Error("Unsupported defender Town Hall.");
      if (!modal.open || !e.target.isConnected) return;
      modal.close();
      await prepare({
        ...cfg,
        defenderTownHall: th,
        layout: JSON.stringify(data),
        levels: {},
        confirmed: [],
        planId: null,
        title: f.name.split(".")[0].slice(0, 30),
      });
    } catch (error) {
      e.target.value = "";
      if (e.target.isConnected) $("baseError").textContent = error.message;
    }
  };
}
function editor() {
  modalBox(
    "Base editor",
    '<iframe title="Base editor" id=ed src="/editor"></iframe><button id=use class="primary wide">Use edited layout</button>',
    true,
  );
  $("ed").onload = () => {
    let w = $("ed").contentWindow;
    if (!w.lockedBuildings) {
      $("use").textContent = "Rebuild Editor.html with tools/build_editor.py";
      return;
    }
    bindMotion(w.document);
    sound.bindControls(w.document);
    const layout = cfg.layout
      ? JSON.parse(cfg.layout)
      : JSON.parse(w.document.getElementById("seed").textContent).current;
    w.unpack(layout, session.defenderTownHall);
    // The editor migrates two-array layouts to zero-based origins on unpack.
    originalLayout = w.pack();
    if (cfg.layout) w.withoutReference();
    w.ui();
    w.resize();
    $("use").disabled = false;
  };
  $("use").disabled = true;
  $("use").onclick = () => {
    const w = $("ed").contentWindow;
    const layout = w.pack();
    const th = JSON.parse(layout)[3];
    const locked = w.lockedBuildings();
    if (locked.length) {
      alert(
        "Remove or replace these buildings before using TH" +
          th +
          " · " +
          locked.join(", "),
      );
      return;
    }
    const changed = th !== session.defenderTownHall;
    if (
      changed &&
      !confirm(
        "Switch the defender to TH" +
          th +
          " and reset level edits and confirmations? Your army stays the same.",
      )
    )
      return;
    modal.close();
    prepare({
      ...cfg,
      layout,
      defenderTownHall: th,
      ...(changed ? { levels: {}, confirmed: [] } : revisedLayout(layout)),
      planId: null,
      title: "Edited base",
    });
  };
}
async function roster() {
  const [savedArmies, starters] = await Promise.all([
    api("/api/army-library"),
    api("/starter-armies"),
  ]);
  const saved = [...starters, ...savedArmies];
  let current = saved.findIndex((a) => a.townHall === 15);
  if (cfg.army) {
    // Saved records sort object keys. Preserve unit order when comparing armies.
    const signature = (army) =>
      JSON.stringify(army, (key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
            )
          : value,
      );
    const active = signature(cfg.army);
    current = saved.findIndex(
      (a) =>
        (a.name === cfg.armyName || a.townHall) &&
        signature(a.document) === active,
    );
    if (current < 0)
      current =
        saved.push({
          name: cfg.armyName || "Loaded army",
          document: cfg.army,
        }) - 1;
  }
  const selectedArmy = () => saved[+$("army").value];
  modalBox(
    "Army setup",
    `<div class="row loadoutPicker">
       <select class="sp" aria-label="Army" id="army">
         ${saved.map((a, i) => `<option value="${i}" ${i === current ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
       </select>
       <button id="edit" title="Save a loadout in the army editor">Army editor</button>
     </div>
     <div id="details"></div>
     <div class="settings row">
       <label>Attacker TH<input id="th" type="number" min="4" max="19" value="${esc(cfg.attacker.townHall)}"></label>
       <label>Warden<select id="wm"><option>air</option><option>ground</option></select></label>
       <label>Defense seed<input type="number" min="0" max="99999" id="seed" value="${esc(cfg.seed)}"></label>
     </div>
     <label class="row"><input id="hiddenMode" type="checkbox" ${cfg.hidden ? "checked" : ""}>Estimate missing traps & Teslas</label>
     <small>These TH${session.defenderTownHall} estimates vary by seed and stay separate from your editor file.</small>
     <details>
       <summary>Clan Castle spells</summary>
       <div id="donations"></div>
       <button id="extra">+ Add donated spell</button>
     </details>
     <div class="row armyActions">
       <button id="loadJSON">Import army</button>
       <button id="saveJSON">Export army</button>
       <input type="file" hidden id="armyfile" accept=".json">
       <button id="apply" class="green sp"><svg aria-hidden="true"><use href="#swords"/></svg>Apply setup</button>
     </div>`,
  );
  $("wm").value = cfg.attacker.wardenMode;
  let donated = [];
  function spells() {
    $("donations").innerHTML = donated
      .map(
        (q, i) =>
          "<div class=row><select class=sp>" +
          cat.spells
            .map(
              (r) =>
                '<option value="' +
                r.id +
                '" ' +
                (q.id === r.id ? "selected" : "") +
                ">" +
                esc(r.name) +
                "</option>",
            )
            .join("") +
          '</select><input title="Level" type=number min=1 value="' +
          esc(q.level) +
          '"><input title="Count" type=number min=1 max=3 value="' +
          esc(q.count) +
          '"><button class="red" aria-label="Remove spell">×</button></div>',
      )
      .join("");
    [...$("donations").children].forEach((row, i) => {
      let [name, lvl, num, remove] = row.children;
      name.onchange = () => {
        donated[i].id = +name.value;
        lvl.value = donated[i].level = cat.spells
          .find((s) => s.id == name.value)
          .levels.at(-1);
        showLoadout();
      };
      lvl.oninput = num.oninput = () => {
        donated[i].level = +lvl.value;
        donated[i].count = +num.value;
        showLoadout();
      };
      remove.onclick = () => {
        donated.splice(i, 1);
        spells();
      };
    });
    showLoadout();
  }
  $("extra").onclick = () => {
    if (donated.length < 3) {
      donated.push({ id: 26000005, level: 7, count: 1 });
      spells();
    }
  };
  function chosen() {
    let a = clone(selectedArmy().document);
    if (donated.length || a.castle)
      a.castle = { ...a.castle, spells: clone(donated) };
    return a;
  }
  $("loadJSON").onclick = () => $("armyfile").click();
  $("armyfile").onchange = async (e) => {
    let f = e.target.files[0];
    if (!f) return;
    try {
      let a = JSON.parse(await f.text());
      a = a.document || a;
      if (a.format_version !== 2)
        throw Error("Choose a version 2 Home Village army.");
      await api("/api/army", { composition: a });
      let i = saved.push({ name: f.name, document: a }) - 1;
      $("army").add(new Option(f.name, String(i)));
      $("army").value = i;
      details();
    } catch (e) {
      alert(e.message);
    }
  };
  $("saveJSON").onclick = () => {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(chosen(), null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "War-Lab-army.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  function details() {
    let a = selectedArmy().document;
    donated = clone(a.castle?.spells || []);
    spells();
    $("details")
      .querySelectorAll(".heroCard, .shelf")
      .forEach((item, index) => {
        animateUI(
          item,
          [
            { opacity: 0, translate: "0 12px" },
            { opacity: 1, translate: "0 -2px", offset: 0.73 },
            { opacity: 1, translate: "0 0" },
          ],
          210,
          index * 25,
        );
      });
  }
  function showLoadout() {
    const a = selectedArmy().document;
    const inventory = (items, kind) =>
      items
        .map((item) => {
          const name = esc(units[item.id]?.name || item.id);
          const icon =
            portraits[item.id] || (units[item.id] && "i" + units[item.id].id);
          const title = name + " · Level " + esc(item.level);
          return `<div class="inventoryItem ${kind}" tabindex="0" title="${title}">
        ${icon ? `<img src="/art/${esc(icon)}.webp" alt="" onerror="this.hidden=true">` : ""}
        ${item.count ? `<b class="outlined">x${esc(item.count)}</b>` : ""}
        <i class="levelBadge outlined">${esc(item.level)}</i>
        <span class="itemName">${name}</span>
      </div>`;
        })
        .join("");
    const heroes = (a.heroes || [])
      .map((hero) => {
        const art = portraits[hero.id] || "i" + units[hero.id]?.id;
        return `<div class="heroCard">
        <div class="portrait">
          <img src="/art/${esc(art)}.webp" alt="" onerror="this.hidden=true">
          <i class="levelBadge outlined">${esc(hero.level)}</i>
          <b class="outlined">${esc(hero.id)}</b>
        </div>
        ${hero.pet ? inventory([hero.pet], "pet") : ""}
        <div class="gear">${inventory(hero.equipment || [], "equipment")}</div>
      </div>`;
      })
      .join("");
    const reinforcements = [
      ...(a.castle?.units || []),
      ...donated,
      ...(a.sieges || []).flatMap((r) => r.garrison || []),
    ];
    const shelf = (title, content) => `<div class="shelf">
      <h3 class="outlined">${title}</h3>
      <div class="slots">${content || "<small>None</small>"}</div>
    </div>`;
    $("details").innerHTML = `
      ${
        heroes
          ? `<div class="heroes"><h3 class="outlined">Heroes · ${a.heroes.length}</h3>
      <div class="lineup">${heroes}</div></div>`
          : ""
      }
      <div class="squad">
        ${shelf("Troops", inventory(a.units || [], "troop"))}
        <div class="support">
          ${shelf("Spells", inventory(a.spells || [], "spell"))}
          ${shelf("Siege", inventory(a.sieges || [], "siege"))}
        </div>
        ${shelf("Reinforcements", inventory(reinforcements, "reinforcement"))}
      </div>`;
  }

  $("army").onchange = () => {
    if (selectedArmy().townHall) $("th").value = selectedArmy().townHall;
    details();
  };
  details();
  $("edit").onclick = () => {
    modalBox(
      "Army editor",
      '<iframe title="Army editor" src="/army-editor"></iframe><button class="primary wide" onclick="roster()">Return to saved armies</button>',
      true,
    );
    modal.querySelector("iframe").onload = themeArmyEditor;
  };
  $("apply").onclick = () => {
    let a = selectedArmy(),
      army = chosen(),
      edited = JSON.stringify(army) !== JSON.stringify(a.document),
      opt = {
        ...cfg,
        army,
        armyName: edited ? "Edited loadout" : a.name,
        attacker: { townHall: +$("th").value, wardenMode: $("wm").value },
        hidden: $("hiddenMode").checked,
        seed: +$("seed").value,
      };
    modal.close();
    prepare(opt);
  };
}
// Keep the theme scoped to this frame, without changing the viewer's saved settings.
function themeArmyEditor(event) {
  const doc = event.target.contentDocument;
  if (doc) {
    bindMotion(doc);
    sound.bindControls(doc);
  }
  const gallery = doc?.getElementById("army-items");
  if (!gallery) return;
  doc.documentElement.dataset.theme = "clash";

  // The offline catalogue uses category icons when it has no portrait URL.
  // Keep that fallback until the corresponding local portrait loads.
  function portraits() {
    for (const icon of gallery.querySelectorAll(".army-portrait-icon")) {
      const id = icon.closest("[data-id]")?.dataset.id;
      const item = units[id];
      if (!item) continue;
      const image = doc.createElement("img");
      image.alt = "";
      image.onload = () => icon.replaceWith(image);
      image.src = "/art/i" + item.id + ".webp";
    }
  }
  portraits();
  // Filtering replaces the list, while image swaps only affect its descendants.
  new MutationObserver(portraits).observe(gallery, { childList: true });
}
function help() {
  modalBox(
    "Field manual",
    "<p>Watch runs the plan through the offline worker. Guided waits for each cue. Click or hold at the target to follow a wave. Inputs within two tiles snap to the plan. Solo runs without cues. Tap hero cards a second time to activate abilities.</p><p>Wheel to zoom. Right-drag to pan. Numbers select troops, Z selects siege, Q W E R select heroes, and A S D F select spells. Press the same key again for a hero ability or siege release. The side panel uses elapsed time.</p><p>Reconstructed levels and defense settings are estimates. Use Army to test seeded estimates for missing traps and Teslas. Solo conceals these markers. Open Plans to load a published attack or save your setup for an agent. Results are conditional on this layout, build and defense seed.</p><small>Unofficial and not endorsed by Supercell. Uses Clash Battle Engine and locally supplied files.</small>",
  );
}
