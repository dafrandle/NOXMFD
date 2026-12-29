// Self-check for the COUGAR glass: every page, menu and dialogue is laid out and pressed on frames with 4
// to 12 buttons on a side. Run: `node cougar-screen.test.js`.
//
// Nothing here looks at pixels. It checks that each layout found room for what a page must have, that no
// text says NaN or undefined, and that no press throws. How it looks is checked in the browser.
const assert = require('assert');
const { Worker, isMainThread, workerData } = require('worker_threads');
const { Dash, keyAt, keysOf, pitchOf, glassOf, cleanFit, SEAM } = require('./cougar-dash.js');
const { Screen, TWICE } = require('./cougar-screen.js');
const { Live } = require('./cougar-live.js');
const { PAGES, NAMES, extension } = require('./cougar-pages.js');
const C = require('./cougar-setup.js');
const { GROUPS } = require('./cougar-menu.js');
const { status } = require('./cougar-status.js');
const { cleanName } = require('./cougar-master.js');

// ── A game to show ────────────────────────────────────────────────────────────────────────
const upTo = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const on = names => names.split(' ').map((n, i) => ({ n, on: i % 2 === 0 }));
const KINDS = [['Pantsir-S1', 'v', 'R_SAM'], ['KR-67 Ifrit', 'a', ''], ['T9K41 Boltstrike', 'v', 'R_SAM'], ['HLT Flatbed', 'v', 'TRUCK'], ['Hangar', 'b', 'HGR'], ['Dynamo Destroyer', 's', 'DDG']];

function frame(o = {}) {
  return Object.assign({
    playerId: 7, world: { x: 0, y: 2000, z: 0 }, hdg: 40, metric: true, map: { valid: true, w: 81920, h: 81920, ox: 80000, oy: 80000 },
    contacts: upTo(24, i => { const [t, c, k] = KINDS[i % KINDS.length], a = i * 0.9, r = 1500 + i * 900; return { id: 100 + i, t, c, k, f: 2, x: Math.sin(a) * r, z: Math.cos(a) * r, h: i * 33, tg: i % 7 === 0 ? 1 : 0, st: i % 9 === 8 }; }),
    rwr: [{ id: 100, tr: 2 }, { id: 101, tr: 1 }, { id: 102, tr: 0 }], mw: [],
  }, o);
}
const SLICES = {
  status: { cls: 'connected' }, cm: { flares: 30, flaresMax: 48, ewKJ: 80, ewKJMax: 200, cmCat: 1 },
  mapinfo: { x: 0, z: 0, hdg: 40, w: 81920, h: 81920, ox: 80000, oy: 80000, metric: true },
  tgp: { active: true, manual: true, stv: false, data: { cnt: 1, ir: true, pointTrack: true } },
  loadout: { items: [{ n: '12.7mm Machine Gun', a: 900, f: 1000 }, { n: 'PAB-250', a: 2, f: 2 }, { n: 'IRM-S2', a: 1, f: 1 }, { n: 'AGR-24 Kingpin', a: 6, f: 6 }, { n: 'AGM-68', a: 0, f: 2 }], selWeapon: 'AGR-24 Kingpin', softGun: '12.7mm Machine Gun', softRel: 'PAB-250', masterArmsOn: false, combatMode: 'aa' },
  avn: { failures: ['ENGINE 1'], fuel: 0.4, gearDown: true, radar: true, ignition: true },
  rwr: { items: [{ tr: 2 }, { tr: 0 }] }, mw: { items: [] },
  targets: { metric: true, sortKey: 'r', focusedTargetId: 100, items: upTo(12, i => ({ id: 100 + i, n: KINDS[i % 6][0], g: 'Kg53', r: 3 + i, f: i % 3, st: i === 4, dl: i === 5, tti: i === 1 ? 65 : undefined, wpn: 'AGM-48' })) },
  tgt: { present: true, laser: true, hud: false, faction: on('FRIENDLY ENEMY'), category: on('AIR MSL GND BLD SHP'), vehicle: on('TRUCK UGV LCV AFV MBT ART AAA IR_SAM R_SAM RDR') },
  'master-mode-push': { data: { active: 1, stamp: '5', modes: [{ name: 'STRIKE', screens: { LEFT: 'l1', TABLET: 'l2', OLD: 'gone' }, hud: 1, tgt: 4, combat: 'ag' }, ...upTo(4, () => ({ name: '', screens: {}, hud: 0, tgt: 0, combat: '' }))] } },
  'screens-push': { data: { screens: [{ cid: 'c1', name: 'LEFT', view: 'cougar' }, { cid: 'c2', name: 'TABLET', view: 'f35' }, { cid: 'c3', name: 'COPILOT', view: 'cougar' }] } },
  obj: { present: true, metric: true, items: upTo(7, i => ({ n: 'Destroy depot ' + i, s: i === 0 ? 2 : 1, p: i / 8, pos: upTo(i % 4, j => ({ n: 'Depot ' + j, g: 'Kg5' + j, r: 5.2 + j })) })) },
};
const bind = (id, section, o) => Object.assign({ id, section, label: id.replace(/-/g, ' '), key: '', joy: [] }, o);
const LISTS = () => JSON.parse(JSON.stringify({
  hud: { mode: 1, modes: ['NAV', 'GUN', 'A2A', 'A2G', 'EW', 'LOG'], categories: [true, false, true, true, false, true, true], vehicles: on('TRUCK UGV LCV AFV MBT ART AAA IR_SAM R_SAM RDR'), buildings: on('CIV FAC RDR DEP HGR DEF AMMO'), declutter: { weapon: true }, preset: { name: 'STRIKE' } },
  hudPresets: { current: 2, presets: upTo(5, i => ({ index: i + 1, name: i === 1 ? 'STRIKE' : '', hasData: i < 3 })) },
  tgtPresets: { current: 1, presets: upTo(5, i => ({ index: i + 1, name: '', hasData: i < 2 })) },
  keys: { layer: 'a', layers: [{ id: 'a', name: 'Default', keys: { x: 'A' }, joy: {} }, { id: 'b', name: 'Night', keys: {}, joy: {} }], bgInput: false, battleDamage: true, lastPress: { seq: 3 },
    devices: [{ id: 'd1', key: 'k1', name: 'Left stick', on: true, n: 1 }, { id: 'd2', key: 'k2', name: 'Throttle', on: false, n: 2, hidden: true }],
    binds: [bind('flares', 'COUNTERMEASURES', { key: 'F', joy: [{ d: 1, b: 4 }] }), bind('jammer', 'COUNTERMEASURES'), bind('soi-next', 'MFD NAVIGATION', { key: 'Tab' }), bind('layout-preset-1', 'MFD NAVIGATION', { key: 'Alpha1' }), bind('master-mode-1', 'MASTER MODES', { joy: [{ d: 1, b: 7 }] }), bind('tgp-zoom', 'TARGETING POD', { joy: undefined, axis: [{ d: 1, a: 2 }] })] },
  themes: { active: 't1', themes: [{ id: 't1', name: 'Arctic', colors: { '--no-green-rgb': '#5ce1ff' }, code: 'X' }, { id: 't2', name: 'File', file: true, colors: {} }] },
  squad: { state: { role: 'leader', self: 'p1', selfName: 'Falcon', callsign: 'TALON', flight: 1, me: { callsign: 'TALON', flight: 1, number: 1, favorites: ['TALON'] }, pilots: { p2: { d: 'TALON 1-2' }, p3: { d: 'TALON 1-3' } }, members: [{ id: 'p2', name: 'Fox', aircraft: 'KR-67 Ifrit' }, { id: 'p3', name: 'Owl', aircraft: 'FS-12' }],
    pendingInvites: [{ leaderId: 'p9', leaderName: 'Widow', callsign: 'VIPER', flight: 2 }], pendingSent: [], faction: { squads: [{ callsign: 'VIPER', flight: 2, leader: 'p9', members: [{ id: 'p9', name: 'Widow' }] }] } } },
  td: { state: { assignments: { 100: ['p1', 'p2'] }, sent: {}, designated: [{ id: 100, n: 'Pantsir-S1' }], autoAccept: false } },
  players: [{ id: 'p5', name: 'Reaper', aircraft: 'FS-20', update: true }, { id: 'p6', name: 'Moth', aircraft: 'FS-12' }],
  stat: { pilots: [{ id: 'p1', fuel: 72, weapons: [{ cat: 'aa', name: 'AAM-29 Scythe', ammo: 2, full: 2 }, { cat: 'gun', name: '20mm Rotary Cannon', ammo: 3, full: 500 }, { cat: '', name: 'Radar Jamming Pod', ammo: 0, full: 0 }] }, { id: 'p2', fuel: 11, weapons: [{ cat: 'ag', name: 'AGM-68', ammo: 0, full: 4 }] }] },
  rates: { fastHz: 10, contactHz: 4, tgpHz: 30, tgpResolution: 'native', tgpJpegQuality: 'mid', mapCallsignColors: true },
  layouts: { layouts: [{ id: 'l1', name: 'Strike', shell: 'cougar', data: '{"splitMode":true,"splitVariant":"tw","pages":["map","tgp"],"views":[]}' }, { id: 'l2', name: 'Other', shell: 'f35', data: '{}' }] },
  soi: { excluded: [1] },
  docs: ['heartland.png', 'kadena.png', 'startup.jpg'], ext: [{ id: 'radio', label: 'Radio' }],
}));

// The parts of waypoints-store.js the pages use, kept in memory.
function nav() {
  const pts = n => upTo(n, i => ({ x: i * 3000, z: i * 2000, name: i % 2 ? 'IP' : '' }));
  const d = { activeRouteId: 'r1', activeSteerPointId: 's1', replaceSteerPoint: false, routes: [{ id: 'r1', name: 'Viper Strike', nextIndex: 1, waypoints: pts(5) }, { id: 'r2', name: 'Home', nextIndex: 0, waypoints: pts(2) }], steerPoints: [{ id: 's1', name: '', x: 900, z: 900 }, { id: 's2', name: 'TANKER', x: 9000, z: 900 }] };
  const done = () => Promise.resolve(), known = {
    load: () => d, getActiveRoute: () => d.routes.find(r => r.id === d.activeRouteId) || null, exportRoute: () => '{}',
    pendingShared: () => [{ id: 'q', name: 'Low', fromName: 'Owl', waypointCount: 4 }], pendingSharedSteerPoints: () => [{ id: 'q2', name: '', fromName: 'Owl' }],
    setActiveRoute: id => { d.activeRouteId = id || null; return done(); }, deleteRoute: id => { d.routes = d.routes.filter(r => r.id !== id); return done(); }, deleteSteerPoint: id => { d.steerPoints = d.steerPoints.filter(p => p.id !== id); return done(); },
  };
  return new Proxy(known, { get: (o, k) => o[k] || (typeof k === 'string' && done) });
}
const GRID = { gridLabel: () => 'Kg53', gridToWorld: t => ({ x: 100, z: t.length }), gridEntryRange: () => ({ z: [3, 12], x: [3, 12] }) };
const COLORS = '#39ff14';
let StatRows = null;   // a module, so it's loaded before the sections run

// Windows of different shapes take turns, so every section sees them all.
const SHAPES = [[600, 600], [1600, 900], [500, 850]];
let made = 0;
function setup(fit, state, o = {}) {
  const log = [], timers = [], display = { brightness: 100, contrast: 100, tgpBrightness: 100, tgpContrast: 80 };
  const later = (fn, ms) => { timers.push([ms, fn]); };
  const live = new Live({ send: (cmd, args) => { log.push([cmd, args]); return Promise.resolve(); }, read: () => new Promise(() => {}), later, changed() {} });
  if (!o.empty) {
    for (const k in SLICES) live.slices[k] = Object.assign({ type: k }, JSON.parse(JSON.stringify(SLICES[k])));
    live.lists = LISTS();
    for (const t of [0, 0.5, 1]) live.take({ type: 'map-frame', data: frame() }, t);
    const items = upTo(14, i => ({ id: 100 + i, t: KINDS[i % 6][0], x: 0.1 + (i % 5) * 0.2, y: 0.1 + (i % 4) * 0.25, c: 'rny'[i % 3], on: i % 5 === 0 }));
    ['rwr', 'rdr', 'hsd'].forEach(p => { live.scopes[p] = { items, ranges: p === 'rwr' ? [] : [10, 20, 40, 80], unit: 'NM', range: 2, mode: 'CEN', ready: true }; });
  }
  live.nav = nav(); live.grid = GRID; live.stat = StatRows; live.callsigns = upTo(24, i => 'CALL' + i); live.sizeOf = () => ({ w: 1400, h: 1000 });
  live.host = {
    openFile() {}, saveFile() {}, fullscreen: () => false, defaultColor: () => COLORS, extensions: () => [{ id: 'radio', name: 'Radio' }], captureKey(cb) { this.cb = cb; }, newId: p => p + '1', ownLayer: () => null, pickLayer() {},
    remote: () => false, setRemote() {}, sameComputer: () => true, fit: () => fit, setFit(sd, v) { fit[sd] = v; }, frame: () => ({ text: 'CONNECTED', ok: true, more: 'F16 MFD 1', ready: true }), bind() {}, pair() {},
    screenName: n => cleanName(n || 'LEFT'), cleanName, profile: () => 'LEFT', profiles: () => ['LEFT', 'RIGHT'], useProfile() {}, deleteProfile() {}, display: k => display[k], stepDisplay: (k, d) => { display[k] += d * 10; }, resetDisplay(...ks) { ks.forEach(k => { display[k] = 100; }); }, setUp() {}, lineUp() {}, setStyle() {}, layout: (...a) => log.push(['layout', ...a]), include: (...a) => log.push(['include', ...a]),
  };
  const pages = Object.assign({ radio: extension() }, PAGES);
  const screen = new Screen({ fit, live, pages, dialogues: C, later, changed() {}, arranged() {}, opened() {}, post: (p, m) => log.push([p, m]),
    name: id => NAMES[id] || id.toUpperCase(), status: id => status(live, id), connection: () => ['CONNECTED TO THE GAME', true, '10.0.0.2:5005'], displayRockers: Rk => { Rk.bl = { c: 'BRT', f() {} }; Rk.br = { c: 'CON', f() {} }; } });
  screen.resize(...SHAPES[made++ % SHAPES.length]);
  screen.apply(state);
  // Runs the timers that are due within `ms`, as if that much time had passed.
  const wait = ms => { const due = timers.filter(t => t[0] <= ms); due.forEach(t => timers.splice(timers.indexOf(t), 1)); due.forEach(t => t[1]()); };
  return { screen, live, log, wait, fit };
}
// MAP's dialogue has no first level: its REF button always names the one to open.
const LEVEL = { map: () => ({ id: 'ref', v: '', off: 0 }) };
const one = page => ({ pages: [page] }), two = (a, b) => ({ splitMode: true, splitVariant: 'tw', pages: [a, b] });

const FRAMES = [...upTo(9, i => i + 4).flatMap(n => [true, false].map(rk => ({ t: n, l: n, r: n, b: n, rk }))), { t: 4, l: 7, r: 7, b: 4, rk: true }, { t: 8, l: 4, r: 4, b: 8, rk: false }, { t: 5, l: 6, r: 4, b: 12, rk: true },
  // Labels moved as far as the setup lets them.
  ...[-1, 1].flatMap(at => [0, 9].map(gap => cleanFit({ t: 5, l: 4, r: 6, b: 9, rk: at > 0, shift: { t: { at, gap }, l: { at, gap }, r: { at: -at, gap }, b: { at: -at, gap } } })))];
const call = f => `${f.t}/${f.l}/${f.r}/${f.b}${f.rk ? '' : ' no rockers'}`;
const copy = f => Object.assign({}, f);

function check(screen, where) {
  const g = screen.svg();
  const bad = /NaN|undefined|\[object|Infinity/.exec(g);
  if (bad) assert.fail(`${where}: ${g.slice(Math.max(0, bad.index - 80), bad.index + 40)}`);
  for (const d of screen.parts) {
    assert.ok(!d.failed, `${where}: no room for ${d.page} at ${d.size}%`);
    for (const k in d.K) assert.ok(+k.slice(1) < screen.fit[k[0]], `${where}: ${k} isn't on this frame`);
  }
  return g;
}

// The sections share nothing, so each one runs in a worker of its own.
const SECTIONS = {};
const DASHBOARDS = Object.keys(PAGES).filter(p => p !== 'main');

// ── Every page, on every frame ────────────────────────────────────────────────────────────
const has = (d, t) => Object.values(d.K).some(i => i.t === t);
for (const half of [0, 1]) SECTIONS['pages ' + half] = () => { for (const [n, f] of FRAMES.entries()) {
  if (n % 2 !== half) continue;
  for (const page of [...DASHBOARDS, 'radio']) {
    const other = page === 'map' ? 'rwr' : 'map';
    for (const state of [one(page), two(page, other), two(other, page)]) {
      const { screen } = setup(copy(f), state), where = `${page} ${state.pages.join('+')} on ${call(f)}`;
      check(screen, where); check(screen, where);
      const d = screen.parts.find(x => x.page === page);
      assert.ok(d, where);
      assert.ok(has(d, 'MENU'), where + ': MENU');
      assert.ok(has(d, screen.split ? 'FULL' : 'SPLIT'), where + ': SPLIT');
      assert.strictEqual(has(d, 'PIN'), d.size !== 40, where + ': PIN');
      assert.ok(d.R.w > 300 && d.R.h > 150, where + ': the picture has room');
      // Each part keeps to its own side of the split.
      if (screen.split) for (const k in d.K) assert.strictEqual(screen.owner(k), d, `${where}: ${k} belongs to the other part`);
    }
  }
} };

// ── The menu leads to everything ──────────────────────────────────────────────────────────
const ALL = [...DASHBOARDS, ...Object.keys(C.P).filter(p => !PAGES[p])].sort();
SECTIONS.menu = () => { for (const f of FRAMES) for (const part of [0, 1, 2]) {
  const { screen } = setup(copy(f), part ? two('map', 'rwr') : one('map')), d = screen.parts[Math.max(0, part - 1)], found = new Set();
  const walk = (path, deep) => {
    d.win = [{ menu: true, path: [...path] }];
    check(screen, `menu ${path.join('>')} on ${call(f)}, part ${part}`);
    assert.ok(deep < 5, 'the menu has an end');
    Object.keys(d.K).forEach(k => {
      const it = d.K[k];
      if (it.page) found.add(it.page);
      if (it.fold) { const w = d.win[0], was = w.path.length; it.go(); if (w.path.length > was) { walk([...w.path], deep + 1); } d.win = [{ menu: true, path: [...path] }]; screen.svg(); }
    });
  };
  walk([], 0);
  assert.deepStrictEqual([...found].sort(), ALL, `the menu on ${call(f)}, part ${part}`);
} };
assert.ok(Object.values(GROUPS).every(g => g[2].every(id => NAMES[id])), 'every page in the menu has a name');

// ── Every dialogue, on every frame ────────────────────────────────────────────────────────
SECTIONS.dialogues = () => { for (const f of FRAMES) for (const id of Object.keys(C.P)) for (const empty of [false, true]) {
  const { screen } = setup(copy(f), two('map', 'rwr'), { empty }), d = screen.parts[1];
  d.openWin(id, LEVEL[id] && LEVEL[id]());
  const where = `${id}${empty ? ' with no data' : ''} on ${call(f)}`;
  check(screen, where);
  assert.ok(d.modal && screen.owner('t0') === d && screen.owner('b0') === d, where + ': it has the whole frame');
  const close = Object.keys(d.K).find(k => d.K[k].t === 'CLOSE');
  screen.press(close);
  assert.ok(!d.win, where + ': CLOSE closes it');
} };

// ── Pressing everything ───────────────────────────────────────────────────────────────────
// A fixed sequence of random presses and holds, so a failure repeats.
[FRAMES[0], FRAMES[2], FRAMES[5], FRAMES[9], FRAMES[16], FRAMES[19]].forEach((f, n) => { SECTIONS['presses on ' + call(f)] = () => { for (const first of [null, ...Object.keys(C.P)]) {
  let r = 1000 * n + (first || '').length * 7 + 11;
  const rnd = m => { r = (r * 1103515245 + 12345) % 2147483648; return Math.floor(r / 2147483648 * m); };
  const { screen, wait, live } = setup(copy(f), n % 3 === 2 ? one('main') : n % 2 ? two('map', 'main') : one('tgt')), trail = [];
  if (first) screen.parts[0].openWin(first, LEVEL[first] && LEVEL[first]());
  try {
    for (let i = 0; i < 70; i++) {
      check(screen, 'after ' + trail.slice(-6).join(', '));
      const keys = screen.parts.flatMap(d => screen.owner('t0').modal && screen.owner('t0') !== d ? [] : [...screen.keys(d), ...Object.keys(d.Rk).flatMap(k => [k + '-', k + '+'])]), k = keys[rnd(keys.length)], it = screen.item(k);
      // Going back too early would leave most levels unvisited.
      if (it && /^(CLOSE|BACK)$/.test(it.t) && rnd(5)) continue;
      trail.push(k + ' ' + (it && it.t || ''));
      if (it && it.hold && rnd(3)) screen.hold(k); else if (it) screen.press(k);
      if (live.host.cb && rnd(2)) { const cb = live.host.cb; live.host.cb = null; cb([null, { key: 'G' }, { key: null }, { pending: 'ALT+…' }][rnd(4)]); }
      if (!rnd(4)) wait(5000);
    }
  } catch (e) { e.message = `[${call(f)}, from ${first || 'the pages'}] after ${trail.slice(-8).join(', ')}: ${e.message}`; throw e; }
} }; });

// ── Buttons that must do exactly one thing ────────────────────────────────────────────────
const F5 = () => ({ t: 5, l: 5, r: 5, b: 5, rk: true });
const press = (screen, t, d = screen.parts[0]) => { screen.svg(); const k = Object.keys(d.K).find(x => d.K[x].t === t); assert.ok(k, `${t} is on ${d.page}`); screen.press(k); };
SECTIONS.buttons = () => {
{
  const { screen, wait } = setup(F5(), one('map'));
  press(screen, 'SPLIT');
  assert.deepStrictEqual(screen.parts.map(d => d.size), [60, 40]);
  press(screen, 'FULL', screen.parts[1]);
  assert.strictEqual(screen.parts.length, 1);
  // Closing a dialogue leads back to where it was opened: a page, the menu over it, or MAIN.
  for (const start of ['rwr', 'main']) for (const f of [F5(), { t: 4, l: 4, r: 4, b: 4, rk: false }]) {
    const { screen: sc } = setup(f, one(start)), d = sc.parts[0], has = t => { sc.svg(); return Object.values(d.K).some(i => i.t === t); };
    sc.svg();
    if (start === 'main') assert.ok(d.menu && !d.modal && !has('BACK'), 'MAIN has nothing to go back to');
    else { d.openWin('set'); press(sc, 'CLOSE', d); assert.ok(d.page === start && !d.win && has('MENU')); press(sc, 'MENU', d); }
    press(sc, 'TOOLS', d);
    d.pickPage('set');
    check(sc, 'SETTINGS over the menu');
    assert.ok(d.modal);
    press(sc, 'CLOSE', d);
    assert.ok(d.menu && has('BACK'), 'back in TOOLS');
    press(sc, 'BACK', d);
    if (start !== 'main') { press(sc, 'BACK', d); assert.ok(!d.menu); }
    assert.strictEqual(sc.parts[0].page, start);
  }
  // PIN: two presses save, one goes to the next view, a hold clears.
  screen.apply(one('map'));
  press(screen, 'PIN'); press(screen, 'PIN'); wait(TWICE);
  assert.strictEqual(screen.views.pins.length, 1);
  screen.open(screen.parts[0], 'rwr');
  press(screen, 'PIN'); wait(TWICE);
  assert.strictEqual(screen.parts[0].page, 'map');
  press(screen, 'PIN');
  assert.strictEqual(screen.parts[0].page, 'rwr', 'then the view that was not saved');
}
{
  // A press on a contact toggles its lock.
  const { screen, log } = setup(F5(), one('rdr'));
  screen.svg();
  const d = screen.parts[0], k = Object.keys(d.K).find(x => d.K[x].line !== undefined && !d.K[x].cur);
  const id = d.K[k].line;
  screen.press(k);
  assert.deepStrictEqual(log.pop(), ['target.select', { id }]);
  screen.svg(); screen.press(k);
  assert.deepStrictEqual(log.pop(), ['target.deselect', { id }]);
}
{
  // A window over the lower part takes the buttons of both, and gives them back.
  const { screen } = setup(F5(), two('map', 'rwr'));
  screen.svg();
  assert.strictEqual(screen.owner('t1').page, 'map');
  screen.parts[1].openWin('hud'); screen.svg();
  assert.strictEqual(screen.owner('t1').page, 'rwr');
  screen.parts[1].closeWin(); screen.svg();
  assert.strictEqual(screen.owner('t1').page, 'map');
  assert.ok(keyAt(2, 5) < SEAM && keyAt(3, 5) > SEAM);
}
{
  // Contacts of TAC take the closest button as the player turns, one step at a time, and stay put otherwise.
  const { screen, live, log } = setup(F5(), one('tgt')), d = screen.parts[0];
  let t = 0;
  screen.now = () => t;
  screen.states.tgt.task = 'AIR'; screen.svg(); screen.svg();
  const at = () => Object.fromEntries(Object.keys(d.K).filter(k => d.K[k].line !== undefined).map(k => [d.K[k].line, k]));
  const turn = hdg => { live.take({ type: 'map-frame', data: frame({ hdg }) }, 1 + t / 1000); screen.svg(); };
  const lines = () => d.wires.reduce((n, [x, y, u, v]) => n + Math.hypot(u - x, v - y), 0);
  const was = at(), ids = Object.keys(was);
  assert.ok(ids.length > 2);
  for (let i = 0; i < 40; i++) { t += 200; turn(40 + (i % 2)); }
  assert.deepStrictEqual(at(), was, 'small movements change nothing');
  t += 100; turn(220);
  assert.deepStrictEqual(at(), was, 'not at once');
  const long = lines();
  t += 1000; turn(220);
  const next = at(), moved = ids.find(id => next[id] !== was[id] && !live.tac.get(+id).locked);
  assert.deepStrictEqual(Object.keys(next), ids, 'everyone still has a button');
  assert.ok(moved && lines() < long * 0.8, `the lines are shorter: ${long.toFixed()} to ${lines().toFixed()}`);
  // A press just after the change goes to the contact that had the button, and later to the one that has it.
  t += 200; screen.svg(); screen.recall(was[moved]); screen.press(was[moved]);
  assert.strictEqual(String(log.pop()[1].id), moved);
  t += 400; screen.svg(); screen.recall(next[moved]); screen.press(next[moved]);
  assert.strictEqual(String(log.pop()[1].id), moved);
}
{
  // Each button and the name of its contact have the same number, and a button's never changes.
  const { screen, live } = setup(F5(), one('tgt')), d = screen.parts[0];
  let t = 0;
  screen.now = () => t;
  screen.states.tgt.task = 'STRIKE'; screen.states.tgt.range = 30000; screen.svg();
  const all = {}, show = (hdg, n) => { t += 1500; live.take({ type: 'map-frame', data: frame({ hdg, contacts: frame().contacts.filter(c => 'vb'.includes(c.c) && c.k !== 'R_SAM').slice(0, n).map(c => Object.assign(c, { tg: 0, st: false })) }) }, 5 + t / 1000); return screen.svg(); };
  for (let i = 0; i < 24; i++) {
    const g = show(i * 15, 8), nos = Object.entries(d.nums);
    assert.strictEqual(nos.length, 8);
    for (const [k, no] of nos) {
      assert.ok(all[k] === undefined || all[k] === no, k + ' changed its number'); all[k] = no;
      const both = [...g.matchAll(new RegExp(`class="num (\\w)"[^>]*>${no}<`, 'g'))].map(m => m[1]);
      assert.strictEqual(both.length, 2, `${no} is at the button and at the name`);
      assert.strictEqual(both[0], both[1], `${no} has one color`);
    }
  }
  assert.strictEqual(new Set(Object.values(all)).size, Object.keys(all).length);
  for (const [n, want] of [[4, 4], [1, 1], [8, 8]]) { show(0, n); assert.strictEqual(Object.keys(d.nums).length, want, `${n} contacts`); }
}
{
  // The line of a high threat on TAC pulses, more with each hundred points.
  const { screen, live } = setup(F5(), one('tgt')), d = screen.parts[0];
  screen.states.tgt.task = 'STRIKE'; screen.states.tgt.range = 30000; screen.svg();
  const id = Object.values(d.K).find(i => i.line !== undefined).line, e = live.tac.get(id);
  for (const [score, want] of [[100, null], [101, 1], [250, 2], [320, 3], [700, 3]]) {
    e.m.score = score;
    const m = /class="wire [^"]*hot(\d)"/.exec(screen.svg());
    assert.strictEqual(m && +m[1], want, `${score} points`);
  }
}
for (const page of ['rwr', 'rdr', 'hsd']) {
  // The scopes do the same. Without names the numbers stay, and without lines there are none.
  const { screen, live } = setup(F5(), one(page)), d = screen.parts[0], s = screen.states[page];
  let t = 0;
  screen.now = () => t;
  screen.svg();
  const at = () => JSON.stringify(Object.keys(d.K).map(k => [k, d.K[k].line])), was = at();
  live.scopes[page].items.forEach(c => { c.x = 1 - c.x; });
  t += 400; screen.svg();
  assert.strictEqual(at(), was, page + ': not at once');
  t += 700;
  const g = screen.svg(), nos = Object.values(d.nums);
  assert.notStrictEqual(at(), was, page + ': the closest button');
  assert.ok(nos.length >= 5, page);
  for (const no of nos) assert.strictEqual(g.split(new RegExp(`>${no}<`)).length - 1, 2, `${page}: ${no}`);
  s.names = false;
  const bare = screen.svg();
  for (const no of Object.values(d.nums)) assert.strictEqual(bare.split(new RegExp(`>${no}<`)).length - 1, 2, `${page}: ${no} without names`);
  assert.strictEqual(Object.keys(d.nums).length, nos.length);
  s.names = true; s.lines = false; screen.svg();
  assert.deepStrictEqual(d.nums, {}, page + ': no numbers without lines');
}
{
  // TAC draws a line from the player to each missile flying at them.
  const { screen, live } = setup(F5(), one('tgt')), lines = () => screen.svg().split('class="m-in').length - 1;
  assert.strictEqual(lines(), 0);
  live.take({ type: 'map-frame', data: frame({ mw: [{ x: 3000, z: 2000, st: 'ARH' }, { x: -90000, z: 0, st: 'IR' }] }) }, 2);
  assert.strictEqual(lines(), 2);
}
{
  // In the lower part of a split, contacts come before the zoom buttons, which fold into one.
  const { screen } = setup(F5(), two('rwr', 'tgt')), d = screen.parts[1];
  d.s.task = 'AIR'; screen.svg();
  assert.ok(Object.values(d.K).filter(i => i.line !== undefined || i.free).length >= 3);
  press(screen, 'ZOOM', d); press(screen, 'ZOOM +', d);
  assert.ok(d.s.range > 0);
}
for (const [fit, state] of [[F5(), one('tgp')], [F5(), two('tgp', 'map')], [F5(), two('map', 'tgp')]]) {
  // TGP has a button to its settings, in a split too.
  const { screen } = setup(fit, state), d = screen.parts.find(p => p.page === 'tgp');
  press(screen, 'CFG', d);
  assert.ok(d.win, 'TGP CFG is open');
}
{
  // MENU held down goes to the page before, and back again.
  const { screen } = setup(F5(), one('map')), page = () => screen.parts[0].page, hold = () => { screen.svg(); screen.hold(Object.keys(screen.parts[0].K).find(k => screen.parts[0].K[k].t === 'MENU')); };
  hold();
  assert.strictEqual(page(), 'map');
  assert.match(screen.parts[0].msg, /NO PREVIOUS PAGE/);
  screen.open(screen.parts[0], 'rwr');
  hold(); assert.strictEqual(page(), 'map');
  hold(); assert.strictEqual(page(), 'rwr');
}
{
  // Master modes: a mode is applied, made, and given a layout for this screen without losing the others.
  const { screen, live, log } = setup({ t: 8, l: 8, r: 8, b: 8, rk: true }, one('map')), d = screen.parts[0], modes = () => live.get('master-mode-push').data.modes;
  d.openWin('modes');
  press(screen, 'APPLY');
  assert.deepStrictEqual(log.pop(), ['master-mode.load', { index: 1 }]);
  press(screen, 'CHANGE'); press(screen, 'AS IS');
  let [cmd, sent] = log.pop();
  assert.deepStrictEqual([cmd, sent.index, sent.wname, JSON.parse(sent.text)], ['master-mode.save', 1, 'STRIKE', { screens: { TABLET: 'l2', OLD: 'gone' }, hud: 1, tgt: 4, combat: 'ag' }]);
  assert.deepStrictEqual(d.win[0].view().lines.filter(r => r.acts && /layout/.test(r.d)).map(r => r.t), ['LEFT', 'RIGHT', 'COPILOT'], 'COUGAR windows, on other devices too');
  press(screen, 'STRIKE', d);   // the COUGAR layout called Strike
  assert.strictEqual(modes()[0].screens.LEFT, 'l1');
  press(screen, 'BACK');
  d.win[0].s.sel.lv0 = 1;
  press(screen, 'CREATE');
  for (const k of ['s', 'e', 'a', ' ', 'd', 'Enter']) C.type(d.win[0].s, k);
  d.tidy();
  assert.strictEqual(modes()[1].name, 'SEAD', 'the plugin takes no spaces');
  assert.match(check(screen, 'a new mode'), />SEAD</);
}
{
  // Everything the other layouts' SAVE and LOAD popups do, with the frame's buttons.
  const { screen, live, log } = setup({ t: 8, l: 8, r: 8, b: 8, rk: true }, two('map', 'tgp')), d = screen.parts[1], line = () => { screen.svg(); const w = d.win[d.win.length - 1], v = w.view(); return v.lines[w.s.sel['lv' + w.s.lv.length]].t; };
  screen.bring('lyt', 1).want = 'save';
  assert.strictEqual(line(), 'NEW LAYOUT');
  screen.bring('lyt', 1).want = 'load';
  assert.deepStrictEqual([line(), d.win.length], ['STRIKE', 1], 'the same window, at the first layout');
  press(screen, 'KEY', d);
  assert.match(check(screen, 'a layout\'s key'), />KEY FOR STRIKE</);
  assert.strictEqual(line(), 'LAYOUT PRESET 1');
  press(screen, 'KEYBOARD', d);
  live.host.cb({ key: 'G' });
  assert.deepStrictEqual(log.pop(), ['keybind.set-key', { layer: '', bind: 'layout-preset-1', key: 'G', on: true }]);
  press(screen, 'BACK', d);
  assert.strictEqual(line(), 'STRIKE', 'back in LAYOUTS');
  d.win[0].s.sel.lv0 = 2;
  assert.strictEqual(line(), 'SOI');
  press(screen, 'BOTTOM', d); assert.deepStrictEqual(log.pop(), ['include', 1, true]);
  press(screen, 'TOP', d); assert.deepStrictEqual(log.pop(), ['include', 0, false]);
  assert.deepStrictEqual(live.list('soi').excluded, [0]);
  // Over another window, closing it leads back there.
  press(screen, 'CLOSE', d); d.openWin('modes'); press(screen, 'KEY', d);
  assert.strictEqual(line(), 'MASTER MODE 1');
  screen.bring('lyt', 1); press(screen, 'BACK', d); press(screen, 'BACK', d);
  assert.match(check(screen, 'back in MODES'), />MASTER MODES</);
}
{
  // STAT is for a squad's leader, and says so to everyone else.
  const { screen, live, log } = setup(F5(), one('stat'));
  assert.match(screen.svg(), />11%</);
  assert.deepStrictEqual(status(live, 'stat'), ['fuel 11%', 'r']);
  live.lists.squad.state.role = 'member';
  assert.match(check(screen, 'STAT for a member'), /ONLY A SQUAD LEADER/);
  // RWR's list of missiles is the page's own. The button follows what the page reports.
  screen.open(screen.parts[0], 'rwr'); press(screen, 'LIST');
  assert.deepStrictEqual(log.pop(), ['rwr', { action: 'toggle-list' }]);
  const lined = () => { check(screen, 'RWR'); const d = screen.parts[0]; return Object.keys(d.K).filter(k => d.K[k].line !== undefined).map(k => k[0]); };
  assert.ok(lined().includes('r'));
  screen.states.rwr.list = true;
  assert.ok(lined().length > 2 && !/[rb]/.test(lined().join('')), 'no line crosses the list');
}
{
  // AUTO: out at once when an enemy no longer fits, in only after a while, and off when a range is chosen.
  const { screen, live } = setup(F5(), one('tgt')), d = screen.parts[0], s = screen.states.tgt;
  let t = 0;
  screen.now = () => t;
  const base = frame(), own = base.world, some = base.contacts.filter(c => 'vb'.includes(c.c) && c.k !== 'R_SAM');
  const put = (...km) => { t += 100; live.take({ type: 'map-frame', data: frame({ contacts: km.map((v, i) => Object.assign({}, some[i % some.length], { id: 900 + i, x: own.x, z: own.z + v * 1000, tg: 0, st: false })) }) }, 5 + t / 1000); screen.svg(); return /(\d+) (km|nm)</.exec(screen.svg())[1]; };
  s.task = 'STRIKE';
  assert.strictEqual(s.range, 0, 'TAC starts in AUTO');
  assert.strictEqual(put(3, 9), '10');
  assert.strictEqual(put(3, 11), '15', 'out at once');
  assert.strictEqual(put(3, 9.5), '15', 'near the edge of the closer range');
  t += 5000; assert.strictEqual(put(3, 9.5), '15');
  assert.strictEqual(put(3, 7), '15', 'not in at once');
  t += 3100; assert.strictEqual(put(3, 7), '10');
  assert.strictEqual(put(), '10', 'nobody: it stays');
  assert.strictEqual(put(3, 75), '80');
  assert.strictEqual(put(3, 300), '80', 'nobody can be shown that far away');
  t += 3100; assert.strictEqual(put(3, 300), '5');
  // More enemies than buttons: the closest ones count.
  assert.strictEqual(put(...Array(20).fill(4), 70), '5');
  // Zooming goes to whole steps of 2 km, turns AUTO off, and RESET turns it on again.
  const [, rk] = PAGES.tgt.rk(s, d), km = k => { rk.f(k); return s.range / 1000; };
  assert.strictEqual(put(3, 14), '15');
  assert.deepStrictEqual([1, 1, -1, -1].map(km), [14, 12, 14, 16]);
  assert.strictEqual(put(3, 70), '16', 'a chosen range stays');
  for (let i = 0; i < 50; i++) km(1);
  assert.strictEqual(km(1), 2);
  for (let i = 0; i < 50; i++) km(-1);
  assert.strictEqual(km(-1), 80);
  screen.svg(); press(screen, 'RESET');
  assert.strictEqual(put(3, 9), '10');
}
{
  // Text from other players can't become markup.
  const { screen, live } = setup(F5(), one('tgt'));
  live.lists.squad.state.members[0].name = '<img src=x onerror=1>';
  live.slices.targets.items[0].n = '"><script>';
  screen.parts[0].openWin('sqd');
  assert.ok(!screen.svg().includes('<img'));
  screen.parts[0].win = null; screen.parts[0].openWin('sel');
  assert.ok(!/<script/i.test(screen.svg()));
}
{
  // Names can be typed on the computer's keyboard.
  const { screen } = setup(F5(), one('map')), d = screen.parts[0];
  let got = '';
  d.openWin('lyt', { id: 'name', title: 'NAME', v: '', g: null, done: v => { got = v; } });
  const s = d.win[0].s;
  for (const k of ['s', 'e', 'x', 'Backspace', 'a', 'd', 'Enter']) assert.ok(C.type(s, k), k);
  assert.strictEqual(got, 'SEAD');
  // A name that is there already is replaced by the first letter, and kept by DELETE.
  for (const [keys, want] of [[['x', 'Enter'], 'X'], [['Backspace', '2', 'Enter'], 'LAYOUT 2'], [['Enter'], 'LAYOUT 1']]) {
    d.openWin('lyt', { id: 'name', title: 'NAME', v: 'LAYOUT 1', g: null, whole: true, done: v => { got = v; } });
    for (const k of keys) C.type(d.win[d.win.length - 1].s, k);
    d.tidy();
    assert.strictEqual(got, want);
  }
}
assert.ok(Dash);
};

// ── The shape of the glass, and moved labels ──────────────────────────────────────────────
SECTIONS.glass = () => {
  assert.deepStrictEqual([glassOf(600, 600), glassOf(1600, 800), glassOf(500, 1000)], [{ W: 1000, H: 1000 }, { W: 2000, H: 1000 }, { W: 1000, H: 2000 }]);
  const still = cleanFit({ t: 6, l: 4 }), G = glassOf(2, 1);
  assert.deepStrictEqual(still.shift.t, { at: 0, gap: 1 }, 'a profile saved without them');
  assert.deepStrictEqual(cleanFit({ shift: { t: { at: 'x', gap: NaN }, l: 7 } }).shift, cleanFit({}).shift);
  assert.ok(Math.abs(keysOf(still, 't', G)[3].at - keysOf(still, 't', G)[2].at - pitchOf(still, 't', G)) < 0.2);
  // However far they're moved, the labels stay on the glass, in order, and far enough apart to read.
  for (let n = 4; n <= 12; n++) for (const rk of [true, false]) for (const at of [-9, 0, 9]) for (const gap of [0, 1, 9]) for (const sd of 'tl') {
    const f = cleanFit({ [sd]: n, rk, shift: { [sd]: { at, gap } } }), ks = keysOf(f, sd, glassOf(1, 1)).map(k => k.at);
    assert.ok(ks[0] >= 39 && ks[n - 1] <= 961 && pitchOf(f, sd, glassOf(1, 1)) >= 54.9, `${sd}${n} ${at} ${gap}: ${ks}`);
    assert.deepStrictEqual(cleanFit(f), f, 'saving it changes nothing');
  }
  // Moving them doesn't hand a button to the other part of a split.
  const owners = f => { const { screen } = setup(f, two('map', 'rwr')); return ['l0', 'l1', 'l2', 'l3', 'l4'].map(k => screen.parts.indexOf(screen.owner(k))); };
  for (const at of [-9, 9]) assert.deepStrictEqual(owners(cleanFit({ shift: { l: { at } } })), owners(cleanFit({})));
  // The setup's drawing names every button once, and marks the one that is asked for.
  for (const f of FRAMES) {
    const { screen } = setup(copy(f), one('main')), g = screen.sheet({ key: 'b3' });
    assert.ok(!/NaN|undefined/.test(g + screen.sheet({ side: 'l' }) + screen.sheet({ key: 'br+' })));
    for (const sd of 'tlrb') for (let i = 1; i <= 12; i++) assert.strictEqual(g.split(`>${sd.toUpperCase()}${i}<`).length - 1, i <= f[sd] ? 1 : 0);
    assert.ok(/class="a"[^>]*>B4</.test(g));
  }
};

if (!isMainThread) import('../../pages/stat/stat-rows.js').then(m => { StatRows = m; SECTIONS[workerData](); });
else {
  const only = process.argv[2], names = Object.keys(SECTIONS).filter(n => !only || n.includes(only));
  let left = names.length;
  // A worker that fails has already failed the run through its error.
  names.forEach(n => new Worker(__filename, { workerData: n, argv: [] })
    .on('error', e => { console.error(`cougar-screen, ${n}: ${e.stack}`); process.exitCode = 1; })
    .on('exit', code => { if (code) process.exitCode = 1; if (!--left && !process.exitCode) console.log('cougar-screen: all checks passed'); }));
}
