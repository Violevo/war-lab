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
function timeline(orders) {
  const rows = new Map();
  for (const a of orders) {
    const t = tick(a);
    if (!rows.has(t)) rows.set(t, []);
    const place = power(a) ? "" : " · (" + a.x + ", " + a.y + ")";
    rows.get(t).push(esc((a.count || 1) + " × " + label(a) + place));
  }
  return rows;
}
function sideBySide(reference, attempt) {
  const left = timeline(reference),
    right = timeline(attempt);
  const times = [...new Set([...left.keys(), ...right.keys()])].sort(
    (a, b) => a - b,
  );
  return (
    '<div class="orderScroll"><table class="orders"><thead><tr><th>Elapsed</th><th>Plan</th><th>Attempt</th></tr></thead><tbody>' +
    times
      .map((t) => {
        const seconds = t * 0.016;
        const time =
          clock(seconds) + "." + String((16 * t) % 1000).padStart(3, "0");
        return (
          "<tr><td>" +
          time +
          "</td><td>" +
          (left.get(t)?.join("<br>") || "—") +
          "</td><td>" +
          (right.get(t)?.join("<br>") || "—") +
          "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table></div>"
  );
}
function review() {
  const r = results[rank];
  modalBox(
    "Battle review",
    '<h2 class="battleScore">' +
      stars(state.stars) +
      " " +
      state.pct +
      "%</h2><p>" +
      clock(state.t * 0.016) +
      " elapsed · " +
      log.length +
      " accepted inputs</p>" +
      (unconfirmed
        ? "<p>" + unconfirmed + " queued without individual confirmation.</p>"
        : "") +
      (r
        ? "<div class=card><b>" +
          esc(r.name) +
          "</b><p>" +
          esc(r.note || "") +
          "</p></div><details><summary>Compare deployment logs</summary>" +
          sideBySide(r.plan, log) +
          "</details>"
        : "") +
      (log.length
        ? '<button class="blue wide" onclick="deploymentMap(log, \'Accepted inputs\')">Deployment map</button>'
        : "") +
      '<div class="row retry">' +
      (r ? '<button onclick="modal.close();reset(1)">Guided</button>' : "") +
      '<button class=primary onclick="modal.close();reset(2)">Try solo</button></div>',
  );
}
function exportHistory(list) {
  const { planId, ...config } = cfg;
  const blob = new Blob(
    [
      JSON.stringify(
        {
          schema: 1,
          game: session.game,
          fingerprint: session.fingerprint,
          config,
          attempts: list,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "War-Lab-practice.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function historyView() {
  const legacyKey = key();
  let list = historyList.filter((h) =>
      h.fingerprint
        ? h.fingerprint === session.fingerprint
        : h.key === legacyKey,
    ),
    solo = list.filter((h) => h.mode == 2);
  modalBox(
    "Practice history",
    "<p>Current setup · " +
      solo.filter((h) => h.stars == 3).length +
      " triples in " +
      solo.length +
      " solo attempts.</p>" +
      (solo.length > 1
        ? "<div class=card><small>Recent Solo destruction · oldest first</small><p>" +
          solo
            .slice(0, 6)
            .reverse()
            .map((h) => h.pct + "%")
            .join(" → ") +
          "</p></div>"
        : "") +
      (list.length
        ? "<button id=exportAttempts>Export setup and attempts</button>"
        : "") +
      list
        .map(
          (h, i) =>
            '<div class="row card"><div class=sp>' +
            stars(h.stars) +
            " " +
            h.pct +
            "% · " +
            modes[h.mode] +
            "<br><small>" +
            esc(h.date) +
            "</small></div><button class=blue data-n=" +
            i +
            ">Replay</button></div>",
        )
        .join(""),
  );
  if (list.length) $("exportAttempts").onclick = () => exportHistory(list);
  modal.querySelectorAll("[data-n]").forEach(
    (b) =>
      (b.onclick = () => {
        let h = list[b.dataset.n];
        modal.close();
        rank = results.findIndex((r) => r.id === h.planId);
        reset(0, h.log, h.t);
        begin();
      }),
  );
}
const agent = (op, data = {}) => api("/lab/agent", { op, ...data });
async function runExample(event) {
  const button = event.currentTarget;
  button.disabled = true;
  const status = $("exampleStatus");
  status.textContent = "Running the example locally…";
  try {
    const th = session.defenderTownHall;
    const orders = await api("/example-orders/" + th);
    const { setup } = await agent("setup", {
      config: th === 15 ? {} : { defenderTownHall: th },
    });
    const [row] = await agent("batch", { setup, plans: [orders] });
    if (!row.run) throw Error(row.error || "Example did not finish");
    const config = await agent("get", { kind: "setup", id: setup });
    if (!modal.open || !button.isConnected) return;
    const { id } = await agent("publish", {
      run: row.run,
      name: th === 15 ? "Dragons · Left entry" : "TH" + th + " · Dragon drill",
    });
    if (!modal.open || !button.isConnected) return;
    modal.close();
    await prepare({ ...config, planId: id });
  } catch (e) {
    status.textContent = e.message;
    button.disabled = false;
  }
}
async function compare() {
  if (busy) return;
  const list = await agent("list");
  modalBox(
    "Saved plans",
    (results[rank]
      ? '<button class="blue wide" onclick="deploymentMap(results[rank].plan, results[rank].name)">Deployment map</button>'
      : "") +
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
            '</small></div><button class=green data-open="' +
            i +
            '">Open</button></div>',
        )
        .join("") ||
        "<p>No published plans yet. Solo is available for any setup.</p>") +
      "<div class=card><b>TH" +
      session.defenderTownHall +
      " · Dragon example</b><p id=exampleStatus role=status>Run the bundled orders, save the plan here and switch to the example base and army.</p><button class=primary id=example>Run and open example</button></div>" +
      '<button id=share>Save current setup for agent</button><p id=setupCode style="user-select:all"></p><div class=row><input id=setupId class=sp placeholder="Setup ID" aria-label="Setup ID" maxlength=20><button id=openSetup>Load setup</button></div><small role=status id=setupError></small>',
  );
  $("example").onclick = runExample;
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
    const code = $("setupCode");
    try {
      const a = await agent("setup", { config });
      code.textContent = "Setup ID · " + a.setup;
    } catch (e) {
      code.textContent = e.message;
    }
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
