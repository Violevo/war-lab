"use strict";
function library() {
  modalBox(
    "Import base",
    '<p>Choose a 44 × 44 editor layout or an editable HTML save. Levels default to the TH15 profile.</p><input style="width:100%" id=file type=file accept=".json,.html"><br><br><button onclick="modal.close();prepare({...cfg,layout:null,levels:referenceLevels,confirmed:[],title:\'TH15 · Citadel\'})">Restore original</button>',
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
    '<iframe id=ed src="/editor"></iframe><button id=use class="primary wide">Use edited layout</button>',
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
    '<p>Use the built-in army editor to save a loadout, then select it here.</p><div class=row><select class=sp id=army><option value="-1">TH15 · Dragon air attack</option>' +
      saved
        .map(
          (a, i) =>
            '<option value="' +
            i +
            '" ' +
            (cfg.armyName == a.name ? "selected" : "") +
            ">" +
            esc(a.name) +
            "</option>",
        )
        .join("") +
      '</select><button id=edit>Editor ↗</button></div><div class=row>Attacker TH <input id=th type=number min=4 max=19 value="' +
      cfg.attacker.townHall +
      '"><select id=wm><option>air</option><option>ground</option></select> Warden</div><div class=row>Defense seed <input type=number min=0 max=99999 id=seed value="' +
      cfg.seed +
      '"></div><label class=row><input id=hiddenMode style="width:auto" type=checkbox ' +
      (cfg.hidden ? "checked" : "") +
      '>Estimate missing traps & Teslas</label><small>Optional TH15 placements vary by seed. They are guesses and stay separate from your editor file.</small><div class=card id=details></div><details><summary>Clan Castle spells</summary><div id=donations></div><button id=extra>+ Add donated spell</button></details><div class=row><button id=loadJSON>Import army</button><button id=saveJSON>Export army</button><input type=file hidden id=armyfile accept=".json"></div><button id=apply class="primary wide">Apply setup</button>',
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
          '"><button>×</button></div>',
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
    $("details").innerHTML =
      ["units", "spells", "sieges"]
        .map(
          (k) =>
            "<p>" +
            (a[k] || [])
              .map(
                (r) =>
                  r.count +
                  " × " +
                  esc(units[r.id]?.name || r.id) +
                  " L" +
                  r.level,
              )
              .join(", ") +
            "</p>",
        )
        .join("") +
      "<p>Reinforcements … " +
      [
        ...(a.castle?.units || []),
        ...(a.castle?.spells || []),
        ...(a.sieges || []).flatMap((r) => r.garrison || []),
      ]
        .map(
          (r) =>
            r.count + " · " + esc(units[r.id]?.name || r.id) + " L" + r.level,
        )
        .join(", ") +
      "</p>" +
      (a.heroes || [])
        .map(
          (h) =>
            "<div><b>" +
            esc(h.id) +
            " " +
            h.level +
            "</b> · " +
            esc(h.pet?.id || "") +
            "<br><small>" +
            (h.equipment || [])
              .map((e) => esc(e.id) + " " + e.level)
              .join(" + ") +
            "</small></div>",
        )
        .join("");
  }
  $("army").onchange = details;
  details();
  $("edit").onclick = () => {
    modalBox(
      "Army editor",
      '<iframe src="/army-editor"></iframe><button class="primary wide" onclick="roster()">Return to saved armies</button>',
      true,
    );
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
function help() {
  modalBox(
    "Field manual",
    "<p>Watch runs the plan through the offline 19.32.4 worker. Guided waits for each cue. Click or hold at the target to follow a wave. Inputs within two tiles snap to the plan. Solo runs without cues. Tap hero cards a second time to activate abilities.</p><p>Wheel to zoom. Right-drag to pan. Keys 1–9 select cards. The side panel uses elapsed time.</p><p>Reconstructed levels and defense settings are estimates. Use Army to test seeded estimates for missing traps and Teslas. Solo conceals these markers. Open Plans to load a published attack or save your setup for an agent. Results are conditional on this layout, build and defense seed.</p><small>Unofficial and not endorsed by Supercell. Uses Clash Battle Engine and locally supplied files.</small>",
  );
}
