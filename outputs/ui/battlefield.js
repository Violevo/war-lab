"use strict";
const C = ctx;
function point(x, y) {
  return [(x - y) * 14, (x + y - 50) * 10.5];
}
// The Home Village exclusion area is fixed at the start of an attack.
// Trace only exposed tile edges, including gaps inside the base.
let deploymentArea;
function buildDeploymentArea(blockers) {
  const cells = new Uint8Array(50 * 50);
  for (const [x, y, w, h] of blockers) {
    for (let j = Math.max(0, y - 1); j < Math.min(50, y + h + 1); j++)
      for (let i = Math.max(0, x - 1); i < Math.min(50, x + w + 1); i++)
        cells[j * 50 + i] = 1;
  }
  const blocked = (x, y) =>
    x >= 0 &&
    y >= 0 &&
    x < 50 &&
    y < 50 &&
    !!cells[Math.floor(y) * 50 + Math.floor(x)];
  const path = new Path2D();
  function edge(x, y, u, v) {
    path.moveTo(...point(x, y));
    path.lineTo(...point(u, v));
  }
  for (let y = 0; y < 50; y++)
    for (let x = 0; x < 50; x++) {
      if (!blocked(x, y)) continue;
      if (!blocked(x - 1, y)) edge(x, y, x, y + 1);
      if (!blocked(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!blocked(x, y - 1)) edge(x, y, x + 1, y);
      if (!blocked(x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    }
  return { blocked, path, opacity: 0 };
}
function needsDropZone(card) {
  return card && !power(card) && card.kind !== "spell";
}
// Wall time keeps feedback independent of the first deployment and replay speed.
function revealBoundary() {
  const area = deploymentArea;
  area.start = performance.now();
  area.from = area.opacity;
}
function updateBoundary(now) {
  const area = deploymentArea;
  if (area?.start == null) return;
  const age = Math.max(0, now - area.start);
  let opacity = 1;
  if (age >= 3000 || finished) {
    area.start = null;
    opacity = 0;
    if ($("toast").textContent === dropWarning) msg("");
  } else if (!reducedMotion?.matches) {
    if (age < 120) opacity = area.from + (1 - area.from) * (age / 120);
    else if (age > 2500) opacity = (3000 - age) / 500;
  }
  if (area.opacity !== opacity) {
    area.opacity = opacity;
    drawNeeded = true;
  }
}
function drawBoundary() {
  C.save();
  C.globalAlpha *= deploymentArea.opacity;
  C.lineCap = "round";
  C.strokeStyle = "#710810b0";
  C.lineWidth = 4 / scale;
  C.stroke(deploymentArea.path);
  C.strokeStyle = "#ff3832";
  C.lineWidth = 2.2 / scale;
  C.stroke(deploymentArea.path);
  C.restore();
}
function oval(x, y, w, h, color) {
  C.beginPath();
  C.ellipse(x, y, w, h, 0, 0, 7);
  C.fillStyle = color;
  C.fill();
}
function line(x, y, u, v, w, color) {
  C.beginPath();
  C.moveTo(x, y);
  C.lineTo(u, v);
  C.lineWidth = w;
  C.strokeStyle = color;
  C.stroke();
}
function ring(x, y, r, col, fill) {
  let [u, v] = point(x, y);
  oval(u, v, r * 19.8, r * 14.85, fill);
  C.lineWidth = 1.8 / scale;
  C.strokeStyle = col;
  C.stroke();
}
function bar(x, y, hp, col) {
  line(x - 15, y, x + 15, y, 6, "#171223");
  line(x - 14, y, x - 14 + 28 * hp, y, 3.7, col);
}
function world(e) {
  let r = field.getBoundingClientRect(),
    u = (e.clientX - r.left - cx) / scale / 28,
    v = (e.clientY - r.top - cy) / scale / 21;
  return { x: 25 + u + v, y: 25 + v - u };
}
function zoom(f, x = 0, y = 0) {
  let q = Math.min(5, Math.max(0.75, z * f));
  ox = x + ((ox - x) * q) / z;
  oy = y + ((oy - y) * q) / z;
  z = q;
  $("fit").textContent = Math.round(z * 100) + "%";
  drawNeeded = true;
}
function resetView() {
  z = 1;
  ox = oy = 0;
  zoom(1);
}
const scout = $("scout");
$("inspect").onclick = () => {
  if (scout.open) return scout.close();
  if (!session || live || busy || pending || finished) return;
  const camera = { z, ox, oy, grid };
  const section = field.parentElement;
  const nav = $("inspect").parentElement;
  press = mouse = null;
  setGrid(false);
  scout.append(field, nav);
  $("inspect").textContent = "Exit view";
  scout.onclose = () => {
    section.prepend(field);
    section.append(nav);
    $("inspect").textContent = "View base";
    press = mouse = null;
    ({ z, ox, oy } = camera);
    setGrid(camera.grid);
    zoom(1);
    $("inspect").focus();
  };
  scout.showModal();
  resetView();
};
function spirit(type, t) {
  let hero = type >= 28000000 && type < 29000000;
  let col =
    {
      28000001: "#ab5fdd",
      28000000: "#ffba40",
      28000004: "#23acdb",
      28000002: "#8049c8",
      28000007: "#e05232",
      28000006: "#539aff",
    }[type] || "#f7cd85";
  let f = Math.sin(t * 0.3);
  if (!hero) C.scale(0.56, 0.56);
  C.strokeStyle = "#39212f";
  C.lineWidth = 1.6;
  function poly(c, ...a) {
    C.beginPath();
    for (let i = 0; i < a.length; i += 2) C.lineTo(a[i], a[i + 1]);
    C.closePath();
    C.fillStyle = c;
    C.fill();
    C.stroke();
  }
  for (let i of [-1, 1]) {
    oval(i * 5, -3 + i * f * 3, 5, 4, "#452328");
    if (type == 28000007 || type == 28000006 || !hero)
      poly(col, 0, -18, i * 24, -34 - f * 9, i * 20, -16 - f * 8, i * 7, -10);
  }
  poly(col, -10, -25, 8, -25, 10, -3, -14, -2, -17, -7 + f * 2);
  oval(1, -17, 9, 11, "#3c445e");
  line(-7, -13, 10, -14, 4, "#f5bc46");
  oval(0, -32, 13, 13, col);
  oval(4, -30, 10, 9, "#ffbb87");
  poly(
    "#ffcf57",
    -10,
    -36,
    -12,
    -46,
    -4,
    -41,
    1,
    -48,
    6,
    -41,
    12,
    -45,
    11,
    -36,
  );
  oval(2, -39, 2, 3, "#be294c");
  for (let i of [1, 10]) {
    oval(i, -31, 2, 2.5, "white");
    oval(i + 1, -31, 1.3, 2, "#2b163a");
  }
  if (type == 28000002)
    poly("white", -6, -28, 1, -26, 12, -27, 7, -11, -5, -19);
  line(15, -6, 18 + f * 4, -34, 3, "#ffcd6a");
  if (type == 28000001) {
    C.beginPath();
    C.arc(10, -19, 16, -1.5, 1.5);
    C.strokeStyle = "#ffdc66";
    C.lineWidth = 3;
    C.stroke();
    line(6, -19, 32, -19, 2, "#f4eee6");
  } else if (type == 28000004) {
    oval(-7, -15, 8, 10, "#ffd447");
    oval(-7, -15, 6, 8, "#3092c5");
  } else oval(18 + 4 * f, -35, 5, 6, "#96edff");
}
let baseArt = {};
let villageTerrain, canopy;
let villageVisible = true;
try {
  villageVisible = localStorage.warScenery !== "war";
} catch {
  // Browsers can disable storage while still allowing local practice.
}
async function loadScenery() {
  // Optional in older installs. Build the static composite once, outside the frame loop.
  const meadow = img("meadow"),
    shore = img("shore");
  try {
    await Promise.all([meadow.decode(), shore.decode()]);
  } catch {
    return;
  }
  const terrain = document.createElement("canvas");
  const ratio = 0.68;
  terrain.width = Math.round(3618 * ratio);
  terrain.height = Math.round(2352 * ratio);
  const brush = terrain.getContext("2d");
  // Register each export's diamond center with the war map's tile origin.
  const layer = (image, x, y) =>
    brush.drawImage(
      image,
      Math.round((1809 - x) * ratio),
      Math.round((1176 - y) * ratio),
    );
  brush.filter = "hue-rotate(15deg) saturate(1.2) brightness(.78)";
  layer(meadow, 1895, 1188);
  brush.filter = "hue-rotate(10deg) saturate(1.22) brightness(.88)";
  layer(shore, 2862, 1279);
  brush.filter = "none";
  // Continue the tree line at its original scale beyond the finite map.
  // Mirror a patch of the south-east canopy so neighboring edges match.
  const tile = document.createElement("canvas");
  const size = 320;
  tile.width = tile.height = 2 * size;
  const trees = tile.getContext("2d");
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      trees.setTransform(x, 0, 0, y, size, size);
      trees.drawImage(terrain, 1920, 1180, size, size, 0, 0, size, size);
    }
  canopy = C.createPattern(tile, "repeat");
  canopy.setTransform(new DOMMatrix().rotate(23).scale(0.86));
  // Feather just the edge of the export, outside the deployment diamond.
  brush.globalCompositeOperation = "destination-in";
  for (const [w, h] of [
    [terrain.width, 0],
    [0, terrain.height],
  ]) {
    const fade = brush.createLinearGradient(0, 0, w, h);
    const edge = 68 / (w + h);
    fade.addColorStop(0, "transparent");
    fade.addColorStop(edge, "black");
    fade.addColorStop(1 - edge, "black");
    fade.addColorStop(1, "transparent");
    brush.fillStyle = fade;
    brush.fillRect(0, 0, terrain.width, terrain.height);
  }
  villageTerrain = terrain;
  const button = $("scenery");
  button.hidden = false;
  function refresh() {
    button.ariaPressed = String(villageVisible);
    button.title = villageVisible ? "Show war scenery" : "Show village scenery";
    drawNeeded = true;
  }
  button.onclick = () => {
    villageVisible = !villageVisible;
    try {
      localStorage.warScenery = villageVisible ? "village" : "war";
    } catch {
      msg("Scenery preference is in memory only.");
    }
    refresh();
  };
  refresh();
}
function drawBaseTerrain(terrain, w, h) {
  // The war background was exported at 68% of its original size. The
  // game projects one tile step to (28, 21), twice our canvas units.
  const unit = 0.5 / 0.68;
  if (terrain === villageTerrain) {
    const x = -cx / scale,
      y = -cy / scale;
    const width = w / scale,
      height = h / scale;
    C.fillStyle = canopy;
    C.fillRect(x, y, width, height);
    const sea = C.createLinearGradient(-246, 328, -339, 452);
    sea.addColorStop(0, "#0c1a0b66");
    sea.addColorStop(1, "#0c435e");
    C.fillStyle = sea;
    C.fillRect(x, y, width, height);
    C.drawImage(
      terrain,
      -1809 / 2,
      -1176 / 2,
      terrain.width * unit,
      terrain.height * unit,
    );
    return;
  }
  // Extra-wide or tall windows can expose the finite image edges. Stretch
  // only the outer cliffs and forest, never the field or its stone border.
  function slices(start, pixels, margin, extent) {
    const end = start + pixels * unit;
    if (extent <= Math.min(-start, end))
      return [[0, pixels, start, end - start]];
    const first = (-margin - start) / unit;
    const last = (margin - start) / unit;
    const left = Math.min(start, -extent);
    const right = Math.max(end, extent);
    return [
      [0, first, left, -margin - left],
      [first, last - first, -margin, margin * 2],
      [last, pixels - last, margin, right - margin],
    ];
  }
  const columns = slices(
    -1809 / 2,
    terrain.naturalWidth ?? terrain.width,
    660,
    w / (2 * scale),
  );
  const rows = slices(
    -1176 / 2,
    terrain.naturalHeight ?? terrain.height,
    510,
    h / (2 * scale),
  );
  for (const [sx, sw, x, width] of columns)
    for (const [sy, sh, y, height] of rows)
      C.drawImage(terrain, sx, sy, sw, sh, x, y, width, height);
}
function drawBaseLayer(bounds, x, y, im = img(bounds.image)) {
  if (im.naturalWidth)
    C.drawImage(
      im,
      x + bounds.x / 2,
      y + bounds.y / 2,
      bounds.w / 2,
      bounds.h / 2,
    );
}
function baseLight(x, y, radius, color) {
  const light = C.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, "transparent");
  C.save();
  C.globalCompositeOperation = "lighter";
  C.fillStyle = light;
  C.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  C.restore();
}
function drawBaseBuilding(item, bounds, im, x, y) {
  // Symbols register at the back corner. The layout uses tile centers.
  const back = y - item.n * 10.5;
  if (bounds.ground) {
    if (item.key === "Army Camp") {
      // The ring of stones centers on the fire, unlike the offset shadows.
      const stones = img(bounds.ground.image);
      const w = bounds.ground.w * 0.45;
      const h = bounds.ground.h * 0.45;
      if (stones.naturalWidth) C.drawImage(stones, x - w / 2, y - h / 2, w, h);
    } else drawBaseLayer(bounds.ground, x, back);
  }
  const still = bounds.image && img(bounds.image);
  const sprite = still?.naturalWidth ? still : im;
  if (!sprite.naturalWidth) return;
  drawBaseLayer(bounds, x, back, sprite);
  if (item.key === "Army Camp") {
    baseLight(x, y - 4, 43, "#ff793670");
    baseLight(x, y - 9, 18, "#ffcc78b0");
  } else if (item.key === "Inferno Tower") {
    baseLight(x, y, 20, "#ff501496");
  } else if (item.key === "Elixir Storage" && item.level >= 11) {
    baseLight(x, y - 24, 26, "#ffa3ff65");
    baseLight(x + 7, y - 36, 12, "#fff9ff91");
  }
  if (item.hp < 1 && item.key !== "Wall")
    bar(x, back + bounds.y / 2 - 5, item.hp, "#fea64b");
}
let motionArt = {},
  tracks = new Map(),
  buildingsById = new Map();

function motionSheet(type, level) {
  const levels = motionArt.actors?.[type]?.levels;
  if (!levels) return;
  return motionArt.sheets[levels[level - 1] || levels.findLast(Boolean)];
}
function preloadMotion(item) {
  const sheet = motionSheet(item.id, item.level);
  if (sheet) img(sheet.image);
  for (const passenger of item.garrison || []) preloadMotion(passenger);
}

// Capture once per engine snapshot. Redraws and camera changes never advance a gait.
function trackActors(sample) {
  const next = new Map();
  const visuals = new Map((sample.vis || []).map((v) => [v[0], v]));
  const positions = new Map();
  for (const [id, , x, y] of sample.actors || [])
    positions.set(id, { x: x / 512, y: y / 512 });
  for (const [id, type, , , hp, max] of sample.actors || []) {
    if (max > 0 && hp <= 0) continue;
    const { x, y } = positions.get(id);
    const [, team, level, , , target, flags] = visuals.get(id) || [];
    const info = motionArt.actors?.[type] || {};
    const sheet = motionSheet(type, level);
    const air = flags >= 0 ? !!(flags & 1) : !!info.flying;
    const aim = positions.get(target) || buildingsById.get(target);
    let old = tracks.get(id);
    // A recall or a new summon should never slide across the board.
    if (
      old?.type !== type ||
      sample.t < old.tick ||
      Math.hypot(x - old.x, y - old.y) > 4
    )
      old = null;
    const fromX = old?.x ?? x,
      fromY = old?.y ?? y;
    const distance = Math.hypot(x - fromX, y - fromY);
    const moving = distance > 0.002;
    const action =
      aim && (!moving || info.mobileAttack)
        ? "attack"
        : moving
          ? "walk"
          : "idle";
    const dx = moving ? x - fromX : aim ? aim.x - x : 0;
    const dy = moving ? y - fromY : aim ? aim.y - y : 0;
    const horizontal = dx - dy,
      vertical = dx + dy;
    // One half turn, from up to down. The opposite side is mirrored.
    const bearing =
      dx || dy
        ? Math.atan2(Math.abs(horizontal), -vertical) / Math.PI
        : (old?.bearing ?? 0.75);
    const flip =
      Math.abs(horizontal) > 0.001 ? horizontal < 0 : (old?.flip ?? false);
    // Follow the shorter arc through the heading seam, even across a mirror.
    const heading = (flip ? -bearing : bearing) * Math.PI;
    const delta = heading - (old?.heading ?? heading);
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const start =
      old?.action === action && (action !== "attack" || old.target === target)
        ? old.start
        : sample.t;
    const stride = old?.stride ?? (id % 31) * 29;
    const step = (distance * 100000) / (info.speed || 200);
    next.set(id, {
      id,
      type,
      x,
      y,
      hp,
      max,
      team,
      air,
      info,
      sheet,
      aim,
      target,
      level,
      heading,
      turn,
      born: old?.born ?? sample.t,
      hurt: old && hp < old.hp ? sample.t : old?.hurt,
      release: old?.start === start ? old.release : undefined,
      tick: sample.t,
      action,
      start,
      bearing,
      flip,
      fromX,
      fromY,
      stride: stride + step,
      step,
    });
  }
  // Anchor a ranged release to a new shot only when both the catalogue
  // and the observed origin identify a single plausible shooter.
  const existing = new Set((prev.shots || []).map(([id]) => id));
  for (const [id, type, x, y] of sample.shots || []) {
    const sources = motionArt.sources?.[type];
    if (existing.has(id) || !sources?.actors || sources.buildings) continue;
    const candidates = [...next.values()].filter(
      (a) =>
        a.action === "attack" &&
        sources.actors.includes(a.type) &&
        Math.hypot(a.x - x / 512, a.y - y / 512) < 1.3,
    );
    if (candidates.length === 1) candidates[0].release = sample.t;
  }
  tracks = next;
}

// Release timing is cosmetic. A lock supplies a bearing, never a damage event.
// Leave a wind-up on the first swing and play the recovery across the cycle boundary.
function attackPhase(actor, tick, windup = 0.45) {
  const period = actor.info.attackMs || 1000;
  const elapsed = (tick - (actor.release ?? actor.start)) * 16;
  const age = elapsed - (actor.release == null ? period * 0.8 : 0);
  if (age < 0) return age;
  const cycle = age % period;
  return cycle >= period * (1 - windup) ? cycle - period : cycle;
}

function modelPose(actor, tick, blend) {
  const { type, action, info, air, bearing } = actor;
  const clock = tick * 16 + (actor.id % 37) * 41;
  const gait = air ? clock : actor.stride - actor.step * (1 - blend);
  const period = info.attackMs || 1000;
  const windup = 0.375 * Math.min(period, 800);
  const elapsed = attackPhase(actor, tick, windup / period) + windup;
  const attack =
    action === "attack" && elapsed >= 0 && elapsed < Math.min(period, 800);
  const row = attack ? 2 : action === "walk" ? 0 : 1;
  const frame = attack
    ? Math.floor((16 * elapsed) / Math.min(period, 800))
    : row === 0
      ? Math.floor(gait / 48) % 12
      : Math.floor(clock / (air ? 80 : 130)) % 8;
  // Older local sheets contain three bearings for each action.
  const views = assets["model_" + type]?.naturalHeight === 144 * 15 ? 5 : 3;
  const direction =
    views === 5
      ? Math.round(bearing * 4)
      : bearing < 0.35
        ? 0
        : bearing > 0.65
          ? 2
          : 1;
  const size = {
    28000000: 88,
    28000001: 74,
    28000002: 82,
    28000004: 73,
    28000006: 83,
    28000007: 93,
    73000000: 34,
    73000001: 51,
    73000002: 39,
    73000003: 46,
  }[type];
  const lift = air ? (type >= 73000000 ? 17 : 24) : 0;
  return {
    frame: [
      frame * 144,
      (row * views + direction) * 144,
      144,
      144,
      -72,
      -144 * (0.74 + lift / size),
    ],
    mirror: true,
    scale: size / 144,
    shadow: size * 0.16,
    top: -lift - size * 0.53,
  };
}

function clipPose(actor, tick, blend) {
  const { sheet, action, bearing, info, air } = actor;
  const clock = tick * 16 + (actor.id % 37) * 41;
  const index = sheet[action] ?? sheet.idle ?? sheet.walk ?? 0;
  const clip = sheet.clips[index];
  const views = clip.directions;
  const direction =
    views.length === 3
      ? bearing < 0.35
        ? 0
        : bearing > 0.65
          ? 2
          : 1
      : Math.round(bearing * (views.length - 1));
  const frames = views[direction];
  let ms = clock;
  if (action === "walk" && !air) ms = actor.stride - actor.step * (1 - blend);
  if (action === "attack" && index !== sheet.walk && index !== sheet.idle) {
    const length = (frames.length * 1000) / clip.fps;
    const cycle = info.attackMs || length;
    const contact =
      (Math.min(frames.length - 1, sheet.contact || 0) * 1000) / clip.fps;
    const rate = Math.max(1, length / cycle);
    const age = attackPhase(actor, tick, contact / rate / cycle);
    ms = contact + age * rate;
    if (ms < 0 || ms >= length) {
      if (sheet.idle != null)
        return clipPose({ ...actor, action: "idle" }, tick, blend);
      ms = 0;
    }
  }
  const frame = frames[Math.floor((ms * clip.fps) / 1000) % frames.length];
  return {
    frame,
    scale: (clip.scale * (info.scale || 1)) / 2,
    mirror: views.length > 1,
    pivot: clip.pivots?.[direction],
  };
}

function actorPose(actor, tick, blend) {
  const [u, v] = point(
    actor.fromX + (actor.x - actor.fromX) * blend,
    actor.fromY + (actor.y - actor.fromY) * blend,
  );
  const heading = actor.heading - actor.turn * (1 - blend);
  const pose = {
    ...actor,
    bearing: Math.acos(Math.cos(heading)) / Math.PI,
    flip: Math.sin(heading) < 0,
  };
  const hero = actor.type >= 28000000 && actor.type < 29000000;
  const model = actor.type >= 28000000 && assets["model_" + actor.type];
  const image = model || (actor.sheet && img(actor.sheet.image));
  const clip =
    image?.naturalWidth &&
    (model ? modelPose(pose, tick, blend) : clipPose(pose, tick, blend));
  const age = Math.max(0, tick - actor.born);
  const time = tick + (actor.id % 37) * 3;
  const phase = actor.action === "attack" ? attackPhase(actor, tick) : Infinity;
  const kick = Math.max(0, 1 - Math.abs(phase) / 155);
  // Keep projected feet fixed. Float above the ground and lean into a release.
  const move = !reducedMotion?.matches;
  const float = actor.air && move ? Math.sin(time * 0.115) * 2.25 : 0;
  const thrust = move ? kick * kick * (hero ? 3.2 : 2.2) : 0;
  const offsetX = Math.sin(heading) * thrust;
  const offsetY = float - Math.cos(heading) * thrust * 0.75;
  return {
    ...pose,
    u,
    v,
    hero,
    image,
    clip,
    time,
    age,
    tick,
    offsetX,
    offsetY,
  };
}

function drawActor(actor) {
  const { u, v, type, team, hp, max, hero, air, clip, time } = actor;
  C.save();
  C.translate(u, v);
  if (!reducedMotion?.matches && actor.age < 21 && actor.born > 0) {
    const f = actor.age / 21;
    const radius = (hero ? 23 : 14) * (0.4 + f);
    C.globalAlpha = 1 - f;
    oval(0, 0, radius, radius * 0.7, team === 1 ? "#ff574d55" : "#ffe56855");
    effect("dust", 0, 0, f, radius / 92, 0.65);
    C.globalAlpha = 1;
  }
  if (clip?.shadow) oval(0, 0, clip.shadow, clip.shadow * 0.55, "#25121861");
  C.translate(actor.offsetX, actor.offsetY);
  if (!reducedMotion?.matches) {
    if (air) C.rotate(Math.sin(time * 0.087) * 0.038);
    if (actor.age < 10 && actor.born > 0) {
      const f = Math.min(1, actor.age / 10);
      const size = 1 - 0.32 * (1 - f) ** 2 + 0.09 * Math.sin(f * Math.PI);
      C.scale(size, size);
    }
  }
  let top;
  if (clip) {
    if (actor.flip && clip.mirror) C.scale(-1, 1);
    const [sx, sy, w, h, x, y] = clip.frame;
    const k = clip.scale;
    C.drawImage(actor.image, sx, sy, w, h, x * k, y * k, w * k, h * k);
    // The bar stays above the wing stroke, even when the wings fold.
    if (clip.top == null && actor.sheet.roof == null) {
      const rest = actor.sheet.clips[actor.sheet.idle ?? actor.sheet.walk ?? 0];
      actor.sheet.roof =
        (Math.min(...rest.directions.flat().map((f) => f[5])) *
          rest.scale *
          (actor.info.scale || 1)) /
        2;
    }
    top = clip.top ?? actor.sheet.roof;
  } else {
    // Model strips and older installations use the original twelve cells.
    const image = assets[type];
    const size = hero
      ? 64
      : type >= 73000000
        ? 35
        : { 4000052: 93, 4000008: 66, 4000065: 52, 4000005: 42 }[type] || 32;
    const lift = air && type >= 28000000 ? 24 : 0;
    oval(0, 0, size * 0.21, size * 0.1, "#25121861");
    if (actor.flip) C.scale(-1, 1);
    top = -48;
    if (image?.naturalWidth) {
      const fw = image.naturalWidth / 12,
        h = (image.height * size) / fw;
      top = -h * (type >= 28000000 ? 0.82 : 1) - lift;
      const frame =
        !air && actor.action !== "walk" ? 0 : Math.floor(time / 5) % 12;
      C.drawImage(
        image,
        frame * fw,
        0,
        fw,
        image.height,
        -size / 2,
        top,
        size,
        h,
      );
    } else spirit(type, time);
  }
  C.restore();
  top += actor.offsetY;
  if (actor.tick - actor.hurt < 6 && !reducedMotion?.matches)
    baseLight(u, v + top * 0.55, hero ? 17 : 10, "#ff794959");
  if (max > 0 && hp >= 0 && (hero || hp < max)) {
    const radius = hero ? 15 : 10;
    line(
      u - radius - 1,
      v + top - 3,
      u + radius + 1,
      v + top - 3,
      4.6,
      "#211523",
    );
    line(
      u - radius,
      v + top - 3,
      u - radius + (2 * radius * hp) / max,
      v + top - 3,
      2.7,
      team === 1 ? "#ff6663" : "#a0ff71",
    );
    if (hero && actor.level && scale > 0.55) {
      C.save();
      C.translate(u - radius - 5, v + top - 3);
      const k = Math.max(0.78, 1 / scale);
      C.scale(k, k);
      C.fillStyle = team === 1 ? "#792328" : "#562176";
      C.fillRect(-7, -6, 14, 12);
      C.strokeStyle = "#f6e4b8";
      C.lineWidth = 1;
      C.strokeRect(-7, -6, 14, 12);
      C.fillStyle = "white";
      C.textAlign = "center";
      C.font = "bold 8px Arial";
      C.fillText(String(actor.level), 0, 3, 13);
      C.restore();
    }
  }
}

function drawAttack(actor, tick) {
  if (actor.action !== "attack" || !actor.aim) return;
  const { type, aim, bearing, flip } = actor;
  const u = actor.u + actor.offsetX,
    v = actor.v + actor.offsetY;
  const age = attackPhase(actor, tick);
  const [x, y] = point(aim.x, aim.y);
  const height = tracks.get(actor.target)?.air ? 32 : aim.n ? aim.n * 5 : 10;
  const end = y - height;
  if (type === 4000005 || type === 4000057) {
    if (age < -340 || age > 0) return;
    const f = 1 + age / 340;
    const bx = u + (x - u) * f,
      by = v - 24 + (end - v + 24) * f * f;
    oval(bx, by, 3.6, 4, "#241827");
    oval(bx - 1, by - 1, 1.6, 1.7, "#737189");
    oval(bx + 1, by - 4, 1.3, 1.3, "#ffb634");
    return;
  }
  if (![4000008, 4000023, 4000059, 4000063].includes(type)) return;
  const electric = type === 4000059;
  const duration = type === 4000063 ? 700 : electric ? 190 : 420;
  const f = (age + duration * 0.72) / duration;
  if (f < 0 || f > 1) return;
  const angle = bearing * Math.PI;
  const { pivot, scale: k } = actor.clip || {};
  const sx =
    u + (flip ? -1 : 1) * (pivot ? pivot[0] * k : Math.sin(angle) * 21);
  const sy =
    v + (pivot ? pivot[1] * k : -(electric ? 45 : 30) - Math.cos(angle) * 10);
  C.save();
  C.globalAlpha = Math.min(1, f * 7, (1 - f) * 5);
  if (electric || type === 4000063) {
    const color = electric ? "#69caff" : "#ff6f19";
    let px = sx,
      py = sy;
    for (let i = 1; i <= 9; i++) {
      const r = i / 9,
        wobble = electric && i < 9 ? 4 : 0;
      const tx =
        sx + (x - sx) * r + Math.sin(i * 7 + Math.floor(tick / 2)) * wobble;
      const ty =
        sy + (end - sy) * r + Math.cos(i * 5 + Math.floor(tick / 2)) * wobble;
      line(px, py, tx, ty, 4, color);
      line(px, py, tx, ty, 1.6, "#ffffed");
      px = tx;
      py = ty;
    }
    baseLight(x, end, 17, color);
  } else {
    const front = Math.min(1, f * 2.6);
    const back = Math.max(0, (f - 0.52) * 2.08);
    // Overlap soft flame edges, then draw a narrower, hotter core.
    for (const [width, color] of [
      [1.5, "#ff491542"],
      [1, "#ff801ec9"],
      [0.52, "#fff8a9"],
    ]) {
      for (let i = 0; i <= 16; i++) {
        const r = front - ((front - back) * i) / 16;
        const wave = Math.sin(7 * r - tick * 0.43 + actor.id);
        const size =
          width *
          (1.7 + 4.8 * r) *
          (0.88 + 0.12 * wave) *
          (type === 4000023 ? 0.67 : 1);
        const px = sx + (x - sx) * r + wave * r * 3;
        const py = sy + (end - sy) * r + Math.cos(13 * r + tick * 0.38) * r * 2;
        oval(px, py, size, size, color);
      }
    }
    for (let i = 0; i < 8; i++) {
      const r = front * ((i * 0.73 + f * 2) % 1);
      oval(
        sx + (x - sx) * r + Math.sin(i * 17) * r * 10,
        sy + (end - sy) * r - Math.cos(i * 13) * r * 8 - f * 7,
        1,
        1.6,
        "#ffdd69",
      );
    }
    baseLight(sx, sy, 12, "#ff742979");
    if (front === 1) baseLight(x, end, 20, "#ff7d2c9f");
  }
  C.restore();
}

// A trail ending is a visual cue only. The bridge doesn't report hit positions.
const burstSizes = new Map([
  ["mortar", 16],
  ["cannon", 9],
  ["fire", 11],
  ["missile", 13],
  ["magic", 8],
]);
function trackTrails(sample) {
  if (
    reducedMotion?.matches ||
    sample.shots === prev.shots ||
    !sample.trails?.size
  )
    return;
  const flying = new Set((sample.shots || []).map((row) => row[0]));
  let count = 0;
  for (const [id, type, x, y] of sample.trails.values()) {
    if (flying.has(id)) continue;
    const kind = motionArt.projectiles?.[type]?.family;
    const radius = burstSizes.get(kind);
    if (!radius) continue;
    bursts.push({ spark: { id, x, y, radius, kind }, tick: prev.t });
    if (++count === 8) break;
  }
}
function trailEnd({ id, x, y, radius, kind }, age) {
  const f = age / 18;
  if (f >= 1 || reducedMotion?.matches) return false;
  if (f < 0) return true;
  const [u, v] = point(x / 512, y / 512);
  const py = v - (kind === "missile" ? 28 : 12);
  const hot = kind !== "magic";
  C.save();
  C.globalAlpha *= 1 - f;
  baseLight(u, py, radius * 1.6, hot ? "#ff912baa" : "#ae89ffbb");
  effect("blast", u, py, f, radius / 175, 0.86, hot);
  for (let i = 0; i < 5; i++) {
    const a = id + i * 1.257;
    const dx = Math.cos(a) * radius,
      dy = Math.sin(a) * radius * 0.7;
    const h = f * 1.45;
    line(
      u + dx * f,
      py + dy * f,
      u + dx * h,
      py + dy * h,
      1.4,
      hot ? "#ffe684" : "#c3faff",
    );
  }
  C.restore();
  return true;
}

function drawProjectiles(blend) {
  // Hold the last trail instead of interpolating the same segment twice.
  if (state.shots === prev.shots) blend = 1;
  for (const shot of state.shots || []) {
    const [id, type, x, y] = shot;
    const old = state.trails?.get(id) || shot;
    const dx = x - old[2],
      dy = y - old[3];
    const [u, v] = point(
      (x - dx * (1 - blend)) / 512,
      (y - dy * (1 - blend)) / 512,
    );
    const hint = motionArt.projectiles?.[type];
    const kind = hint?.family;
    const h = Math.max(10, Math.min(38, (hint?.startHeight || 1.2) * 19));
    const py = v - h;
    const angle = Math.atan2((dx + dy) * 0.75, dx - dy);
    const shaft = kind === "arrow" || kind === "bolt";
    const shell = kind === "mortar" || kind === "cannon";
    if (kind === "missile" && (dx || dy) && !reducedMotion?.matches) {
      for (let i = 1; i <= 5; i++) {
        const d = 10 + i * 3;
        oval(
          u - Math.cos(angle) * d,
          py - Math.sin(angle) * d,
          1 + i * 0.52,
          1 + i * 0.45,
          `rgba(225,217,199,${0.29 - i * 0.05})`,
        );
      }
    }
    const tail = shaft ? 9 : shell ? 4 : 12;
    const color =
      {
        heal: "#ffe990",
        magic: "#c280ff",
        frost: "#84dfff",
        wind: "#e0faff",
        arrow: "#634029",
        bolt: "#692046",
        fire: "#ff6823",
        missile: "#ff9a46",
      }[kind] || "#e99e64";
    if (dx || dy)
      line(
        u,
        py,
        u - Math.cos(angle) * tail,
        py - Math.sin(angle) * tail,
        shaft ? 1.2 : 2.6,
        color + "bf",
      );
    if (!shaft && !shell)
      baseLight(u, py, kind === "heal" ? 9 : 7, color + "b0");
    const r = shaft ? 1.45 : shell ? 3 : 2.45;
    oval(u, py, r, r, shell ? "#342638" : "#fff4c9");
    if (shell) oval(u - 0.8, py - 1, 1.1, 1.1, "#c59873");
  }
}

let effectCells = {},
  warmEffects;

async function loadEffects() {
  try {
    const cells = await api("/art/effects.json");
    const atlas = img("effects");
    await atlas.decode();
    // Convert the blue energy bursts once, never filter the battlefield itself.
    const warm = document.createElement("canvas");
    warm.width = atlas.width;
    warm.height = atlas.height;
    const brush = warm.getContext("2d");
    brush.filter = "hue-rotate(185deg) saturate(1.65)";
    brush.drawImage(atlas, 0, 0);
    warmEffects = warm;
    effectCells = cells;
    drawNeeded = true;
  } catch {
    // The same timing and geometry work with the vector fallback.
  }
}
function effect(name, x, y, phase, size, opacity = 1, warm = false) {
  const cells = effectCells[name];
  if (!cells || phase < 0 || phase >= 1) return false;
  const [sx, sy, w, h, dx, dy, dw, dh] =
    cells[Math.floor(phase * cells.length)];
  const alpha = C.globalAlpha;
  C.globalAlpha *= opacity;
  C.drawImage(
    warm ? warmEffects : assets.effects,
    sx,
    sy,
    w,
    h,
    x + dx * size,
    y + dy * size,
    dw * size,
    dh * size,
  );
  C.globalAlpha = alpha;
  return true;
}

function collapseBuilding(item, x, y, tick) {
  const f = (tick - item.collapse) / 15;
  if (!(f >= 0 && f < 1) || reducedMotion?.matches || item.key === "Wall")
    return;
  const bounds = baseArt[buildingKey(item)];
  if (!bounds) return;
  const art = bounds.image && img(bounds.image);
  C.save();
  C.translate(x + Math.sin(f * 19) * 2, y);
  C.rotate((item.j % 2 ? 1 : -1) * f * f * 0.24);
  C.scale(1 + f * 0.08, 1 - f * f * 0.95);
  C.globalAlpha = 1 - f * f;
  drawBaseLayer(bounds, 0, -item.n * 10.5, art?.naturalWidth ? art : item.im);
  C.restore();
}

function destruction(item, age) {
  const [x, y] = point(item.x, item.y);
  const wall = item.key === "Wall";
  const radius = wall ? 13 : item.n * 15;
  const blue = item.key === "Town Hall" || item.key === "Hidden Tesla";
  const f = age / (wall ? 32 : 73);
  if (f >= 1) return false;
  if (f < 0) return true;
  if (reducedMotion?.matches) return false;
  const cy = y - radius * 0.46;
  if (!wall && f < 0.47) {
    const heat = 1 - f / 0.47;
    baseLight(x, cy, radius * (1.3 + heat), blue ? "#4bd9ff99" : "#ff872999");
    effect("ring", x, y, f / 0.44, radius / 210, heat, !blue);
    if (!effect("blast", x, cy, f / 0.47, radius / 157, 0.95, !blue))
      oval(x, cy, radius * heat, radius * 0.7 * heat, "#ffb734a6");
  }
  if (!wall)
    effect(
      "plume",
      x,
      cy,
      (f - 0.09) / 0.91,
      radius / 175,
      0.82 * (1 - f * f),
      !blue,
    );
  effect("dust", x, y, f, radius / 74, wall ? 0.7 : 0.43);
  // Ballistic chunks cast separate shadows and settle before the dust clears.
  for (let k = 0; k < (wall ? 4 : 12); k++) {
    const angle = k * 2.4 + item.j;
    const t = f * (1.35 + (k % 4) * 0.22);
    if (t >= 1) continue;
    const d = radius * (0.7 + (k % 3) * 0.44) * t;
    const px = x + Math.cos(angle) * d,
      py = y + Math.sin(angle) * d * 0.72;
    const lift = radius * (1 - t) * (0.36 + t * (3 + (k % 3)));
    const size = radius * (0.058 + 0.021 * (k % 4)) * (1 - t * t);
    oval(px, py, size, size * 0.55, "#27191763");
    C.save();
    C.translate(px, py - lift);
    C.rotate(angle + t * 8);
    if (k % 3 === 0) line(0, -size, 0, size * 1.6, size * 0.7, "#ffe577");
    else if (!effect("stone", 0, 0, 0, size / 48))
      oval(0, 0, size, size * 0.72, "#694332");
    C.restore();
  }
  return true;
}

function damagedRoof(item, x, y, tick) {
  if (state.iced?.has(item.j)) {
    const age = Math.max(0, tick - state.iced.get(item.j));
    const size = item.n * 14;
    if (!effect("ice", x, y, Math.min(0.85, age / 36), size / 66, 0.64))
      oval(x, y, size, size * 0.75, "#9ae7ff99");
    baseLight(x, y - size * 0.55, size * 1.25, "#79ddffae");
    for (let k = 0; k < 5; k++)
      effect(
        "shard",
        x + (k - 2) * size * 0.32,
        y - size * (k % 2 ? 0.28 : 0.1),
        0,
        size / 49,
        0.88,
      );
    return;
  }
  if (item.n < 2 || item.hp >= 0.45 || reducedMotion?.matches) return;
  const r = item.n * 6;
  const flame = (tick / 29 + item.j * 0.37) % 1;
  const smoke = (tick / 69 + item.j * 0.13) % 1;
  const px = x + Math.sin(item.j) * r * 0.55;
  const py = y - r * 1.2;
  oval(
    px + smoke * 9,
    py - smoke * r * 1.9,
    3 + smoke * 6,
    4 + smoke * 7,
    `rgba(46,32,43,${0.46 * Math.sin(smoke * Math.PI)})`,
  );
  if (item.hp > 0.25) return;
  baseLight(px, py, r, "#ff741a88");
  effect("flame", px, py, flame, 0.126);
  effect("flame", px + 4, py - 2, (flame + 0.5) % 1, 0.095);
}

const spellColors = {
  26000000: "#98cfff",
  26000001: "#ffe46a",
  26000002: "#f55eff",
  26000003: "#81ff42",
  26000005: "#91edff",
  26000009: "#ff721d",
  26000011: "#ff3977",
  26000016: "#3adaff",
  26000035: "#cafff1",
  26000043: "#ff8428",
  26000046: "#ec77ff",
  26000070: "#99dd44",
};
const auraTypes = new Set([
  26000054, 26000012, 26000079, 26000083, 26000064, 26000087,
]);
function trackSpells(sample) {
  sample.zones = new Map();
  sample.iced = new Map(
    (sample.frozen || []).map((j) => [j, prev.iced?.get(j) ?? sample.t]),
  );
  for (const [id, type, x, y, r, applied] of sample.spells || []) {
    if (r <= 0 || type === 26000068) continue;
    const old = prev.zones?.get(id);
    const active = applied !== 0;
    sample.zones.set(id, {
      id,
      type,
      x: x / 512,
      y: y / 512,
      r: r / 512,
      active,
      start: old?.active === active ? old.start : sample.t,
    });
  }
  // Instant spells can leave the zone list on the tick they land.
  for (const zone of prev.zones?.values() || []) {
    if (!sample.zones.has(zone.id) && [26000005, 26000000].includes(zone.type))
      bursts.push({ zone, tick: sample.t });
  }
}
function spellImpact(zone, age) {
  if (age >= 32 || reducedMotion?.matches) return false;
  if (age < 0) return true;
  const [x, y] = point(zone.x, zone.y);
  const f = age / 32,
    r = zone.r * 19.8;
  baseLight(x, y, r * (1 + f * 0.45), `rgba(96,212,255,${0.75 * (1 - f)})`);
  if (zone.type === 26000005) {
    effect("ice", x, y, f, r / 72, 0.64 * (1 - f * f));
    effect("mist", x, y, f, r / 95, 0.54 * (1 - f));
    for (let j = 0; j < 12; j++) {
      const a = j * 2.4,
        d = r * (0.3 + f * 0.8);
      effect(
        "shard",
        x + Math.cos(a) * d,
        y + Math.sin(a) * d * 0.75 - 75 * f * (1 - f),
        0,
        0.46,
        1 - f,
      );
    }
  } else if (f < 0.55) {
    let px = x,
      py = y;
    for (let j = 1; j <= 12; j++) {
      const nx = x + Math.sin(j * 47 + Math.floor(age / 3)) * 10 + j * 2;
      line(px, py, nx, y - j * 15, 6, "#5bb5ff9c");
      line(px, py, nx, y - j * 15, 2, "#f4ffff");
      px = nx;
      py = y - j * 15;
    }
  }
  return true;
}
function drawSpells(tick, blend) {
  const auras = new Set();
  for (const z of state.zones?.values() || []) {
    const { type, id, r, active } = z;
    const old = prev.zones?.get(id) || z;
    const x = old.x + (z.x - old.x) * blend,
      y = old.y + (z.y - old.y) * blend;
    const [u, v] = point(x, y);
    const color = spellColors[type] || "#ffe2a3";
    if (auraTypes.has(type)) {
      const key = [z.x, z.y, r].join();
      if (!auras.has(key)) ring(x, y, r, "#ffe59892", "#ffdc6611");
      auras.add(key);
      continue;
    }
    const age = Math.max(0, tick - z.start);
    const radius = r * 19.8;
    if (!active) {
      ring(x, y, r, color + "a0", color + "13");
      if (!reducedMotion?.matches && spellColors[type]) {
        const fall = Math.min(1, age / 65);
        const h = 98 * (1 - fall * fall);
        line(u, v - h - 19, u, v - h, 3, color + "98");
        baseLight(u, v - h, 14, color);
        oval(u, v - h, 3.7, 4.6, "#ffffff");
      }
      continue;
    }
    ring(x, y, r, color + "df", color + "25");
    if (reducedMotion?.matches || !spellColors[type]) continue;
    const spin = age * 0.042 + (id % 31);
    const pulse = (age % 51) / 51;
    const clone = type === 26000016;
    C.save();
    C.translate(u, v);
    C.scale(1, 0.75);
    const glow = C.createRadialGradient(0, 0, 0, 0, 0, radius);
    glow.addColorStop(0, color + "23");
    glow.addColorStop(0.73, "transparent");
    glow.addColorStop(0.95, color + "67");
    glow.addColorStop(1, color + "03");
    C.fillStyle = glow;
    C.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    C.strokeStyle = color;
    C.globalAlpha = 0.65 * (1 - pulse);
    C.lineWidth = 2;
    C.beginPath();
    C.arc(0, 0, radius * (clone ? 1 - pulse : pulse), 0, 2 * Math.PI);
    C.stroke();
    C.globalAlpha = 0.92;
    C.lineCap = "round";
    for (let j = 0; j < 3; j++) {
      const a = spin * (clone ? -1 : 1) + (j * 2 * Math.PI) / 3;
      C.beginPath();
      C.arc(0, 0, radius * 0.92, a, a + 0.72);
      C.stroke();
      C.fillStyle = "#fff";
      oval(
        Math.cos(a) * radius * 0.92,
        Math.sin(a) * radius * 0.92,
        1.8,
        2.4,
        "#fff",
      );
    }
    C.restore();
    for (let j = 0; j < 14; j++) {
      const f = (age / 48 + j * 0.617) % 1,
        a = j * 2.4 + spin * 0.28;
      const d = radius * (0.25 + (j % 5) * 0.16);
      const px = u + Math.cos(a) * d,
        py = v + Math.sin(a) * d * 0.75 - 25 * f;
      const size = Math.sin(f * Math.PI) * 2;
      if (type === 26000001) {
        line(px - size, py, px + size, py, 1.6, color);
        line(px, py - size, px, py + size, 1.6, color);
      } else if (type === 26000009 || type === 26000043) {
        oval(px, py, size * 1.6, size * 1.6, color + "cc");
        oval(px - 0.7, py - 0.7, size * 0.6, size * 0.6, "#fffac2");
      } else
        line(
          px,
          py,
          px + size,
          py - size * 3,
          size + 0.1,
          j % 3 ? color : "#fff",
        );
    }
  }
}

let lastScore;
// The canvas continues under the translucent cards, but the camera and
// input coordinates are centered in the unobstructed part of the field.
const fieldHeight = () =>
  scout.open
    ? field.clientHeight
    : field.parentElement.clientHeight || field.clientHeight;
function draw(now) {
  let w = field.clientWidth,
    h = field.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (!w || !h) return;
  if (field.width != Math.round(w * d) || field.height != Math.round(h * d)) {
    field.width = Math.round(w * d);
    field.height = Math.round(h * d);
  }
  C.setTransform(d, 0, 0, d, 0, 0);
  C.fillStyle = "#241517";
  C.fillRect(0, 0, w, h);
  const hideViewer = !session || live || finished;
  if ($("inspect").hidden !== hideViewer) $("inspect").hidden = hideViewer;
  // Fit all 44 buildable tiles plus roof clearance in the dedicated viewer.
  // Practice still needs the full 50-tile deployment area.
  const viewHeight = fieldHeight();
  scale =
    (scout.open
      ? Math.min(w / 1310, h / 1010)
      : Math.min(w / 1450, viewHeight / 1090)) * z;
  cx = w / 2 + ox;
  cy = viewHeight / 2 + oy;
  C.translate(cx, cy);
  C.scale(scale, scale);
  const terrain =
    villageVisible && villageTerrain ? villageTerrain : img("terrain");
  if (terrain.width || terrain.naturalWidth)
    drawBaseTerrain(terrain, w, 2 * h - viewHeight);
  if (grid) {
    const edge = scout.open ? 3 : 0;
    for (let j = edge; j <= 50 - edge; j++) {
      line(...point(edge, j), ...point(50 - edge, j), 1, "#fff3");
      line(...point(j, edge), ...point(j, 50 - edge), 1, "#fff3");
    }
  }
  const placingUnit =
    deploymentArea &&
    mode &&
    !finished &&
    !scout.open &&
    !editingLevels &&
    needsDropZone(cards[selected]);
  if (placingUnit && deploymentArea.opacity) drawBoundary();
  let t = state.t || 0;
  const blend = playing ? Math.max(0, Math.min(1, (now - startMs) / lag)) : 1;
  const tick = (prev.t ?? t) + (t - (prev.t ?? t)) * blend;
  const fxTick = finished ? t + Math.max(0, now - startMs) / 16 : tick;
  const actors = (scout.open || editingLevels ? [] : [...tracks.values()]).map(
    (actor) => actorPose(actor, tick, blend),
  );
  actors.sort((a, b) => a.air - b.air || a.v - b.v || a.id - b.id);
  let cursor = 0;
  for (let i of layoutItems) {
    let [x, y] = point(i.x, i.y),
      wall = i.key == "Wall",
      r = i.n * 14;
    if (i.secret && mode == 2 && i.hp == 1) continue;
    if (i.hp <= 0 && img("ruins").naturalWidth) {
      C.drawImage(img("ruins"), x - r, y - r, r * 2, r * 1.75);
      collapseBuilding(i, x, y, fxTick);
      continue;
    }
    if (i.hp <= 0) {
      oval(x, y, r * 0.89, r * 0.6, "#3a271a6e");
      for (let j = 0; j < 10; j++) {
        let f = j + i.j;
        oval(
          x + Math.cos(f * 13) * r * 0.6,
          y + Math.sin(f * 4) * r * 0.4,
          r * 0.21,
          r * 0.13,
          ["#514138", "#776252", "#a6937c"][j % 3],
        );
      }
      continue;
    }
    // Merge by projected feet while retaining wall order. Ruins never hide a troop.
    while (
      cursor < actors.length &&
      !actors[cursor].air &&
      actors[cursor].v < y
    )
      drawActor(actors[cursor++]);
    const item = editingLevels
      ? { ...i, level: draft[address(i)] ?? i.level }
      : i;
    let im = editingLevels ? buildingArt(item) : i.im;
    const bounds = baseArt[buildingKey(item)];
    if (bounds) {
      drawBaseBuilding(item, bounds, im, x, y);
      damagedRoof(item, x, y, tick);
      continue;
    }
    oval(x + 1, y + 2, r * 0.58, r * 0.36, "#27151a4f");
    if (im.naturalWidth) {
      let width = wall
        ? im.naturalWidth * 0.61
        : r *
          ({
            "Town Hall": 1.7,
            "Inferno Tower": 1.61,
            "Air Defense": 1.22,
            "Wizard Tower": 1.39,
            "Archer Tower": 1.49,
            Monolith: 1.41,
            "X-Bow": 1.67,
            "Eagle Artillery": 1.35,
            "Army Camp": 2.7,
            "Bomb Tower": 1.12,
            Mortar: 1.57,
            "Elixir Storage": 1.67,
            "Gold Storage": 1.57,
            "Spell Tower": 1.55,
            "Builders Hut": 1.45,
            "Gold Mine": 1.27,
            "Elixir Collector": 1.25,
            Cannon: 1.48,
            "Hero Hall": 1.57,
          }[i.key] || 1.42);
      if (i.key == "EmptyHeroFlag") width = 21;
      let height = (width * im.naturalHeight) / im.naturalWidth,
        foot =
          r *
          (wall
            ? 0.63
            : {
                "Army Camp": 1.02,
                Cannon: 0.41,
                Mortar: 0.44,
                "Bomb Tower": 0.38,
                "Town Hall": 0.58,
                "Archer Tower": 0.51,
                "Wizard Tower": 0.43,
              }[i.key] || 0.49);
      C.drawImage(im, x - width / 2, y - height + foot, width, height);
      damagedRoof(item, x, y, tick);
      if (i.hp < 1 && !wall) bar(x, y - height + foot - 5, i.hp, "#fea64b");
    }
  }
  if (scout.open) return;
  if (editingLevels) {
    for (let i of picked) ring(i.x, i.y, i.n * 0.62, "#fff9ca", "#ffc35b60");
    if (mouse) ring(mouse.x, mouse.y, 0.6, "white");
    return;
  }
  drawSpells(tick, blend);
  for (; cursor < actors.length; cursor++) drawActor(actors[cursor]);
  for (const actor of actors) drawAttack(actor, tick);
  drawProjectiles(blend);
  for (let [source, target, x, y, sx, sy] of state.beams || []) {
    const item = buildingsById.get(source);
    const [u, v] = point(x / 512, y / 512);
    const [a, b] = item
      ? point(item.x, item.y)
      : point(sx / 512 + 1, sy / 512 + 1);
    const end = v - (tracks.get(target)?.air ? 32 : 14);
    line(a, b - 44, u, end, 3.4, "#ff5422be");
    line(a, b - 44, u, end, 1.35, "#fff4b8");
    baseLight(u, end, 8, "#ffa5369f");
  }
  bursts = bursts.filter((b) =>
    b.spark
      ? trailEnd(b.spark, fxTick - b.tick)
      : b.zone
        ? spellImpact(b.zone, fxTick - b.tick)
        : destruction(b.item, fxTick - b.tick),
  );
  let a = current();
  if (a && !power(a) && mode != 2 && !finished) {
    let q = groups[pos],
      [x, y] = point(a.x + 0.5, a.y + 0.5);
    for (let b of q.list.slice(q.used))
      ring(b.x + 0.5, b.y + 0.5, 0.59, "#ffffffe0", "#fff4");
    ring(a.x + 0.5, a.y + 0.5, 1.5, "#fdf5a5", "#ffe04266");
    C.save();
    C.translate(x, y);
    C.scale(1 / scale, 1 / scale);
    let dy = y * scale + cy < 70 ? 34 : -34;
    line(0, 0, 0, dy, 2, "#fff");
    oval(0, dy, 17, 17, "#21171c");
    oval(0, dy, 15, 15, "#ffcd5d");
    C.fillStyle = "#251827";
    C.font = "bold 14px Arial";
    C.textAlign = "center";
    C.fillText(pos + 1, 0, dy + 5);
    C.restore();
  }
  if (mouse && mode && !finished && cards[selected]?.kind === "spell")
    ring(mouse.x, mouse.y, 3.5, "#fff", "#fff2");
  $("clock").textContent = clock(Math.ceil((11250 - t) * 0.016));
  const score = `${state.stars}:${state.pct}`;
  if (lastScore !== score) {
    $("score").innerHTML =
      stars(state.stars || 0) + " " + (state.pct || 0) + "%";
    const previousStars = Number(lastScore?.split(":")[0] || 0);
    if (state.stars > previousStars)
      animateUI(
        $("score").querySelectorAll("svg")[state.stars - 1],
        [
          { scale: 1.85, rotate: "-18deg" },
          { scale: 1, rotate: "0deg" },
        ],
        300,
      );
    lastScore = score;
  }
}
field.onpointerdown = (e) => {
  field.setPointerCapture(e.pointerId);
  let p = world(e);
  if (!scout.open && editingLevels && e.button == 0) {
    const item = layoutItems.find(
      (i) => Math.abs(i.x - p.x) < i.n / 2 && Math.abs(i.y - p.y) < i.n / 2,
    );
    if (!item || !editable(item)) return blocked($("lvChoice"));
    sound.ui("pickup");
    selectItem(item, e.shiftKey);
    return;
  }
  press = {
    pan: scout.open || !mode || e.button != 0 || e.shiftKey,
    p,
    x: e.clientX,
    y: e.clientY,
  };
  if (press.pan) return;
  if (!cards[selected]?.count || power(cards[selected]))
    blocked($("deck").children[selected]);
  else {
    deploy(p);
    if (cards[selected]?.kind == "spell") press = null;
  }
};
field.onpointermove = (e) => {
  mouse = world(e);
  drawNeeded = true;
  if (press) {
    if (press.pan) {
      ox += e.clientX - press.x;
      oy += e.clientY - press.y;
    }
    Object.assign(press, { x: e.clientX, y: e.clientY, p: mouse });
  }
};
field.onpointerup =
  field.onpointercancel =
  field.onlostpointercapture =
    () => (press = null);
field.onpointerleave = () => {
  mouse = null;
  drawNeeded = true;
};
field.oncontextmenu = (e) => e.preventDefault();
field.onwheel = (e) => {
  e.preventDefault();
  let r = field.getBoundingClientRect();
  zoom(
    Math.exp(-e.deltaY * 0.001),
    e.clientX - r.left - r.width / 2,
    e.clientY - r.top - fieldHeight() / 2,
  );
};
setInterval(() => {
  if (press && !press.pan && cards[selected]?.kind == "troop" && !pending)
    deploy(press.p);
}, 140);
function setGrid(enabled) {
  grid = enabled;
  $("range").ariaPressed = String(grid);
  drawNeeded = true;
}
$("range").onclick = () => setGrid(!grid);
window.onkeydown = (e) => {
  if (
    e.defaultPrevented ||
    e.repeat ||
    e.isComposing ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    scout.open ||
    $("deploymentMap")?.open ||
    editingLevels ||
    modal.open ||
    e.target.isContentEditable ||
    e.target.closest?.("input, select, textarea, #soundPanel")
  )
    return;
  if (e.key === " " && (e.target === $("inspect") || e.target === $("speaker")))
    return;
  if (e.key == " " && mode != 2) {
    e.preventDefault();
    toggle();
    return;
  }
  const j = cards.findIndex((card) => card.key === e.key.toUpperCase());
  if (j !== -1) {
    e.preventDefault();
    choose(j);
  }
};
new ResizeObserver(() => (drawNeeded = true)).observe(field);
new ResizeObserver(([entry]) => {
  field.style.setProperty("--tray", entry.target.offsetHeight + "px");
  drawNeeded = true;
}).observe($("deck"));
