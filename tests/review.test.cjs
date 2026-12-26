const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");

function browser() {
  const modal = { style: {}, showModal() {}, querySelectorAll: () => [] };
  const elements = { modal, field: { getContext() {} }, exportAttempts: {} };
  const env = vm.createContext({
    document: { getElementById: (id) => elements[id] },
    localStorage: {},
    window: { addEventListener() {} },
    structuredClone,
  });
  for (const file of ["outputs/lab.js", "outputs/ui/review.js"])
    vm.runInContext(readFileSync(file, "utf8"), env);
  return (source) => vm.runInContext(source, env);
}

test("compare by exact ticks and preserve simultaneous orders", () => {
  const run = browser();
  const html = run(`sideBySide([
    { tick: 0, source_id: "<A>", count: 2, x: 4, y: 5 },
    { tick: 0, source_id: "B", kind: "hero_ability" }
  ], [{ tick: 1, source_id: "C", x: 2, y: 6 }])`);
  assert.match(html, /2 × &lt;A> · \(4, 5\)<br>1 × B ability/);
  assert.match(html, /0:00\.016/);
  assert.doesNotMatch(html, /<A>|undefined/);
});

test("history is scoped to the loaded setup and ordered oldest first in the summary", () => {
  const run = browser();
  const html = run(`
    session = {items: [], composition: {}, seed: 1};
    historyList = [75, 50, 25].map(pct => ({pct, key: key(), stars: 1, mode: 2}));
    historyList.push({pct: 99, key: key()+1, stars: 2, mode: 2});
    historyView();
    modal.innerHTML`);
  assert.match(html, /25% → 50% → 75%/);
  assert.doesNotMatch(html, /99%/);
});

test("unavailable storage and broken JSON leave practice usable", () => {
  const run = browser();
  assert.equal(
    run('localStorage.invalid = "{"; savedValue("invalid", 45)'),
    45,
  );
  assert.equal(
    run('Object.freeze(localStorage); saveValue("nativeHistory", [])'),
    false,
  );
});
