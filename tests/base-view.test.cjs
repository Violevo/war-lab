const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");

function viewer() {
  const images = [];
  const context = {
    drawImage: (image, ...args) => images.push([image.key, ...args]),
    setTransform() {},
    createLinearGradient: () => ({ addColorStop() {} }),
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
    deck: { children: [], style: { setProperty() {} } },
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
  for (const file of [
    "lab.js",
    "ui/battlefield.js",
    "ui/levels.js",
    "ui/deployment-map.js",
  ])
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

test("the deployment map uses tile centers and never plots powers or hidden items", () => {
  const { run } = viewer();
  assert.deepEqual(
    Array.from(run("mapTile({kind:'hero', x:1, y:48})")),
    [-658, 0],
  );
  assert.equal(run("mapTime({tick:438})"), "0:07.008");
  assert.equal(
    run("mapMarkers([{kind:'hero_ability', x:1,y:48},{kind:'siege_release'}])"),
    "",
  );
  const terrain = run(
    "mapTerrain([...layoutItems,{key:'Hidden Tesla',secret:true}])",
  );
  assert.match(terrain, /Wall · Level 15/);
  assert.doesNotMatch(terrain, /Tesla|NaN/);
});

test("live walls match the preview mask and origin, ignoring unapplied levels", () => {
  const { run, images, elements } = viewer();
  run("draw(0)");
  const preview = images.slice();
  assert.deepEqual(images.at(-1), ["preview", 6, -21.5, 24, 29]);
  run("editingLevels = true; draft['22,21'] = 14; draw(0)");
  assert.equal(images.at(-1)[0], "original");
  images.length = 0;
  run("editingLevels = false; live = true; draw(0)");
  assert.deepEqual(images, preview);
  assert.equal(elements.inspect.hidden, true);
  assert.equal(run("layoutItems[0].level"), 15);
});

test("damage bars track the roof and rubble replaces the entire lit building", () => {
  const { run, images } = viewer();
  run(`
    const bars = [], lights = [];
    bar = (...args) => bars.push(args);
    baseLight = (...args) => lights.push(args);
    const tower = layoutItems[0];
    Object.assign(tower, { key: "Inferno Tower", level: 8, mask: 0, n: 2, x: 25, y: 25 });
    levelArt[tower.key] = { 8: "tower" };
    assets.shadow = { key: "shadow", naturalWidth: 80 };
    assets.ruins = { key: "ruins", naturalWidth: 100 };
    baseArt.tower = {
      image: "still", x: -60, y: -70, w: 120, h: 160,
      ground: { image: "shadow", x: -40, y: 10, w: 80, h: 60 }
    };
    draw(0);
  `);
  const preview = images.slice();
  assert.equal(run("bars.length"), 0);
  assert.deepEqual(preview.slice(1), [
    ["shadow", -20, -16, 40, 30],
    ["preview", -30, -56, 60, 80],
  ]);
  images.length = 0;
  run("live = true; tower.hp = 0.5; draw(0)");
  assert.deepEqual(images, preview);
  assert.deepEqual(Array.from(run("bars[0]")), [0, -61, 0.5, "#fea64b"]);
  assert.equal(run("lights.length"), 2);
  images.length = 0;
  run("tower.hp = 0; draw(0)");
  assert.deepEqual(
    images.map(([key]) => key),
    ["map", "ruins"],
  );
  assert.equal(run("lights.length"), 2);
  assert.equal(run("bars.length"), 1);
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

test("village scenery and the overlapping tray preserve deployment coordinates", () => {
  const { run, elements, images } = viewer();
  elements.field.parentElement.clientHeight = 1090;
  elements.field.clientHeight = 1200;
  run('villageTerrain = { key: "village", width: 2461, height: 1739 }');
  for (const theme of ["map", "village"]) {
    images.length = 0;
    run(`villageVisible = ${theme === "village"}; draw(0)`);
    assert.equal(images[0][0], theme);
    assert.deepEqual(Array.from(run("[cx, cy, scale]")), [725, 545, 1]);
    const tile = run("world({ clientX: 725 - 47 * 14, clientY: 545 })");
    assert.deepEqual([tile.x, tile.y], [1.5, 48.5]);
  }
});

test("only spell targeting draws a cursor ring in Solo", () => {
  const { run } = viewer();
  run(`
    const rings = [];
    ring = (x,y,r) => rings.push([x,y,r]);
    mode = 2;
    mouse = {x:12,y:24};
    selected = 0;
    deploymentArea = {blocked:()=>true, opacity:0};
    for (const kind of ["troop","hero","siege","castle","hero_ability","siege_release"]) {
      cards = [{kind}];
      draw(0);
    }
  `);
  assert.equal(run("rings.length"), 0);
  run('cards = [{kind:"spell"}]; draw(0)');
  assert.deepEqual(Array.from(run("rings[0]")), [12, 24, 3.5]);
});

test("deployment merges padded footprints, preserves holes and permits spells", () => {
  const { run } = viewer();
  run(`
    const performance = {now:()=>100};
    class Path2D {
      edges = 0;
      moveTo() {}
      lineTo() { this.edges++; }
    }
    deploymentArea = buildDeploymentArea([[4,4,1,1],[5,4,1,1]]);
  `);
  // A pair of adjacent walls pads to one 4 by 3 rectangle.
  assert.equal(run("deploymentArea.path.edges"), 14);
  assert.equal(run("deploymentArea.blocked(6.99,5.99)"), true);
  assert.equal(run("deploymentArea.blocked(7,5)"), false);
  run(`
    deploymentArea = buildDeploymentArea([[3,5,1,1],[7,5,1,1],[5,3,1,1],[5,7,1,1]]);
    mode=2; live=playing=true; selected=0;
    cards=[{kind:"troop",count:1,source_id:1}];
    press={};
    deploy({x:4.5,y:5.5});
  `);
  assert.equal(run("queue.length"), 0);
  assert.equal(run("press.denied"), true);
  run("deploy({x:5.5,y:5.5})");
  assert.equal(run("queue.pop().kind"), "troop");
  run('cards[0].kind="spell"; deploy({x:4.5,y:5.5})');
  assert.equal(run("queue.pop().kind"), "spell");
});

test("a blocked drop fades on wall time, retriggers smoothly and expires while idle", () => {
  const { run } = viewer();
  run(`
    let now = 0;
    const performance = {now:()=>now};
    deploymentArea = {blocked:()=>true,opacity:0};
    mode=2; selected=0; cards=[{kind:"troop",count:1}];
    const attempt=()=>deploy({x:25,y:25});
    const sample=t=>{updateBoundary(now=t); return deploymentArea.opacity};
  `);
  assert.equal(run("sample(0)"), 0);
  run("press={}; attempt()");
  assert.equal(run("sample(60)"), 0.5);
  assert.equal(run("sample(120)"), 1);
  assert.equal(run("drawNeeded=false; sample(2000); drawNeeded"), false);
  assert.equal(run("attempt(); sample(2750)"), 0.5);
  assert.equal(run("press={}; attempt(); sample(2750)"), 0.5);
  assert.equal(run("sample(2810)"), 0.75);
  assert.equal(run("sample(3000)"), 1);
  assert.equal(run("sample(5750)"), 0);
  assert.equal(run('$("toast").textContent'), "");
  assert.equal(run("press={}; attempt(); sample(5900)"), 1);
  assert.equal(run("live || queue.length > 0"), false);
  assert.equal(
    run('msg("Next unit"); sample(9000); $("toast").textContent'),
    "Next unit",
  );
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

test("troop tracks keep IDs, direction and footing across movement and target changes", () => {
  const { run } = viewer();
  run(`
    const cell = (x) => [x, 0, 40, 50, -16, -37];
    const directions = [0, 1, 2].map(i => [cell(i), cell(i + 3)]);
    const clip = { fps: 10, directions, scale: 1.2 };
    motionArt = { actors: { 4000001: { levels: ["low", "high"], speed: 200, attackMs: 1000 } },
      sheets: { high: { image: "archer", clips: [clip, clip, clip], idle: 0, walk: 1, attack: 2 } } };
    assets.archer = { naturalWidth: 240 };
    buildingsById.set(500000009, {x: 19, y: 18});
    const sample = (t, x, y, target = -1) => trackActors({t,
      actors: [[13, 4000001, x*512, y*512, 9, 10]],
      vis: [[7, 1, 1], [13, 0, 2, -1, -1, target, 0]]});
    const actor = () => tracks.get(13);
    sample(1, 20, 20);
    sample(11, 20, 20.25);
  `);
  assert.equal(run("actor().team"), 0);
  assert.equal(run("actor().action"), "walk");
  assert.equal(run("actor().flip"), true);
  assert.equal(run("actor().step"), 125);
  assert.equal(run("actorPose(actor(),6,0.5).u"), -1.75);
  run("sample(12,20,20.25,500000009);sample(19,20,20.25,500000009)");
  assert.equal(run("actor().action"), "attack");
  assert.equal(run("actor().start"), 12);
  assert.equal(run("actor().flip"), false);
  assert.equal(run("actorPose(actor(),19,1).clip.scale"), 0.6);
  assert.deepEqual(
    Array.from(run("actorPose(actor(),19,1).clip.frame")),
    [0, 0, 40, 50, -16, -37],
  );
  run("sample(20,35,35)");
  assert.equal(run("actor().action"), "idle");
  assert.equal(run("actor().fromX"), 35);
  run("trackActors({ t: 21, actors: [] })");
  assert.equal(run("tracks.size"), 0);
});

test("observed shots align attack markers without triggering neighboring troops", () => {
  const { run } = viewer();
  run(`
    const frames = [0,1,2,3].map(i=>[i,0,20,28,-9,-26]);
    const shotClip = {fps:10,directions:[frames],pivots:[[11,-16]],scale:1};
    motionArt = {
      actors:{4000001:{levels:["archer"],attackMs:1000}},
      sources:{6000001:{actors:[4000001]}},
      sheets:{archer:{clips:[shotClip,shotClip],idle:0,attack:1,contact:2}}
    };
    buildingsById.set(500000001,{x:3,y:4});
    function shoot(t,ids,shot){
      trackActors({t,actors:ids.map(id=>[id,4000001,512,512,10,10]),
        vis:ids.map(id=>[id,0,1,-1,-1,500000001,0]),shots:shot});
      prev.shots=shot;
    }
    const one = [[99,6000001,520,525]];
    shoot(0,[2],[]);
    shoot(40,[2],one);
    const release = tracks.get(2);
  `);
  assert.equal(run("release.release"), 40);
  assert.equal(run("clipPose(release,40,1).frame[0]"), 2);
  assert.deepEqual(Array.from(run("clipPose(release,40,1).pivot")), [11, -16]);
  run("shoot(44,[2],one)");
  assert.equal(run("tracks.get(2).release"), 40);
  run("shoot(49,[2,3],[[100,6000001,520,525]])");
  assert.equal(run("tracks.get(3).release"), undefined);
  assert.equal(run("tracks.get(2).release"), 40);
  assert.equal(run("clipPose(release,102.5,1).frame[0]"), 2);
});

test("odd single-tick updates preserve native shots without replaying a launch", () => {
  const { run } = viewer();
  run(`
    const performance = { now:()=>100 };
    const step = (t,shots=[],beams=[])=>applyState({t,shots,beams,hp:[],actors:[]});
    step(2,[[1,6000001,0,0]]);
    step(4,[[1,6000001,20,15]],[[4,8,1,2,3,4]]);
    step(5);
  `);
  assert.equal(run("state.shots[0][2]"), 20);
  assert.equal(run("state.trails.get(1)[2]"), 0);
  assert.equal(run("state.beams.length"), 1);
  run("step(6)");
  assert.equal(run("state.shots.length + state.beams.length"), 0);
});

test("held shots, destroyed buildings and expiring spells only burst once", () => {
  const { run } = viewer();
  run(`
    const performance = { now:()=>100 };
    layoutItems[0].j=0;
    motionArt.projectiles={7:{family:"mortar"}};
    const update=(t,spells,frozen,hp,shots=[])=>applyState({
      t,spells,frozen,hp:[[0,hp,100]],actors:[],shots
    });
    const ice=[42,26000005,12544,14080,1792,0];
    update(10,[ice],[],100,[[6,7,12544,14080]]);
    update(11,[ice],[],100);
  `);
  assert.equal(run("state.zones.get(42).start"), 10);
  assert.equal(run("bursts.length"), 0);
  run("update(12,[],[0],0);update(16,[],[0],0)");
  for (const key of ["zone", "spark", "item"])
    assert.equal(run(`bursts.filter(b=>b.${key}).length`), 1);
  assert.equal(run("state.iced.get(0)"), 12);
  run("update(20,[],[],0)");
  assert.equal(run("state.iced.size"), 0);
});

test("hero poses use the appropriate idle row on both generations of sheets", () => {
  const { run } = viewer();
  run(`
    const hero={id:1,type:28000001,action:'idle',info:{},start:0,bearing:.5,air:false,stride:0,step:0};
    const idleRow=views=>{
      assets.model_28000001={naturalHeight:144*3*views};
      return modelPose(hero,0,1).frame[1]/144;
    };
  `);
  assert.equal(run("idleRow(3)"), 4);
  assert.equal(run("idleRow(5)"), 7);
});

test("deployment keys follow the PC tray and stay with activated cards", () => {
  const { run } = viewer();
  run(`
    const roster = {
      spell: ["Freeze", "Rage", "Lightning"],
      hero: ["Dragon Duke", "Royal Champion", "Archer Queen", "Grand Warden"],
      siege: ["Battle Blimp"],
      troop: ["Dragon Rider", "Dragon"],
    };
    session.cards = Object.entries(roster).flatMap(([kind,names]) =>
      names.map(source_id => ({kind,source_id,count:1})));
    session.composition = {};
    cards = deploymentDeck(session);
  `);
  assert.deepEqual(
    Array.from(run("cards.map(c => c.key + ' ' + c.source_id)")),
    [
      "1 Dragon",
      "2 Dragon Rider",
      "Z Battle Blimp",
      "Q Archer Queen",
      "W Grand Warden",
      "E Royal Champion",
      "R Dragon Duke",
      "A Lightning",
      "S Rage",
      "D Freeze",
    ],
  );
  run(`
    consume(cards[2]); consume(cards[3]);
    const key = (key, options={}) => window.onkeydown({key,target:{},preventDefault(){},...options});
    key('q'); key('w',{repeat:true}); key('d',{ctrlKey:true});
  `);
  assert.equal(run("cards[selected].kind"), "hero_ability");
  assert.equal(
    run("session.cards.find(c => c.source_id === 'Archer Queen').kind"),
    "hero",
  );
  run("key('Z')");
  assert.equal(run("cards[selected].kind"), "siege_release");
});

test("audio throttles waves, skips repeated state and respects mute", async () => {
  const { run, elements } = viewer();
  await run(`(async () => {
    const handlers = {};
    document.addEventListener = (name, fn) => (handlers[name] ??= []).push(fn);
    $("soundPanel").addEventListener = () => {};
    $("speaker").classList = { toggle() {} };
    const names = ["dragon_deploy_01", "freeze_spell_01", "cannon_fire_01",
      "building_destroyed_01", "clash_get_first_star_01", "button_click", "hero_ui_select_01"];
    globalThis.api = async () => Object.fromEntries(names.map((n,i) => [n,i]));
    globalThis.atob = (i) => String.fromCharCode(i);
    globalThis.OfflineAudioContext = class {
      async decodeAudioData(bytes) { return names[new Uint8Array(bytes)[0]]; }
    };
    globalThis.played = [];
    const node = { connect(next) { return next; }, gain: { setTargetAtTime() {} } };
    window.AudioContext = globalThis.AudioContext = class {
      currentTime = 1;
      createGain() { return node; }
      createDynamicsCompressor() { return node; }
      createBufferSource() {
        return { ...node, playbackRate: {}, start() { played.push(this.buffer); }, stop() {} };
      }
    };
    sound.init();
    handlers.pointerdown.forEach(fn => fn({target:{matches:()=>false}}));
    await Promise.resolve();
    await Promise.resolve();
    for (const cue of ["hover","pan","zoomIn","zoomOut","tick"]) sound.ui(cue);
    sound.ui("hero");
    units[1] = { name: "Dragon" };
    units[2] = { name: "Freeze" };
    sound.deploy({ kind:"troop", source_id:1 });
    sound.deploy({ kind:"troop", source_id:1 });
    sound.deploy({ kind:"spell", source_id:2 });
    globalThis.performance = { now:()=>100 };
    motionArt.projectiles = { 6:{family:"cannon"} };
    layoutItems[0].key = "Cannon";
    layoutItems[0].j = 0;
    state = { t:0, stars:0, shots:[] };
    playing = true;
    for (const t of [2,3,4]) {
      sound.stop(); // Clear cooldowns to expose accidental duplicate triggers.
      applyState({ t, shots:t===3?[]:[[1,6,0,0]], stars:1, hp:[[0,0,10]], actors:[] });
    }
    $("mute").onclick();
    sound.ui("click");
    sound.deploy({ kind:"troop", source_id:1 });
  })()`);
  assert.deepEqual(Array.from(run("played")), [
    "hero_ui_select_01",
    "dragon_deploy_01",
    "freeze_spell_01",
    "clash_get_first_star_01",
    "cannon_fire_01",
    "building_destroyed_01",
  ]);
  assert.equal(elements.volume.value, 0);
  elements.mute.onclick();
  assert.equal(elements.volume.value, 45);
});
