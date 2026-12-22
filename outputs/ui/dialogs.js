"use strict";
function library() {
  modalBox(
    "Import base",
    '<p>Choose a 44 × 44 editor layout or an editable HTML save. Levels default to the TH15 profile.</p><input aria-label="Layout" id=file type=file accept=".json,.html"><br><br><button onclick="modal.close();prepare({...cfg,layout:null,levels:referenceLevels,confirmed:[],title:\'TH15 · Citadel\'})">Restore original</button>',
  );
  $("file").onchange = async (e) => {
    let f = e.target.files[0];
    if (!f) return;
    let s = await f.text(),
      m = s.match(/<script type="application\/json" id="seed">([^<]+)/i);
    let layout = m
      ? JSON.stringify(JSON.parse(m[1]).current)
      : JSON.stringify(JSON.parse(s));
    modal.close();
    prepare({
      ...cfg,
      layout,
      levels: {},
      confirmed: [],
      title: f.name.split(".")[0].slice(0, 30),
    });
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
    originalLayout = JSON.stringify(
      JSON.parse(w.document.getElementById("seed").textContent).current,
    );
    if (cfg.layout) {
      w.unpack(JSON.parse(cfg.layout));
      w.ui();
      w.resize();
    } else {
      w.unpack(
        JSON.parse(w.document.getElementById("seed").textContent).current,
      );
      w.ui();
      w.resize();
    }
  };
  $("use").onclick = () => {
    let layout = $("ed").contentWindow.pack();
    modal.close();
    prepare({ ...cfg, layout, ...revisedLayout(layout), title: "Edited base" });
  };
}
async function roster() {
  let saved = await api("/api/army-library");
  if (cfg.armyName && cfg.army)
    saved = [
      { name: cfg.armyName, document: cfg.army },
      ...saved.filter((r) => r.name !== cfg.armyName),
    ];
  modalBox(
    "Army setup",
    `<div class="row">
       <select class="sp" aria-label="Army" id="army">
         <option value="-1">TH15 · Dragon air attack</option>
         ${saved.map((a, i) => `<option value="${i}" ${cfg.armyName == a.name ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
       </select>
       <button class="blue" id="edit" title="Save a loadout in the army editor">Editor ↗</button>
     </div>
     <div class="settings row">
       <label>Attacker TH<input id="th" type="number" min="4" max="19" value="${esc(cfg.attacker.townHall)}"></label>
       <label>Warden<select id="wm"><option>air</option><option>ground</option></select></label>
       <label>Defense seed<input type="number" min="0" max="99999" id="seed" value="${esc(cfg.seed)}"></label>
     </div>
     <label class="row"><input id="hiddenMode" type="checkbox" ${cfg.hidden ? "checked" : ""}>Estimate missing traps & Teslas</label>
     <small>These TH15 estimates vary by seed and stay separate from your editor file.</small>
     <div class="card" id="details"></div>
     <details>
       <summary>Clan Castle spells</summary>
       <div id="donations"></div>
       <button id="extra">+ Add donated spell</button>
     </details>
     <div class="row armyActions">
       <button id="loadJSON">Import army</button>
       <button id="saveJSON">Export army</button>
       <input type="file" hidden id="armyfile" accept=".json">
       <button id="apply" class="primary sp">Apply setup</button>
     </div>`,
  );
  $("wm").value = cfg.attacker.wardenMode;
  let ref = await api("/reference-army");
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
          q.level +
          '"><input title="Count" type=number min=1 max=3 value="' +
          q.count +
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
      };
      lvl.oninput = () => (donated[i].level = +lvl.value);
      num.oninput = () => (donated[i].count = +num.value);
      remove.onclick = () => {
        donated.splice(i, 1);
        spells();
      };
    });
  }
  $("extra").onclick = () => {
    if (donated.length < 3) {
      donated.push({ id: 26000005, level: 7, count: 1 });
      spells();
    }
  };
  function chosen() {
    let a = clone(saved[+$("army").value]?.document || ref);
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
    let a = saved[+$("army").value]?.document || ref;
    donated = clone(a.castle?.spells || []);
    spells();
    const portrait = (id) =>
      units[id]
        ? `<img alt="" src="/art/i${units[id].id}.webp" onerror="this.hidden=true">`
        : "";
    const squad = [
      ...(a.units || []),
      ...(a.spells || []),
      ...(a.sieges || []),
    ];
    const reinforcements = [
      ...(a.castle?.units || []),
      ...(a.castle?.spells || []),
      ...(a.sieges || []).flatMap((r) => r.garrison || []),
    ];
    $("details").innerHTML = `
      <div class="squad">${squad
        .map(
          (r) => `
        <div class="row">${portrait(r.id)}
          <div>${esc(units[r.id]?.name || r.id)}<br>
          <small>${esc(r.count)} × Level ${esc(r.level)}</small></div>
        </div>`,
        )
        .join("")}
      </div>
      <p>Reinforcements · ${
        reinforcements
          .map(
            (r) =>
              `${esc(r.count)} × ${esc(units[r.id]?.name || r.id)} L${esc(r.level)}`,
          )
          .join(", ") || "None"
      }</p>
      <div class="heroes">${(a.heroes || [])
        .map(
          (h) => `
        <div class="row">${portrait(h.id)}
          <div><b>${esc(h.id)} ${esc(h.level)}</b> ${h.pet ? "· " + esc(h.pet.id) : ""}
          <br><small>${(h.equipment || []).map((e) => esc(e.id) + " " + esc(e.level)).join(" + ")}</small></div>
        </div>`,
        )
        .join("")}
      </div>`;
  }
  $("army").onchange = details;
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
    let a = saved[+$("army").value],
      army = chosen(),
      edited = JSON.stringify(army) !== JSON.stringify(a?.document || ref),
      opt = {
        ...cfg,
        army: a || edited ? army : null,
        armyName: edited ? "Edited loadout" : a?.name,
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
    "<p>Watch runs the plan through the offline worker. Guided waits for each cue. Click or hold at the target to follow a wave. Inputs within two tiles snap to the plan. Solo runs without cues. Tap hero cards a second time to activate abilities.</p><p>Wheel to zoom. Right-drag to pan. Keys 1–9 select cards. The side panel uses elapsed time.</p><p>Reconstructed levels and defense settings are estimates. Use Army to test seeded estimates for missing traps and Teslas. Solo conceals these markers. Open Plans to load a published attack or save your setup for an agent. Results are conditional on this layout, build and defense seed.</p><small>Unofficial and not endorsed by Supercell. Uses Clash Battle Engine and locally supplied files.</small>",
  );
}
