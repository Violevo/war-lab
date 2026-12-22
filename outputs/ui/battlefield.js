"use strict";
const C = ctx;
function point(x, y) {
  return [(x - y) * 14, (x + y - 50) * 10.5];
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
  grid = false;
  scout.append(field, nav);
  $("inspect").textContent = "Exit view";
  scout.onclose = () => {
    section.prepend(field);
    section.append(nav);
    $("inspect").textContent = "View base";
    press = mouse = null;
    ({ z, ox, oy, grid } = camera);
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
function drawBaseTerrain(terrain, w, h) {
  // The war background was exported at 68% of its original size. The
  // game projects one tile step to (28, 21), twice our canvas units.
  const unit = 0.5 / 0.68;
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
  const columns = slices(-1809 / 2, terrain.naturalWidth, 660, w / (2 * scale));
  const rows = slices(-1176 / 2, terrain.naturalHeight, 510, h / (2 * scale));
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
  scale =
    (scout.open ? Math.min(w / 1310, h / 1010) : Math.min(w / 1450, h / 1090)) *
    z;
  cx = w / 2 + ox;
  cy = h / 2 + oy;
  C.translate(cx, cy);
  C.scale(scale, scale);
  const terrain = img("terrain");
  if (terrain.naturalWidth) drawBaseTerrain(terrain, w, h);
  if (grid) {
    const edge = scout.open ? 3 : 0;
    for (let j = edge; j <= 50 - edge; j++) {
      line(...point(edge, j), ...point(50 - edge, j), 1, "#fff3");
      line(...point(j, edge), ...point(j, 50 - edge), 1, "#fff3");
    }
  }
  let t = state.t || 0;
  for (let i of layoutItems) {
    let [x, y] = point(i.x, i.y),
      wall = i.key == "Wall",
      r = i.n * 14;
    if (i.secret && mode == 2 && i.hp == 1) continue;
    if (i.hp <= 0 && img("ruins").naturalWidth) {
      C.drawImage(img("ruins"), x - r, y - r, r * 2, r * 1.75);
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
    const item = editingLevels
      ? { ...i, level: draft[address(i)] ?? i.level }
      : i;
    let im = editingLevels ? buildingArt(item) : i.im;
    const bounds = baseArt[buildingKey(item)];
    if (bounds) {
      drawBaseBuilding(item, bounds, im, x, y);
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
      if (i.hp < 1 && !wall) bar(x, y - height + foot - 5, i.hp, "#fea64b");
    }
  }
  if (scout.open) return;
  if (editingLevels) {
    for (let i of picked) ring(i.x, i.y, i.n * 0.62, "#fff9ca", "#ffc35b60");
    if (mouse) ring(mouse.x, mouse.y, 0.6, "white");
    return;
  }
  for (let [id, type, x, y, r] of state.spells || []) {
    let c =
      {
        26000002: "#f366ff",
        26000005: "#70e7ff",
        26000016: "#58caff",
        26000009: "#fa6a19",
      }[type] || "#ffe9a8";
    ring(x / 512, y / 512, r / 512, c, c + "36");
    ring(x / 512, y / 512, (r / 512) * ((t % 42) / 42), c + "ac", c + "13");
  }
  let blend = Math.min(1, (now - startMs) / lag),
    before = new Map((prev.actors || []).map((a) => [a[0], a]));
  for (let [j, a] of (state.actors || []).entries()) {
    let [id, type, x, y, hp, max] = a,
      old = before.get(id) || a,
      visual = state.vis[j] || [],
      enemy = visual[1] == 1,
      hero = type >= 28000000 && type < 29000000;
    let [u, v] = point(
      (old[2] + (x - old[2]) * blend) / 512,
      (old[3] + (y - old[3]) * blend) / 512,
    );
    let im = assets[type],
      size = hero
        ? 76
        : type >= 73000000
          ? 44
          : type == 4000052
            ? 93
            : type == 4000008
              ? 66
              : type == 4000065
                ? 52
                : type == 4000005
                  ? 42
                  : 32;
    C.save();
    C.translate(u, v);
    oval(0, 0, 13, 6, "#25121861");
    if (hero) {
      oval(0, 0, 18, 10, enemy ? "#c63227a0" : "#54bf7599");
      C.strokeStyle = enemy ? "#ff7358" : "#b5ff86";
      C.lineWidth = 2;
      C.stroke();
    }
    if (x - old[2] < y - old[3]) C.scale(-1, 1);
    let top = -48;
    if (im?.naturalWidth) {
      let fw = im.naturalWidth / 12,
        hh = (im.height * size) / fw;
      top = -hh + (hero || type >= 73000000 ? hh * 0.16 : -5);
      C.drawImage(
        im,
        (Math.floor((t + (id % 17)) / 5) % 12) * fw,
        0,
        fw,
        im.height,
        -size / 2,
        top,
        size,
        hh,
      );
    } else spirit(type, t + id);
    if (max > 0 && (hero || hp < max))
      bar(0, top - 5, hp / max, enemy ? "#ff6663" : "#a0ff71");
    C.restore();
  }
  for (let [, , x, y, dx = 0, dy = 0] of state.shots || []) {
    let p = point(x / 512, y / 512),
      q = point((x - dx) / 512, (y - dy) / 512);
    line(p[0], p[1] - 24, q[0], q[1] - 24, 4, "#ff8a32");
    oval(p[0], p[1] - 24, 4, 4, "#fff5aa");
  }
  for (let [, , x, y, sx, sy] of state.beams || []) {
    let [u, v] = point(x / 512, y / 512),
      [a, b] = point(sx / 512 + 1, sy / 512 + 1);
    line(a, b - 44, u, v - 25, 5, "#ff5422");
    line(a, b - 44, u, v - 25, 2, "#fff4b8");
  }
  bursts = bursts.filter((b) => now - b.time < 680);
  for (let b of bursts) {
    let [x, y] = point(b.x, b.y),
      f = (now - b.time) / 680;
    C.globalAlpha = 1 - f;
    for (let j = 0; j < 13; j++) {
      let r = (1 - f) * b.n * 5;
      oval(
        x + Math.sin(j * 13) * f * 67,
        y + Math.cos(j * 17) * f * 60 - f * 35,
        r,
        r,
        j % 3 == 0 ? "#ffd368" : j % 3 == 1 ? "#634139" : "#fa7429",
      );
    }
    C.globalAlpha = 1;
  }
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
  if (mouse && mode && !finished)
    ring(
      mouse.x,
      mouse.y,
      cards[selected]?.kind == "spell" ? 3.5 : 0.85,
      "#fff",
      "#fff2",
    );
  $("clock").textContent = clock(Math.ceil((11250 - t) * 0.016));
  $("score").innerHTML =
    stars(state.stars || 0) + " &nbsp; " + (state.pct || 0) + "%";
}
field.onpointerdown = (e) => {
  field.setPointerCapture(e.pointerId);
  let p = world(e);
  if (!scout.open && editingLevels && e.button == 0) {
    selectItem(
      layoutItems.find(
        (i) => Math.abs(i.x - p.x) < i.n / 2 && Math.abs(i.y - p.y) < i.n / 2,
      ),
      e.shiftKey,
    );
    return;
  }
  press = {
    pan: scout.open || !mode || e.button != 0 || e.shiftKey,
    p,
    x: e.clientX,
    y: e.clientY,
  };
  if (!press.pan && !power(cards[selected])) {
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
    e.clientY - r.top - r.height / 2,
  );
};
setInterval(() => {
  if (press && !press.pan && cards[selected]?.kind == "troop" && !pending)
    deploy(press.p);
}, 140);
$("range").onclick = () => {
  grid = !grid;
  drawNeeded = true;
};
window.onkeydown = (e) => {
  if (scout.open || editingLevels || modal.open || e.target === $("inspect"))
    return;
  if (e.key == " " && mode != 2) {
    e.preventDefault();
    toggle();
  }
  if (+e.key > 0) choose(+e.key - 1);
};
new ResizeObserver(() => (drawNeeded = true)).observe(field);
