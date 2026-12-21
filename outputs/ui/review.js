"use strict";
function key() {
  let hash = 0;
  for (let c of JSON.stringify([
    session.items,
    session.composition,
    session.seed,
    cfg.attacker,
  ]))
    hash = (Math.imul(31, hash) + c.charCodeAt(0)) | 0;
  return hash;
}
function review() {
  let r = results[rank],
    notes = [],
    used = new Set(),
    miss = 0;
  if (!r) {
    modalBox(
      "Solo review",
      "<h2>" +
        stars(state.stars) +
        " " +
        state.pct +
        "%</h2><p>" +
        log.length +
        " deployments · " +
        clock(state.t * 0.016) +
        ' elapsed</p><button onclick="modal.close();reset(2)">Retry</button>',
    );
    return;
  }
  for (let a of r.plan)
    for (let j = 0; j < a.count; j++) {
      let best,
        score = Infinity,
        dt,
        d;
      for (let b of log)
        if (!used.has(b) && b.source_id === a.source_id && b.kind == a.kind) {
          let dist = power(a) ? 0 : Math.hypot(b.x - a.x, b.y - a.y),
            diff = b.second - a.second;
          if (dist + Math.abs(diff) * 0.5 < score) {
            best = b;
            score = dist + Math.abs(diff) * 0.5;
            dt = diff;
            d = dist;
          }
        }
      if (!best) {
        miss++;
        continue;
      }
      used.add(best);
      if (Math.abs(dt) > 2 || d > 2)
        notes.push(
          clock(a.second) +
            " · " +
            label(a) +
            " · " +
            d.toFixed(1) +
            " tiles off, " +
            Math.abs(dt).toFixed(1) +
            "s " +
            (dt > 0 ? "late" : "early"),
        );
    }
  modalBox(
    "Battle review",
    "<h2>" +
      stars(state.stars) +
      " &nbsp;" +
      state.pct +
      "%</h2><p>" +
      clock(state.t * 0.016) +
      " elapsed · " +
      log.length +
      " accepted inputs</p><div class=card><b>Compared with " +
      esc(r.name) +
      "</b><p>" +
      miss +
      " missed · " +
      notes.length +
      " more than two tiles or seconds off</p>" +
      notes
        .slice(0, 6)
        .map((n) => "<p>" + esc(n) + "</p>")
        .join("") +
      '<small>Differences identify practice targets. They do not establish cause.</small></div><div class=row><button onclick="modal.close();reset(1)">Guided</button><button class=primary onclick="modal.close();reset(2)">Try solo</button></div>',
  );
}
function historyView() {
  let list = historyList.filter((h) => h.key == key()),
    solo = list.filter((h) => h.mode == 2);
  modalBox(
    "Practice history",
    "<p>Current setup · " +
      solo.filter((h) => h.stars == 3).length +
      " triples in " +
      solo.length +
      " solo attempts.</p>" +
      list
        .map(
          (h, i) =>
            "<div class=row><div class=sp>" +
            stars(h.stars) +
            " " +
            h.pct +
            "% · " +
            modes[h.mode] +
            "<br><small>" +
            h.date +
            "</small></div><button data-n=" +
            i +
            ">Replay</button></div>",
        )
        .join(""),
  );
  modal.querySelectorAll("[data-n]").forEach(
    (b) =>
      (b.onclick = () => {
        let h = list[b.dataset.n];
        modal.close();
        rank = Math.max(
          0,
          results.findIndex((r) => r.id === h.planId),
        );
        reset(0, h.log, h.t);
        begin();
      }),
  );
}
const agent = (op, data = {}) => api("/lab/agent", { op, ...data });
async function compare() {
  if (busy) return;
  const list = await agent("list");
  modalBox(
    "Saved plans",
    "<p>Open a plan to load its base, army and defense settings. Scores are from saved native runs.</p>" +
      (list
        .map(
          (v, i) =>
            '<div class="row card"><div class=sp><b>' +
            esc(v.name) +
            "</b><br>" +
            stars(v.stars) +
            " " +
            v.pct +
            "%<br><small>" +
            (results.some((r) => r.id === v.id)
              ? "Current setup"
              : "Load setup") +
            '</small></div><button data-open="' +
            i +
            '">Open</button></div>',
        )
        .join("") ||
        "<p>No published plans yet. Solo is available for any setup.</p>") +
      '<button id=share>Save current setup for agent</button><p id=setupCode style="user-select:all"></p><div class=row><input id=setupId class=sp placeholder="Setup ID" maxlength=20><button id=openSetup>Load setup</button></div><small id=setupError></small>',
  );
  $("openSetup").onclick = async () => {
    try {
      const config = await agent("get", {
        kind: "setup",
        id: $("setupId").value.trim(),
      });
      modal.close();
      await prepare(config);
    } catch (e) {
      $("setupError").textContent = e.message;
    }
  };
  $("share").onclick = async () => {
    const { planId, ...config } = cfg;
    let a = await agent("setup", { config });
    $("setupCode").textContent = "Setup ID · " + a.setup;
  };
  modal.querySelectorAll("[data-open]").forEach(
    (b) =>
      (b.onclick = async () => {
        let v = list[b.dataset.open],
          config = await agent("get", { kind: "setup", id: v.setup });
        modal.close();
        await prepare({ ...config, planId: v.id });
        if (!results.some((r) => r.id === v.id))
          msg("Setup changed since this run. Recheck the plan.");
      }),
  );
}
