"use strict";
const $ = (s) => document.getElementById(s),
  field = $("field"),
  ctx = field.getContext("2d"),
  modal = $("modal"),
  modes = ["Watch", "Guided", "Solo"],
  clone = structuredClone;
const esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;"),
  clock = (t) =>
    Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"),
  stars = (n) =>
    `<span class="stars" role="img" aria-label="${n} of 3 stars">` +
    [1, 2, 3]
      .map(
        (i) =>
          `<svg aria-hidden="true" class="${i > n ? "empty" : ""}"><use href="#star"/></svg>`,
      )
      .join("") +
    "</span>";
function savedValue(key, fallback) {
  try {
    return JSON.parse(localStorage[key] ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function saveValue(key, value) {
  try {
    localStorage[key] = JSON.stringify(value);
    return true;
  } catch {
    return false;
  }
}
const initialSetup = {
  seed: 101,
  title: "TH15 · Citadel",
  attacker: { townHall: 15, wardenMode: "air" },
};
let animations = [],
  session,
  types,
  bmap,
  cat,
  portraits = {},
  assets = {},
  units = {},
  cfg = savedValue("warSettings", initialSetup),
  historyList = savedValue("nativeHistory", []);
if (!cfg?.attacker) cfg = initialSetup;
if (!Array.isArray(historyList)) historyList = [];
let mode = 0,
  rank = 0,
  results = [],
  plan = [],
  groups = [],
  pos = 0,
  cards = [],
  selected = 0,
  live = false,
  playing = false,
  finished = false,
  pending = false,
  epoch = 0,
  speed = 1,
  state = {},
  prev = {},
  last = 0,
  credit = 0,
  startMs = 0,
  lag = 100,
  log = [],
  unconfirmed = 0,
  queue = [],
  recorded = false,
  stopAt = 11250,
  drawNeeded = true,
  press = null,
  mouse = null,
  grid = false,
  z = 1,
  ox = 0,
  oy = 0,
  scale = 1,
  cx = 0,
  cy = 0,
  bursts = [],
  layoutItems = [],
  busy = false;
const img = (k) => {
  if (!assets[k]) {
    let a = (assets[k] = new Image());
    a.onload = () => (drawNeeded = true);
    a.src = "/art/" + k + ".webp";
  }
  return assets[k];
};
const msg = (s) => ($("toast").textContent = s);
function error(e) {
  sound.stop();
  sound.ui("blocked");
  busy = playing = false;
  msg(e.message || String(e));
  console.error(e);
}
window.addEventListener("unhandledrejection", (e) => error(e.reason));
async function api(route, data) {
  const r = await fetch(
    route,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const v = await r.json();
  if (!r.ok) throw Error(v.error || "Engine request failed");
  return v;
}
const post = (p, o = {}) => api("/lab/" + p, { id: session?.id, ...o });
const unit = (a) =>
  units[a.source_id] || { name: String(a.source_id), id: a.source_id };
const label = (a) =>
  a.kind == "hero_ability"
    ? unit(a).name + " ability"
    : a.kind == "siege_release"
      ? "Release siege"
      : unit(a).name;
const tick = (a) => a.tick ?? Math.ceil(a.second * 62.5);
const power = (a) => ["hero_ability", "siege_release"].includes(a.kind);
function where(a) {
  if (power(a)) return "Tap the card";
  let x = a.x - a.y,
    y = (a.x + a.y - 49) * 0.75;
  return Math.hypot(x, y) < 6
    ? "Core"
    : (Math.round((Math.atan2(x, -y) * 6) / Math.PI + 12) % 12 || 12) +
        " o’clock";
}
// Immediate visual feedback, independent of audio availability and battle time.
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
reducedMotion?.addEventListener?.("change", ({ matches }) => {
  drawNeeded = true;
  if (matches)
    for (const animation of document.getAnimations())
      if (animation.id === "interaction") animation.cancel();
});
function animateUI(element, frames, duration = 200, delay = 0) {
  if (!element?.animate || reducedMotion?.matches) return;
  for (const animation of element.getAnimations())
    if (animation.id === "interaction") animation.cancel();
  element.animate(frames, {
    id: "interaction",
    duration,
    delay,
    fill: "backwards",
    easing: "ease-out",
  });
}
function shake(el) {
  animateUI(
    el,
    [0, -4, 3, -2, 0].map((x) => ({ translate: x + "px 0" })),
    210,
  );
}
function blocked(el) {
  sound.ui("blocked");
  shake(el);
}
function bindMotion(doc) {
  if (doc !== document) doc.head.append($("controlMotion").cloneNode(true));
  const pop = (el) =>
    animateUI(el, [
      { transform: "scale(.93)" },
      { transform: "scale(1.04)", offset: 0.52 },
      { transform: "scale(1)" },
    ]);
  doc.addEventListener("layout-cue", (event) => {
    if (event.detail === "blocked") shake(doc.getElementById("msg"));
    else if (["wall", "erase", "place"].includes(event.detail))
      pop(doc.getElementById("counts"));
  });
  doc.addEventListener("input", (event) => {
    if (event.target.id === "volume") pop($("volumeValue"));
  });
  doc.addEventListener(
    "click",
    (event) => {
      const el = event.target.closest(
        "button:enabled, .inventoryItem, summary, #ref",
      );
      if (el && !el.closest("#deck")) pop(el);
    },
    true,
  );
  doc.addEventListener(
    "change",
    (event) => {
      if (event.target.matches("input, select, textarea")) pop(event.target);
    },
    true,
  );
}
function modalBox(title, body, wide = false) {
  modal.style.width = wide ? "97vw" : "";
  modal.innerHTML =
    '<div class="row timber dialogTitle"><h2 class="sp outlined" id="dialogTitle">' +
    title +
    '</h2><button class="red" aria-label="Close" onclick="modal.close()">×</button></div>' +
    body;
  modal.scrollTop = 0;
  if (!modal.open) modal.showModal();
  else
    animateUI(modal, [
      { opacity: 0.55, translate: "0 8px" },
      { opacity: 1, translate: "0 0" },
    ]);
}
// Only reorder the local tray. Scheduled actions and saved armies use source IDs.
const deckRows = [
  ["troop", "1234567890-=", ["Dragon", "Dragon Rider"]],
  ["siege", "Z", []],
  ["castle", "X", []],
  [
    "hero",
    "QWERTYUIOP",
    ["Archer Queen", "Grand Warden", "Royal Champion", "Dragon Duke"],
  ],
  ["spell", "ASDFGHJKL", ["Lightning", "Rage", "Freeze"]],
];
function deploymentDeck(army) {
  const deck = [];
  const items = Object.values(army.composition).filter(Array.isArray).flat();
  for (const [kind, keys, preferred] of deckRows) {
    const group = army.cards.filter((a) => a.kind === kind);
    const slots = preferred.map((name) =>
      group.find((a) => unit(a).name === name),
    );
    // Extra cards take vacant slots first, retaining their relative army order.
    for (const card of group) {
      if (slots.includes(card)) continue;
      const vacant = slots.indexOf(undefined);
      if (vacant === -1) slots.push(card);
      else slots[vacant] = card;
    }
    slots.forEach((card, index) => {
      if (!card) return;
      const item = items.find((r) => r.id === card.source_id);
      deck.push({
        ...card,
        key: keys[index],
        level: item?.level || 1,
        pet: item?.pet?.id,
      });
    });
  }
  return deck;
}
function showDeck() {
  // On phones, start a second row at the heroes when both rows fit.
  const split = cards.findIndex((a) =>
    ["hero", "hero_ability", "spell"].includes(a.kind),
  );
  const tail = cards.length - split;
  const rows = Math.min(split, tail) >= 4 && Math.max(split, tail) <= 8;
  $("deck").style.setProperty("--army-row", rows ? split : 7);
  $("deck").style.setProperty("--magic-row", rows ? tail : 7);
  $("deck").innerHTML = cards
    .map((a, j) => {
      const shortName = unit(a)
        .name.replace("Grand ", "")
        .replace("Archer Queen", "Queen")
        .replace("Royal Champion", "Champ")
        .replace("Dragon Duke", "Duke")
        .replace("Dragon Rider", "Rider")
        .replace("Baby Dragon", "Baby D.")
        .replace("Battle Blimp", "Blimp");
      const pet = portraits[a.pet];
      return `<button
      ${a.key ? `aria-keyshortcuts="${a.key}"` : ""}
      onclick="choose(${j})">
      <img src="/art/i${unit(a).id}.webp" alt="" onerror="this.hidden=true;this.parentNode.classList.add('missing')">
      ${pet ? `<img class="petBadge" alt="" src="/art/${esc(pet)}.webp" onerror="this.hidden=true">` : ""}
      <b></b><i>${a.level}</i>${a.key ? `<kbd>${a.key}</kbd>` : ""}
      <span>${esc(shortName)}</span>
    </button>`;
    })
    .join("");
  updateDeck();
}
// Preserve focus and in-flight animations when the worker accepts a drop.
function updateDeck(pressed) {
  Array.from($("deck").children).forEach((button, j) => {
    const card = cards[j];
    const active = selected === j;
    const first = !button.dataset.kind;
    if (
      first ||
      button.dataset.kind !== card.kind ||
      +button.dataset.count !== card.count
    ) {
      const ready = power(card);
      const name = label(card) + " · Level " + card.level;
      button.title = [name, card.pet, card.key].filter(Boolean).join(" · ");
      button.setAttribute(
        "aria-label",
        name + (ready ? " Activate" : " × " + card.count),
      );
      if (!first) button.classList.remove(button.dataset.kind);
      button.classList.add(card.kind);
      button.classList.toggle("power", ready);
      button.dataset.kind = card.kind;
      button.dataset.count = card.count;
      button.disabled = !card.count;
      const count = button.querySelector("b");
      count.textContent = ready
        ? "⚡"
        : ["hero", "siege"].includes(card.kind)
          ? ""
          : "x" + card.count;
      if (ready) button.querySelector("span").textContent = "Activate";
      if (!first)
        animateUI(
          count,
          [{ scale: 1.55, color: "#ffe34a" }, { scale: 1 }],
          240,
        );
    }
    if (
      pressed === j ||
      (!first && active && !button.classList.contains("on"))
    ) {
      animateUI(
        button,
        [
          { transform: "scale(.91)" },
          { transform: "scale(1.07)", offset: 0.48 },
          { transform: "scale(1)" },
        ],
        225,
      );
      animateUI(
        button.querySelector("img"),
        [
          { scale: 1, filter: "brightness(1.65)" },
          { scale: 1.12 },
          { scale: 1, filter: "brightness(1)" },
        ],
        275,
      );
    }
    button.classList.toggle("on", active);
    button.ariaPressed = String(active);
  });
}
const dropWarning = "Deploy outside the red line";
function choose(j) {
  if (busy || finished || !cards[j]?.count)
    return blocked($("deck").children[j]);
  sound.ui(power(cards[j]) ? "activate" : cards[j].kind);
  selected = j;
  if ($("toast").textContent === dropWarning) msg("");
  updateDeck(j);
  if (mode && power(cards[j])) deploy(null);
  drawNeeded = true;
}
function schedule(list) {
  plan = clone(list);
  groups = [];
  for (let a of plan) {
    let q = groups.at(-1);
    if (
      !q ||
      q.kind != a.kind ||
      q.source_id != a.source_id ||
      tick(a) - tick(q.list.at(-1)) > 75 ||
      a.kind == "spell"
    )
      groups.push((q = { ...a, list: [], used: 0 }));
    for (let j = 0; j < a.count; j++) q.list.push({ ...a, count: 1 });
  }
  pos = 0;
}
function coaching() {
  if (mode != 1 || finished) return;
  let a = current();
  if (!a) {
    $("hint").textContent = "All orders placed. Watch the remaining cleanup.";
    return;
  }
  let text = power(a)
    ? "Tap the glowing card to activate."
    : a.kind == "spell"
      ? "Cast inside the marked ring."
      : groups[pos].list.length > 1
        ? "Press and hold the first marker to follow this wave."
        : "Deploy on the numbered marker.";
  $("hint").textContent = clock(a.second) + " · " + label(a) + " — " + text;
}
function showPlanner(visible) {
  $("planner").hidden = !visible;
  $("reopen").hidden = visible;
  drawNeeded = true;
}
function actions() {
  $("action").innerHTML = busy
    ? ""
    : finished
      ? '<button onclick="reset(mode)">Retry</button><button class=primary onclick="review()">Review</button>'
      : mode == 2
        ? '<button onclick="reset(2)">Restart</button><button class="primary red" onclick="end()">End attack</button>'
        : '<button class="reset" onclick="reset(mode)" aria-label="Reset" title="Reset">↻</button><button class="primary green" onclick="toggle()">' +
          (playing
            ? "Ⅱ Pause"
            : live
              ? "▶ Resume"
              : mode
                ? '<svg aria-hidden="true"><use href="#swords"/></svg>Start guided'
                : '<svg aria-hidden="true"><use href="#swords"/></svg>Watch attack') +
          '</button><button title="Playback speed" onclick="speed=speed==1?2:speed==2?4:speed==4?0.5:1;actions()">' +
          speed +
          "×</button>";
}
function steps() {
  let rows = mode == 2 ? log.slice().reverse() : groups;
  $("label").textContent = mode == 2 ? "Deployment log" : "Deployment order";
  $("count").textContent =
    rows.length +
    (mode == 2 ? " drop" : " step") +
    (rows.length === 1 ? "" : "s");
  $("steps").innerHTML =
    rows
      .map(
        (a, j) =>
          '<div class="row step ' +
          (mode != 2 && pos == j ? "active" : "") +
          '">' +
          (mode === 2
            ? ""
            : '<span class="orderNo">' + (j < pos ? "✓" : j + 1) + "</span>") +
          '<img alt="" src="/art/i' +
          unit(a).id +
          '.webp"><div class=sp>' +
          (a.list?.length > 1 ? a.list.length + " × " : "") +
          esc(label(a)) +
          "<br><small>" +
          where(a) +
          "</small></div><b>" +
          clock(tick(a) * 0.016) +
          "</b></div>",
      )
      .join("") ||
    '<div class="emptyLog"><svg aria-hidden="true"><use href="#map"/></svg>Deploy your first unit to start.</div>';
  let cur = $("steps").querySelector(".active");
  if (mode === 2 && rows.length)
    animateUI($("steps").firstElementChild, [
      { translate: "-14px 0", filter: "brightness(1.5)" },
      { translate: "0 0", filter: "brightness(1)" },
    ]);
  if (cur || mode === 2) $("steps").scrollTop = cur ? cur.offsetTop - 4 : 0;
}
function reset(m, custom = null, endTick = 11250) {
  if (busy || (!custom && !results.length && m != 2)) return;
  sound.stopBattle();
  epoch++;
  if (!custom && rank < 0) rank = 0;
  mode = m;
  if (deploymentArea) {
    deploymentArea.start = null;
    deploymentArea.opacity = 0;
  }
  playing = live = finished = press = pending = false;
  queue = [];
  state = { t: 0, stars: 0, pct: 0, actors: [] };
  prev = state;
  tracks.clear();
  speed = 1;
  credit = 0;
  bursts = [];
  log = [];
  unconfirmed = 0;
  recorded = !!custom;
  stopAt = endTick;
  schedule(custom || results[rank]?.plan || []);
  for (let i of layoutItems) {
    i.hp = 1;
    delete i.collapse;
    i.hit = -100;
  }
  cards = deploymentDeck(session);
  selected =
    m == 2
      ? 0
      : Math.max(
          0,
          cards.findIndex((a) => a.source_id == plan[0]?.source_id),
        );
  $("modes").innerHTML = modes
    .map(
      (n, i) =>
        "<button " +
        (!results.length && i < 2 ? "disabled " : "") +
        'aria-pressed="' +
        (i === m) +
        '" class="' +
        (i == m ? "on" : "") +
        '" onclick="reset(' +
        i +
        ')">' +
        n +
        "</button>",
    )
    .join("");
  let r = results[rank];
  $("result").innerHTML = recorded
    ? "<b>Recorded attempt</b><p>Replaying your inputs</p>"
    : r
      ? "<div class=row><b class=sp>" +
        esc(r.name) +
        '</b><button class=blue onclick="compare()">Plans</button></div>' +
        (m == 2
          ? "<small>Solo · No guidance</small>"
          : '<p class="savedScore">' +
            stars(r.stars) +
            " <b>" +
            r.pct +
            "%</b> · Saved run</p><small>" +
            where(plan[0]) +
            " entry · Seed " +
            session.seed +
            " · " +
            (cfg.hidden ? "Estimated traps" : "Layout only") +
            "</small>")
      : '<div class=row><b class=sp>Free practice</b><button class=blue onclick="compare()">Saved plans</button></div><p>Play Solo or open a saved plan with its base and army.</p>';
  $("hint").textContent = [
    "Watch native playback. Select Guided to rehearse the same sequence.",
    "Follow each marker. Hold for a wave. Tap a glowing hero card to use its ability.",
    "Click or hold on the field to deploy. Tap a hero again for its ability. Right-drag to pan.",
  ][m];
  msg("");
  showDeck();
  steps();
  actions();
  coaching();
  if (m === 0 && !recorded && r?.note) $("hint").textContent = r.note;
  drawNeeded = true;
}
async function prepare(options = cfg) {
  if (busy) return;
  sound.stopBattle();
  busy = true;
  epoch++;
  playing = false;
  msg("Loading native battle…");
  $("action").innerHTML = "";
  $("modes").innerHTML = "";
  try {
    session = await post("prepare", options);
    // A server opened before the upgrade only sends the hidden item indices.
    deploymentArea = buildDeploymentArea(
      session.blockers ??
        session.items
          .filter((_, j) => !session.secret.includes(j))
          .map(({ x, y, key }) => [
            x + 3,
            y + 3,
            types[key].width,
            types[key].height,
          ]),
    );
    $("nativeVersion").textContent = "Native · " + session.game;
    cfg = options;
    if (cfg.army && !cfg.armyName) cfg.armyName = "Loaded army";
    layoutItems = session.items.map((a, j) => ({
      ...a,
      j,
      n: types[a.key].width,
      x: a.x + 3 + types[a.key].width / 2,
      y: a.y + 3 + types[a.key].height / 2,
      hp: 1,
      im: null,
    }));
    let walls = new Set(
      layoutItems.filter((i) => i.key == "Wall").map((i) => i.x + i.y * 100),
    );
    for (let i of layoutItems) {
      if (i.key == "Wall") {
        let mask =
          +walls.has(i.x - 1 + i.y * 100) +
          2 * walls.has(i.x + (i.y - 1) * 100);
        i.mask = mask;
      }
      i.im = buildingArt(i);
      i.secret = session.secret.includes(i.j);
    }
    layoutItems.sort((a, b) => a.x + a.y - b.x - b.y);
    // Replay placement IDs use the original document order, before depth sorting.
    buildingsById = new Map(layoutItems.map((i) => [500000000 + i.j, i]));
    for (const group of [session.composition.units, session.composition.sieges])
      for (const item of group || []) preloadMotion(item);
    const hall = layoutItems.find((i) => i.key === "Town Hall");
    $("base").innerHTML =
      (hall ? `<img alt="" src="/art/${buildingKey(hall)}.webp">` : "") +
      '<div><b class="outlined">' +
      esc(
        String(cfg.title).startsWith("TH" + session.defenderTownHall + " · ")
          ? cfg.title
          : "TH" + session.defenderTownHall + " · " + cfg.title,
      ) +
      "</b><br><small>TH" +
      session.th +
      " army · " +
      session.items.filter((i) => i.key == "Wall").length +
      " walls · " +
      layoutItems.filter(
        (i) => editable(i) && !cfg.confirmed?.includes(address(i)),
      ).length +
      " estimated</small></div>";
    resetView();
    results = session.plans;
    rank = Math.max(
      0,
      results.findIndex((r) => r.id == cfg.planId),
    );
    busy = false;
    reset(results.length ? 0 : 2);
    if (!saveValue("warSettings", cfg))
      msg("Browser storage unavailable. This setup is in memory only.");
  } catch (e) {
    error(e);
    $("result").textContent = e.message;
    $("action").innerHTML = session
      ? '<button onclick="prepare()">Restore previous</button>'
      : '<button onclick="prepare(initialSetup)">Load example setup</button>';
  }
}
function current() {
  return groups[pos]?.list[groups[pos].used];
}
function advance() {
  let q = groups[pos];
  if (!q) return;
  if (++q.used == q.list.length) {
    pos++;
    steps();
  }
  if (current())
    selected = Math.max(
      0,
      cards.findIndex((c) => c.source_id == current().source_id),
    );
}
function consume(a) {
  let c = cards.find((c) => c.source_id === a.source_id && c.kind == a.kind);
  if (!c) return;
  if (c.kind == "hero" || c.kind == "siege") {
    c.kind = c.kind == "hero" ? "hero_ability" : "siege_release";
    c.count = 1;
  } else c.count--;
}
async function begin() {
  if (pending || busy || finished) return;
  const ver = epoch;
  pending = true;
  try {
    let s = await post("start");
    if (ver != epoch) return;
    live = true;
    sound.play("battle_scene_change_sfx_01", 0.45);
    applyState(s);
    playing = true;
    actions();
    last = performance.now();
  } finally {
    if (ver == epoch) pending = false;
  }
}
function toggle() {
  if (!live) return begin();
  playing = !playing;
  if (!playing) sound.stopBattle();
  sound.ui(playing ? "expand" : "collapse");
  press = null;
  actions();
}
function applyState(s) {
  prev = state;
  // The bridge samples projectiles and beams every two ticks. An odd
  // single-tick response has no sample, even while a beam is continuous.
  state =
    s.t === prev.t + 1 && s.t % 2 && !s.shots?.length && !s.beams?.length
      ? { ...s, shots: prev.shots, beams: prev.beams, trails: prev.trails }
      : {
          ...s,
          trails: new Map((prev.shots || []).map((row) => [row[0], row])),
        };
  lag = Math.max(16, Math.min(180, ((s.t - prev.t) * 16) / speed));
  startMs = performance.now();
  trackSpells(state);
  trackTrails(state);
  trackActors(state);
  if (playing) sound.frame(prev, state);
  let health = new Map(s.hp.map((a) => [a[0], a]));
  for (let i of layoutItems) {
    let h = health.get(i.j);
    if (!h || !h[2]) continue;
    if (i.hp > 0 && h[1] <= 0) {
      i.collapse = prev.t ?? s.t;
      bursts.push({ item: i, tick: i.collapse });
      if (playing && i.key !== "Wall")
        sound.play("building_destroyed_01", 0.43, 320);
    }
    i.hp = h[1] / h[2];
  }
  drawNeeded = true;
}
function warnBlockedDrop() {
  // Holding a troop polls deploy() every 140 ms. Only restart on a new attempt.
  if (press?.denied) return;
  if (press) press.denied = true;
  revealBoundary();
  if (mode === 2) {
    msg(dropWarning);
    blocked($("toast"));
  }
}
function deploy(p) {
  if (
    !mode ||
    busy ||
    finished ||
    !cards[selected]?.count ||
    queue.length ||
    (pending && mode == 1)
  )
    return;
  let a = cards[selected],
    q = current();
  const restricted = p && needsDropZone(a) && deploymentArea?.blocked(p.x, p.y);
  if (press && !restricted) press.denied = false;
  if (mode == 1) {
    if (!q || q.source_id != a.source_id || q.kind != a.kind) {
      msg("Select " + (q ? label(q) : "the next unit"));
      blocked($("toast"));
      return;
    }
    if (tick(q) > state.t) return;
    if (
      !power(a) &&
      !press?.snap &&
      (!p || Math.hypot(p.x - q.x - 0.5, p.y - q.y - 0.5) > 2)
    ) {
      if (restricted) warnBlockedDrop();
      return;
    }
    if (press) press.snap = true;
    queue.push({ ...q });
  } else {
    if (!power(a) && (!p || p.x < 0 || p.x >= 50 || p.y < 0 || p.y >= 50)) {
      msg("Choose a tile inside the battlefield");
      blocked($("toast"));
      return;
    }
    if (restricted) return warnBlockedDrop();
    queue.push({
      kind: a.kind,
      source_id: a.source_id,
      x: Math.floor(p?.x || 0),
      y: Math.floor(p?.y || 0),
      count: 1,
    });
  }
  if (!live) begin();
  else if (!playing) {
    playing = true;
    actions();
  }
}
async function pump() {
  if (!playing || pending || finished || !live) return;
  let t = state.t,
    q = current(),
    cmd = [],
    target = t + Math.min(24, Math.floor(credit / 16));
  if (mode == 1 && q && t >= tick(q) && !queue.length) {
    if (press?.snap) deploy(press.p);
    if (!queue.length) {
      credit = 0;
      msg(
        (power(q) ? "Activate " : "Deploy ") +
          label(q) +
          " · " +
          (groups[pos].list.length - groups[pos].used) +
          " left",
      );
      return;
    }
  }
  if (mode == 0 && q && t >= tick(q)) {
    for (let i = pos; i < groups.length; i++) {
      let a = groups[i];
      for (let u of a.list.slice(a.used)) {
        if (tick(u) > t) break;
        cmd.push(u);
      }
      if (tick(a.list.at(-1)) != t) break;
    }
  } else if (mode == 1 && queue.length) {
    cmd.push(queue.shift());
    let group = groups[pos];
    if (press?.snap)
      for (let a of group.list.slice(group.used + 1)) {
        if (tick(a) != t) break;
        cmd.push(a);
      }
  } else if (mode == 2 && queue.length) cmd.push(queue.shift());
  if (mode != 2 && q) {
    let next = groups
      .slice(pos)
      .flatMap((a) => a.list.slice(a.used))
      .find((a) => tick(a) > t);
    if (cmd.length) target = t + 1;
    else if (tick(q) > t) target = Math.min(target, tick(q));
    else if (next) target = Math.min(target, tick(next));
  }
  target = Math.min(stopAt, Math.max(t + (cmd.length ? 1 : 0), target));
  if (target <= t) {
    if (t >= stopAt) end();
    return;
  }
  let ver = epoch;
  pending = true;
  credit = Math.max(0, credit - (target - t) * 16);
  try {
    let s = await post("step", { target, actions: cmd });
    if (ver != epoch || finished) return;
    for (let [j, a] of cmd.entries()) {
      if (j < s.ok.length && s.ok[j] !== false) {
        if (s.ok[j] === null) unconfirmed++;
        if (playing) sound.deploy(a);
        consume(a);
        log.push({ ...a, tick: t, second: t * 0.016, count: 1 });
        msg("");
      } else if (mode != 2) {
        throw Error(
          "Native engine rejected " +
            label(a) +
            " at " +
            clock(t * 0.016) +
            ". Reset or choose another plan.",
        );
      } else {
        sound.play("bad_move_06", 0.5, 400);
        msg("Deployment rejected · Try another tile");
        shake($("toast"));
      }
      if (mode != 2) {
        let old = pos;
        advance();
        if (pos != old) press = null;
      }
    }
    if (cmd.length) {
      updateDeck();
      coaching();
      if (mode == 2) steps();
    }
    applyState(s);
    if (mode == 1 && current() && tick(current()) > s.t)
      msg(
        "In " +
          Math.ceil((tick(current()) - s.t) * 0.016) +
          "s · " +
          label(current()),
      );
    if (s.done || s.t >= stopAt || s.pct == 100) end();
  } catch (e) {
    error(e);
    actions();
  } finally {
    if (ver == epoch) pending = false;
  }
}
function frame(now) {
  if (playing) {
    credit = Math.min(420, credit + (now - last) * speed);
    pump();
  }
  last = now;
  updateBoundary(now);
  if (drawNeeded || playing || (finished && bursts.length)) {
    draw(now);
    drawNeeded = false;
  }
  requestAnimationFrame(frame);
}
function end() {
  if (finished) return;
  if (log.length)
    sound.play(state.stars ? "winwinwin" : "battle_lost_02", 0.55);
  playing = false;
  finished = true;
  press = null;
  msg("");
  actions();
  drawNeeded = true;
  if (mode && log.length) {
    historyList.unshift({
      mode,
      t: state.t,
      pct: state.pct,
      stars: state.stars,
      date: new Date().toLocaleString(),
      log,
      unconfirmed,
      rank,
      planId: results[rank]?.id,
      key: key(),
      game: session.game,
      fingerprint: session.fingerprint,
    });
    historyList = historyList.slice(0, 50);
    if (!saveValue("nativeHistory", historyList))
      msg("History is in memory only. Export attempts before leaving.");
  }
  post("close").catch(() => {});
  review();
}
async function init() {
  bindMotion(document);
  sound.init();
  loadScenery();
  loadEffects();
  [levelArt, referenceLevels, baseArt, motionArt, portraits] =
    await Promise.all([
      api("/art/levels.json"),
      api("/reference-levels"),
      // Older installations can still display their original sprites.
      api("/art/base_view.json").catch(() => ({})),
      api("/art/motion.json").catch(() => ({})),
      api("/art/loadout.json").catch(() => ({})),
    ]);
  if (!cfg.levels) cfg.levels = cfg.layout ? {} : referenceLevels;

  requestAnimationFrame(frame);
  let [t, b, c] = await Promise.all([
    api("/types"),
    api("/art/b.json"),
    api("/api/army-catalogue"),
  ]);
  types = Object.fromEntries(Object.values(t).map((a) => [a.name, a]));
  bmap = b;
  cat = c.groups;
  for (let group of ["units", "heroes", "sieges", "spells"])
    for (let a of cat[group])
      units[a.id] = { name: a.name, id: a.nativeId || a.id };
  animations = await api("/artlist");
  for (let id of animations) img(id);
  for (const id of motionArt.models || []) img("model_" + id);
  img("ruins");
  for (let i = 1; i <= 3; i++) img("wall" + i);
  await prepare();
}
window.addEventListener("DOMContentLoaded", init);

// Keep audio independent of the worker clock and saved battle configuration.
const sound = (() => {
  const clips = new Map(),
    voices = new Map(),
    lastPlayed = new Map();
  let context,
    master,
    volume,
    previous = 45;

  function play(name, gain = 0.65, interval = 65, rate = 1, duration, cue) {
    if (!volume || document.hidden || !context) return;
    const buffer = clips.get(name) || (cue && clips.get("button_click"));
    const now = context.currentTime;
    const key = cue || name;
    if (!buffer || now - lastPlayed.get(key) < interval / 1000) return;
    if (voices.size >= 12 && gain < 0.5 && !cue) return;
    if (voices.size >= 18) voices.keys().next().value.stop();
    lastPlayed.set(key, now);
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffer;
    if (rate !== 1) source.playbackRate.value = rate;
    level.gain.value = gain;
    // Keep the attack of longer game clips, fading before the next interaction.
    if (duration && buffer.duration > duration * rate) {
      level.gain.setValueAtTime(gain, now + duration * 0.55);
      level.gain.linearRampToValueAtTime(0, now + duration);
    }
    source.connect(level).connect(master);
    voices.set(source, cue);
    source.onended = () => voices.delete(source);
    source.start();
    if (duration) source.stop(now + duration);
  }

  function stop(battleOnly = false) {
    for (const [voice, cue] of voices) {
      if (battleOnly && cue) continue;
      voice.stop();
      voices.delete(voice);
    }
    for (const key of lastPlayed.keys())
      if (!battleOnly || !cues[key]) lastPlayed.delete(key);
  }

  // Clip, gain, minimum gap (ms), playback rate, optional maximum length (s).
  const cues = {
    click: ["button_click", 0.8, 45],
    open: ["ui_gen_popup_large_open", 1.15, 100, 1.12, 0.44],
    close: ["ui_gen_popup_large_close", 1.08, 100, 1.18, 0.42],
    expand: ["ui_gen_popup_small_open", 1.9, 70, 1.15],
    collapse: ["ui_gen_popup_small_close", 2, 70, 1.1],
    on: ["wall_place_01", 0.35, 50, 1.34],
    off: ["wall_pickup_01", 0.35, 50, 1.05],
    select: ["sfx_ui_cardcollects_tap_01", 0.28, 65, 1.22, 0.22],
    tab: ["sfx_ui_battleoptions_select", 0.5, 80, 1.25, 0.34],
    apply: ["ui_sp_reward_chosen", 0.6, 180, 1.3, 0.48],
    blocked: ["sfx_ui_battleoptions_blocked", 0.43, 300],
    troop: ["troop_ui_select_01", 0.48, 50],
    spell: ["spell_ui_select_01", 0.63, 55],
    hero: ["hero_ui_select_01", 0.4, 65, 1.04, 0.36],
    siege: ["select_balloon_bus", 0.29, 80, 1.2, 0.4],
    activate: ["ui_sp_progress_small", 0.54, 110, 1.2, 0.27],
    pickup: ["build_pickup_05", 0.27, 95, 1.1],
    place: ["builder_hut_place_02", 0.31, 95, 1.04],
    wall: ["wall_place_01", 0.35, 90],
    erase: ["wall_pickup_01", 0.35, 90],
    pet: ["sfx_ui_cardcollects_tap_02", 0.28, 75, 1.2, 0.24],
    equipment: ["sfx_ui_cardcollects_tap_03", 0.28, 75, 1.18, 0.24],
    speed: ["sfx_ui_battleoptions_optionappear_01", 0.53, 90, 1.35, 0.3],
    export: ["UI_GoldRush_ButtonTap", 0.52, 160, 1.24, 0.4],
  };
  function ui(cue) {
    if (!Object.hasOwn(cues, cue)) return;
    const [name, gain, interval, rate, duration] = cues[cue];
    play(name, gain, interval, rate, duration, cue);
  }

  function setVolume(value) {
    volume = Math.min(100, Math.max(0, value));
    if (volume) previous = volume;
    else stop();
    $("volume").value = volume;
    $("volumeValue").value = volume + "%";
    $("mute").textContent = volume ? "Mute" : "Unmute";
    $("speaker").classList.toggle("muted", !volume);
    if (master)
      master.gain.setTargetAtTime(volume / 100, context.currentTime, 0.012);
    saveValue("warVolume", volume);
    saveValue("warPreviousVolume", previous);
  }

  async function preload() {
    // Decode before the first click, without opening an audio output device.
    const bank = await api("/art/sounds.json");
    const decoder = new OfflineAudioContext(1, 1, 44100);
    await Promise.allSettled(
      Object.entries(bank).map(async ([name, encoded]) => {
        const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
        clips.set(name, await decoder.decodeAudioData(bytes.buffer));
      }),
    );
    if (!clips.size) throw Error("No playable clips");
  }

  // Delegate from the document so rebuilt cards, lists and dialogs work immediately.
  function bindControls(doc) {
    doc.addEventListener("layout-cue", (event) => ui(event.detail));
    const controls =
      "button, input, select, textarea, summary, a[href], [role=button], .inventoryItem, #ref";
    doc.addEventListener(
      "pointerdown",
      (event) => {
        if (event.target.matches("select")) ui("expand");
        if (
          event.target.matches(
            "input:not([type=checkbox],[type=range],[type=radio]), textarea",
          )
        )
          ui("click");
      },
      true,
    );
    doc.addEventListener(
      "click",
      (event) => {
        const target = event.target.closest(controls);
        if (!target || target.disabled || target.closest("#deck")) return;
        if (
          target.matches(
            "input, select, textarea, #fit, #zoom, #plus, #minus, [aria-label^=Zoom], #mute, #speaker, #inspect, .dialogTitle button",
          )
        )
          return;
        if (target.matches("summary"))
          return ui(target.parentElement.open ? "collapse" : "expand");
        if (target.matches(".inventoryItem.pet")) return ui("pet");
        if (target.matches(".inventoryItem.equipment")) return ui("equipment");
        if (target.matches(".inventoryItem, .unit-card")) return ui("select");
        if (target.matches("#exportAttempts, #saveJSON, #png, #save"))
          return ui("export");
        if (target.matches('[title="Playback speed"]')) return ui("speed");
        if (target.matches("#lvList button")) return ui("pickup");
        if (target.matches("#undo, #redo"))
          return ui(target.id === "undo" ? "off" : "on");
        if (target.matches("#reopen, #extra")) return ui("expand");
        if (target.matches(".closePanel, #cancelLv, .red"))
          return ui("collapse");
        if (
          target.matches("#apply, #saveLv, #use, #setLv, #share, [data-open]")
        )
          return ui("apply");
        if (target.closest("#modes, #tools") || target.matches("[role=tab]"))
          return ui("tab");
        if (target.matches("[aria-pressed]"))
          return ui(target.ariaPressed === "true" ? "off" : "on");
        ui("click");
      },
      true,
    );
    doc.addEventListener(
      "change",
      (event) => {
        const target = event.target;
        if (target.matches("input[type=checkbox], input[type=radio]"))
          ui(target.checked ? "on" : "off");
        if (target.matches("select, input[type=file]")) ui("select");
      },
      true,
    );
    doc.addEventListener(
      "beforetoggle",
      (event) => {
        const open = event.newState === "open";
        if (event.target.matches("dialog")) ui(open ? "open" : "close");
        else if (event.target.matches("[popover]"))
          ui(open ? "expand" : "collapse");
      },
      true,
    );
  }

  function init() {
    const panel = $("soundPanel");
    previous = Number(savedValue("warPreviousVolume", 45)) || 45;
    setVolume(Number(savedValue("warVolume", 45)));
    function position() {
      const rect = $("speaker").getBoundingClientRect();
      panel.style.left =
        Math.max(5, Math.min(innerWidth - 280, rect.left - 12)) + "px";
      panel.style.bottom = innerHeight - rect.top + 8 + "px";
    }
    panel.addEventListener("beforetoggle", position);
    window.addEventListener("resize", position);
    $("volume").oninput = (event) => setVolume(event.target.valueAsNumber);
    $("volume").onchange = () => ui("click");
    $("mute").onclick = () => {
      setVolume(volume ? 0 : previous);
      if (volume) ui("on");
    };
    if (!window.AudioContext) {
      $("speaker").hidden = true;
      return;
    }
    preload().catch(() => {
      $("speaker").disabled = true;
      $("speaker").title =
        "Audio unavailable. See Practice audio in INSTALL.md";
    });
    function unlock() {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = volume / 100;
        master
          .connect(context.createDynamicsCompressor())
          .connect(context.destination);
      }
      if (context.state === "suspended") context.resume().catch(() => {});
    }
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
    });
    bindControls(document);
  }

  const deployments = {
    "Archer Queen": "archer_queen_deploy_01",
    "Barbarian King": "barbarian_king_deploy",
    "Grand Warden": "grand_warden_deploy_02",
    "Dragon Duke": "dragonduke_default_deploy",
    "Minion Prince": "MinionPrince_Default_Deploy",
    "Royal Champion": "Vo_RoyalChampion_Angry",
    Dragon: "dragon_deploy_01",
    "Dragon Rider": "dragon_rider_dep_01",
    "Baby Dragon": "babydragon_deploy_01",
    "Electro Dragon": "electro_dragon_sfx_dep_01",
    Balloon: "balloon_deploy_02",
    Minion: "garg_deploy_02",
    Barbarian: "barb_deploy_11",
    Archer: "archer_deploy_09",
    Giant: "giant_deploy_04",
    Goblin: "goblin_deploy_14",
    "P.E.K.K.A": "deploy_pekka_05",
    Healer: "healer_deploy_01",
    Witch: "witch_deploy_01",
    Headhunter: "headhunter_dep_01",
    "Hog Rider": "boarrider_deploy_01",
    Golem: "stone_golem_deploy_01",
    Rage: "bottle_rage_magic_07v2",
    Freeze: "freeze_spell_01",
    Clone: "copy_spell_deploy_01",
    Poison: "vial_poison_hit_gound_01",
    Invisibility: "invis_spell_01",
    Healing: "bottle_heal_magic_03",
    Jump: "bottle_jump_spell_01",
    Lightning: "bottle_break_04_lightning_01",
  };
  const abilities = {
    "Archer Queen": "archer_invis_01v2",
    "Barbarian King": "barb_king_rage_fist_01",
    "Grand Warden": "grand_warden_shield_01",
    "Dragon Duke": "dragonduke_default_enrage",
  };
  function deploy(action) {
    const name = unit(action).name;
    if (action.kind === "hero_ability")
      return play(abilities[name] || "hero_energized", 0.7, 300);
    if (action.kind === "siege_release") return play("explosion_02");
    const fallback =
      action.kind === "spell"
        ? "magic_bottle_fall_05"
        : action.kind === "siege"
          ? "battle_ram_deploy_01"
          : "tiny_deploy_05";
    play(deployments[name] || fallback, 0.6, 310);
  }

  const shots = {
    cannon: "cannon_fire_01",
    mortar: "mortar_fire_02_with_fall",
    arrow: "bow_attack",
    bolt: "arrow_hit_07",
    fire: "dragon_attack_01",
    magic: "wizard_hit_01",
    frost: "wizard_hit_01",
    wind: "air_cannon_fire_04",
    heal: "healer_attack_01",
    missile: "explosion_02",
  };
  const rewards = [
    "clash_get_first_star_01",
    "clash_get_second_star_01",
    "clash_get_third_star_01",
  ];
  function frame(before, after) {
    if (after.stars > before.stars) play(rewards[after.stars - 1], 0.8);
    if (after.beams?.length) play("tesla_zap_01", 0.17, 700);
    // Odd ticks can carry the exact same projectile sample forward.
    if (after.shots !== before.shots) {
      for (const [id, type] of after.shots || []) {
        if (after.trails?.has(id)) continue;
        const family = motionArt.projectiles?.[type]?.family;
        if (shots[family]) play(shots[family], 0.22, 380);
      }
    }
    if (after.pct > before.pct) play("giant_attack_hit_01", 0.18, 260);
  }

  return {
    init,
    bindControls,
    play,
    ui,
    stop,
    stopBattle: () => stop(true),
    deploy,
    frame,
  };
})();
