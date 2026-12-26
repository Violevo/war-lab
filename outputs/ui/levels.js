"use strict";
let levelArt,
  referenceLevels,
  editingLevels = false,
  draft = {},
  verified = new Set(),
  picked = [],
  savedPanel;
const address = (i) => i.x - 3 - i.n / 2 + "," + (i.y - 3 - i.n / 2);
const editable = (i) =>
  levelArt[i.key] &&
  i.key !== "Town Hall" &&
  !i.secret &&
  i.key !== "EmptyHeroFlag";
function buildingKey(i) {
  let asset = levelArt[i.key]?.[i.level];
  return asset ? asset + (i.mask ? "_" + i.mask : "") : "b" + bmap[i.key];
}
function buildingArt(i) {
  return img(buildingKey(i));
}
function levelMode() {
  if (busy || editingLevels || !session || !layoutItems.some(editable)) return;
  if (live && !finished && !confirm("End this attempt to edit defense levels?"))
    return;
  if (live) post("close").catch(() => {});
  showPlanner(true);
  reset(results.length ? 0 : 2);
  editingLevels = true;
  draft = { ...cfg.levels };
  verified = new Set(cfg.confirmed || []);
  picked = [];
  let panel = document.querySelector("aside");
  savedPanel = document.createDocumentFragment();
  while (panel.firstChild) savedPanel.append(panel.firstChild);
  panel.innerHTML = `
    <div class="row banner">
      <svg aria-hidden="true"><use href="#ranks"/></svg>
      <h2 class="sp outlined">Defense levels</h2>
      <button id=cancelLv>Cancel</button>
    </div>
    <small>Click a building or wall. Shift-click to add matching pieces. Right-drag to pan.</small>
    <div class=row><select class=sp id=lvType aria-label="Building type"></select>
      <button class=blue id=allLv>All of type</button></div>
    <div class=card id=lvChoice></div>
    <div id=lvList></div>
    <small id=lvCount></small>
    <button class=primary id=saveLv>Apply levels</button>`;
  document
    .querySelectorAll("header button")
    .forEach((b) => (b.disabled = true));
  for (const card of $("deck").children) card.disabled = true;
  $("lvType").innerHTML = [
    ...new Set(layoutItems.filter(editable).map((i) => i.key)),
  ]
    .sort()
    .map((k) => "<option>" + esc(k) + "</option>")
    .join("");
  if (layoutItems.some((i) => i.key === "Wall" && editable(i)))
    $("lvType").value = "Wall";
  $("lvType").onchange = () =>
    selectItem(layoutItems.find((i) => i.key === $("lvType").value));
  $("allLv").onclick = () => {
    picked = layoutItems.filter((i) => i.key === $("lvType").value);
    refreshLevels();
  };
  $("cancelLv").onclick = () => exitLevels(false);
  $("saveLv").onclick = () => exitLevels(true);
  $("lvType").onchange();
}
function selectItem(i, add = false) {
  if (!i || !editable(i)) return;
  $("lvType").value = i.key;
  if (!add || picked[0]?.key !== i.key) picked = [i];
  else if (!picked.includes(i)) picked.push(i);
  else if (picked.length > 1) picked = picked.filter((x) => x !== i);
  refreshLevels();
}
function refreshLevels() {
  const k = picked[0].key,
    lv = (i) => draft[address(i)] ?? i.level,
    choices = Object.keys(levelArt[k])
      .filter((n) => +n <= session.maxLevels[k])
      .reverse();
  const same = picked.every((i) => lv(i) === lv(picked[0]));
  $("lvChoice").innerHTML =
    "<b>" +
    picked.length +
    " selected</b><p>" +
    (same ? "Level " + lv(picked[0]) : "Mixed levels") +
    '</p><div class=row><select class=sp id=lvNumber aria-label="Level">' +
    choices
      .map(
        (n) =>
          "<option value=" +
          n +
          " " +
          (n == lv(picked[0]) ? "selected" : "") +
          ">Level " +
          n +
          "</option>",
      )
      .join("") +
    "</select><button class=green id=setLv>Set level</button></div><label class=row><input type=checkbox id=confirmLv> Mark as confirmed</label>";
  $("setLv").onclick = () => {
    for (let i of picked) {
      let key = address(i);
      draft[key] = +$("lvNumber").value;
      if ($("confirmLv").checked) verified.add(key);
      else verified.delete(key);
    }
    refreshLevels();
  };
  $("lvList").innerHTML = layoutItems
    .filter((i) => i.key === k)
    .map(
      (i) =>
        '<button class="row" aria-pressed="' +
        picked.includes(i) +
        '" data-id="' +
        i.j +
        '"><img width=29 height=32 alt="" src="/art/' +
        levelArt[k][lv(i)] +
        '.webp">' +
        address(i) +
        "<span class=sp></span>L" +
        lv(i) +
        " <small>" +
        (verified.has(address(i)) ? "Confirmed" : "Estimated") +
        "</small></button>",
    )
    .join("");
  $("lvList")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = (e) =>
          selectItem(
            layoutItems.find((i) => i.j == b.dataset.id),
            e.shiftKey,
          )),
    );
  $("lvCount").textContent =
    layoutItems.filter((i) => editable(i) && !verified.has(address(i))).length +
    " estimated · Changes create a new setup";
  drawNeeded = true;
}
function exitLevels(apply) {
  let panel = document.querySelector("aside");
  panel.replaceChildren(savedPanel);
  document
    .querySelectorAll("header button")
    .forEach((b) => (b.disabled = false));
  editingLevels = false;
  showDeck();
  drawNeeded = true;
  if (apply)
    prepare({ ...cfg, levels: draft, confirmed: [...verified], planId: null });
}
function revisedLayout(layout) {
  let [w, b] = JSON.parse(layout),
    levels = {},
    confirmed = [];
  const old = new Map(layoutItems.map((i) => [address(i), i]));
  const previous = JSON.parse(cfg.layout || originalLayout);
  const tags = ([w, b]) =>
    new Map([
      ...w.map(([x, y]) => [x + "," + y, "Wall"]),
      ...b.map(([k, n, x, y]) => [x + "," + y, k]),
    ]);
  let before = tags(previous);
  for (let [k, t] of tags([w, b])) {
    if (before.get(k) !== t || !old.has(k)) continue;
    levels[k] = old.get(k).level;
    if (cfg.confirmed?.includes(k)) confirmed.push(k);
  }
  return { levels, confirmed };
}
let originalLayout;
