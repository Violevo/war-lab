"use strict";

// Geometry only. A power targets a card, even if the order carries a tile.
function mapTile(order) {
  if (power(order)) return null;
  return point(order.x + 0.5, order.y + 0.5);
}
function mapTime(order) {
  const ms = 16 * tick(order);
  return clock(ms / 1000) + "." + String(ms % 1000).padStart(3, "0");
}

function mapTerrain(items) {
  // Match the editor's labels, including distinct codes for Monolith and Mortar.
  const defenses = new Map(
    Object.entries({
      "Air Defense": "AD",
      "Air Sweeper": "Air",
      "Archer Tower": "AT",
      "Bomb Tower": "BT",
      Cannon: "Can",
      "Eagle Artillery": "EA",
      "Inferno Tower": "Inf",
      Monolith: "Mono",
      Mortar: "Mo",
      Scattershot: "Sc",
      "Spell Tower": "Sp",
      "Wizard Tower": "Wiz",
      "X-Bow": "X",
    }),
  );
  const lines = [];
  for (let n = 0; n <= 50; n++) {
    lines.push(
      `<path d="M${point(n, 0)}L${point(n, 50)}M${point(0, n)}L${point(50, n)}" stroke="${n % 5 ? "#264050" : "#345568"}"/>`,
    );
  }
  const buildings = items
    .filter((i) => !i.secret)
    .map((i) => {
      const [x, y] = point(i.x, i.y);
      const hall = i.key === "Town Hall",
        wall = i.key === "Wall",
        defense = defenses.has(i.key);
      const w = 14 * i.n - (wall ? 1 : 4),
        h = w * 0.75;
      const depth = wall ? 5 : hall ? 24 : defense ? 13 : 8;
      const color = hall
        ? "#fff2b1"
        : wall
          ? "#efbc64"
          : defense
            ? "#e27d67"
            : "#608398";
      const glyph = hall ? "TH" : defenses.get(i.key);
      return `<g transform="translate(${x} ${y - depth})">
      <title>${esc(i.key)} · Level ${esc(i.level)}</title>
      <path d="M${-w},0L0,${h}L${w},0v${depth}L0,${h + depth}L${-w},${depth}Z" fill="${color}" opacity=".58"/>
      <path d="M0,${h}L${w},0v${depth}L0,${h + depth}Z" fill="#061528" opacity=".45"/>
      <path d="M${-w},0L0,${-h}L${w},0L0,${h}Z" fill="${color}" stroke="#fff" stroke-opacity=".32"/>
      ${glyph ? `<text y="6" font-size="${Math.min(20, (w * 2) / glyph.length)}" font-weight="800" fill="#192230">${glyph}</text>` : ""}
    </g>`;
    });
  return `<path d="M-700 0L0 -525 700 0 0 525Z" fill="#142c3c" stroke="#598396" stroke-width="3"/>
    ${lines.join("")}${buildings.join("")}
    <g fill="#89acbe" font-size="26"><text y="-553">12</text><text x="741" y="9">3</text><text y="575">6</text><text x="-741" y="9">9</text></g>`;
}

function mapMarkers(orders) {
  return orders
    .map((order) => {
      const tile = mapTile(order);
      if (!tile) return "";
      const [x, y] = tile;
      return order.kind === "spell"
        ? `<circle cx="${x}" cy="${y}" r="18" fill="#bc7fff22" stroke="#e7b0ff" stroke-width="4"/>`
        : `<circle cx="${x}" cy="${y}" r="12" fill="#42f5d0" stroke="#082532" stroke-width="4"/>`;
    })
    .join("");
}

function deploymentMap(orders, name) {
  if (!orders.length) return;
  const dialog = $("deploymentMap"),
    list = $("mapOrders");
  $("mapName").textContent = name;
  $("mapSetup").textContent =
    cfg.title +
    "  ·  Seed " +
    session.seed +
    (cfg.hidden ? "  ·  Estimated traps" : "");
  const count = orders.reduce((n, a) => n + (a.count || 1), 0);
  $("mapCount").textContent = count + (count === 1 ? " input" : " inputs");
  $("mapPlot").innerHTML =
    mapTerrain(layoutItems) +
    mapMarkers(orders) +
    '<g id="mapTarget" fill="none" stroke="#fff" stroke-width="4"><circle r="34"/><path d="M-48 0h24M24 0h24M0 -48v24M0 24v24"/></g>';
  list.innerHTML = orders
    .map(
      (a, j) => `
    <button class="${power(a) ? "ability" : a.kind === "spell" ? "cast" : "drop"}" data-index="${j}">
      <time>${mapTime(a)}</time><span>${a.count > 1 ? esc(a.count) + " × " : ""}${esc(label(a))}</span>
      <span>${power(a) ? "Card" : esc(a.x) + ", " + esc(a.y)}</span>
    </button>`,
    )
    .join("");
  let selected;
  function select(index) {
    const order = orders[index];
    if (!order) return;
    list.children[selected]?.removeAttribute("aria-current");
    selected = index;
    const row = list.children[index];
    row.setAttribute("aria-current", "true");
    row.scrollIntoView({ block: "nearest" });
    $("mapPrev").disabled = index === 0;
    $("mapNext").disabled = index === orders.length - 1;
    const target = $("mapTarget"),
      tile = mapTile(order);
    target.style.display = tile ? "" : "none";
    if (tile) target.setAttribute("transform", `translate(${tile.join(" ")})`);
    $("mapSelection").textContent =
      `Tick ${tick(order)} · ${label(order)} · ${where(order)}`;
  }
  list.onclick = (e) => {
    const button = e.target.closest("button");
    if (button) select(+button.dataset.index);
  };
  $("mapNext").onclick = () => select(selected + 1);
  $("mapPrev").onclick = () => select(selected - 1);
  dialog.onkeydown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    select(selected + (e.key === "ArrowDown" ? 1 : -1));
    list.children[selected].focus({ preventScroll: true });
  };
  dialog.showModal();
  list.scrollTop = 0;
  select(0);
}
