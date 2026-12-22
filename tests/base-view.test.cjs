const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");

function viewer() {
  const images = [];
  const context = {
    drawImage: (image, ...args) => images.push([image.key, ...args]),
    setTransform() {},
    fillRect() {},
    translate() {},
    scale() {},
    beginPath() {},
    ellipse() {},
    fill() {},
  };
  const field = {
    clientWidth: 1450,
    clientHeight: 1090,
    getContext: () => context,
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    parentElement: { append() {}, prepend() {} },
  };
  const elements = {
    field,
    inspect: { focus() {} },
    scout: {
      append() {},
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
        this.onclose();
      },
    },
  };
  const env = vm.createContext({
    document: { getElementById: (id) => (elements[id] ??= {}) },
    window: { addEventListener() {} },
    localStorage: {},
    devicePixelRatio: 1,
    structuredClone,
    setInterval() {},
    ResizeObserver: class {
      observe() {}
    },
  });
  const run = (code) => vm.runInContext(code, env);
  for (const file of ["lab.js", "ui/battlefield.js", "ui/levels.js"])
    run(readFileSync("outputs/" + file, "utf8"));
  run(`
    session = {};
    assets.terrain = { key: "map", naturalWidth: 2461, naturalHeight: 1739 };
    levelArt = { Wall: { 14: "low", 15: "high" } };
    assets.low_2 = { key: "original", naturalWidth: 50, naturalHeight: 50 };
    assets.high_2 = assets.low_2;
    assets.still = { key: "preview", naturalWidth: 48 };
    baseArt.high_2 = { image: "still", x: -16, y: -22, w: 48, h: 58 };
    layoutItems = [{ key: "Wall", level: 15, n: 1, x: 25.5, y: 24.5,
                     mask: 2, hp: 1, im: assets.high_2 }];
  `);
  return { run, images, elements };
}

test("wall mask and symbol origin follow the draft level without changing the battle", () => {
  const { run, images, elements } = viewer();
  run("draw(0)");
  const terrain = images[0];
  assert.deepEqual(images.at(-1), ["preview", 6, -21.5, 24, 29]);
  run("editingLevels = true; draft['22,21'] = 14; draw(0)");
  assert.equal(images.at(-1)[0], "original");
  run("editingLevels = false; live = true; draw(0)");
  assert.deepEqual(images.at(-2), terrain);
  assert.equal(images.at(-1)[0], "original");
  assert.equal(elements.inspect.hidden, true);
  assert.equal(run("layoutItems[0].level"), 15);
});

test("outer scenery fills wide and tall windows without moving the field center", () => {
  const { run, images } = viewer();
  for (const [w, h] of [
    [1600, 1000],
    [2500, 1000],
    [900, 1800],
  ]) {
    images.length = 0;
    run(`drawBaseTerrain(assets.terrain, ${w}, ${h})`);
    const [, sx, sy, sw, sh, x, y, width, height] = images.find(
      ([, , , , , x, y, w, h]) => x < 0 && x + w > 0 && y < 0 && y + h > 0,
    );
    assert.ok(Math.abs(sx - (x * sw) / width - 1809 * 0.68) < 1e-6);
    assert.ok(Math.abs(sy - (y * sh) / height - 1176 * 0.68) < 1e-6);
    assert.ok(Math.abs(width / sw - 0.5 / 0.68) < 1e-6);
    assert.ok(Math.abs(height / sh - 0.5 / 0.68) < 1e-6);
    assert.ok(images[0][5] <= -w / 2 && images[0][6] <= -h / 2);
  }
});

test("inspection pans in Solo and restores the prior camera on exit", () => {
  const { run, elements } = viewer();
  run("mode = 2; grid = true; z = 2; ox = 7; oy = 8");
  elements.inspect.onclick();
  run("draw(0)");
  elements.field.onpointerdown({ button: 0, clientX: 30, clientY: 40 });
  elements.field.onpointermove({ clientX: 70, clientY: 65 });
  assert.equal(
    run("press.pan && ox === 40 && oy === 25 && !grid && !queue.length"),
    true,
  );
  elements.scout.close();
  assert.equal(run("grid && z === 2 && ox === 7 && oy === 8 && !press"), true);
});
