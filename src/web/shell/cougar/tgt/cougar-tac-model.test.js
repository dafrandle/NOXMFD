// Self-check for what TAC remembers and how it scores threats. Run: `node cougar-tac-model.test.js`.
const assert = require('assert');
const T = require('./cougar-tac-model.js');

const IFRIT = { id: 1, t: 'KR-67 Ifrit', c: 'a', f: 2, x: 0, z: 8000, h: 180 };
const TRUCK = { id: 2, t: 'HLT Flatbed', c: 'g', k: 'TRUCK', f: 2, x: 3000, z: 0, h: 0 };
const frame = (contacts, o) => Object.assign({ playerId: 5, world: { x: 0, y: 1000, z: 0 }, hdg: 0, contacts, rwr: [], mw: [] }, o);
function run(m, secs, f, from) { for (let t = 0; t <= secs + 1e-6; t += 0.1) m.update(f(t), from + t); return from + secs; }

// Someone who holds a lock becomes a threat; a parked truck doesn't.
{
  const m = T.createModel(), at = run(m, 20, () => frame([IFRIT, TRUCK], { rwr: [{ id: 1, tr: 2 }] }), 0);
  assert.deepStrictEqual(m.threats().map(e => e.id), [1]);
  const settled = m.get(1).m.score;
  run(m, 20, () => frame([IFRIT, TRUCK], { rwr: [{ id: 1, tr: 2 }] }), at + 0.1);
  assert.ok(Math.abs(m.get(1).m.score - settled) < 0.05 * settled, 'the score settles');
  // Dismissed: gone for a while, then earning less than before.
  m.dismiss(1);
  assert.strictEqual(m.threats().length, 0);
  run(m, 20, () => frame([IFRIT], { rwr: [{ id: 1, tr: 2 }] }), 50);
  assert.strictEqual(m.threats().length, 0, 'still dismissed');
  run(m, 60, () => frame([IFRIT], { rwr: [{ id: 1, tr: 2 }] }), 71);
  assert.ok(m.get(1).m.score > 0 && m.get(1).m.score < settled, 'it earns less after a dismissal');
}

// A radar without weapons is no threat, whether or not the table has it, even close by and with a lock.
for (const radar of [{ t: 'Radar Station', c: 'b', k: '' }, { t: 'Watchtower X', c: 'b', k: 'RDR' }, { t: 'HLT Radar Truck', c: 'g', k: 'RDR' }]) {
  const m = T.createModel(), c = Object.assign({ id: 3, f: 2, x: 500, z: 0, h: 0 }, radar);
  run(m, 30, () => frame([c], { rwr: [{ id: 3, tr: 2 }] }), 0);
  assert.deepStrictEqual(m.threats(), [], radar.t);
  assert.ok(!m.get(3).maybe && m.get(3).radar, radar.t);
}
// An unknown air defense with a lock still is.
{
  const m = T.createModel();
  run(m, 30, () => frame([{ id: 3, t: 'Modded SAM', c: 'g', k: 'R_SAM', f: 2, x: 500, z: 0, h: 0 }], { rwr: [{ id: 3, tr: 2 }] }), 0);
  assert.strictEqual(m.threats().length, 1);
}

// The points stop and the threat leaves.
{
  const m = T.createModel();
  run(m, 20, () => frame([IFRIT], { rwr: [{ id: 1, tr: 2 }] }), 0);
  run(m, 40, () => frame([Object.assign({}, IFRIT, { z: 70000 })]), 20.1);
  assert.strictEqual(m.threats().length, 0);
}

// Jammed: enemies the plugin stops sending stay as last seen, and fade as they may have moved. Any other
// time an enemy that is no longer sent is gone.
{
  const m = T.createModel(), moving = t => Object.assign({}, IFRIT, { z: 20000 - 200 * t });
  let at = run(m, 5, t => frame([moving(t)]), 0);
  assert.ok(Math.abs(m.get(1).speed - 200) < 15, 'speed comes from how it moves');
  at = run(m, 10, () => frame([], { pjam: true }), at + 0.1);
  assert.ok(m.jammed() && m.get(1) && m.get(1).lost);
  assert.ok(T.trust(m.get(1)) < 1 && T.trust(m.get(1)) > 0);
  run(m, 60, () => frame([], { pjam: true }), at + 0.1);
  assert.strictEqual(T.trust(m.get(1)), 0);
  m.update(frame([]), 200);
  assert.strictEqual(m.get(1), null);
}
// If positions still arrive while jammed, they are used.
{
  const m = T.createModel();
  run(m, 3, () => frame([IFRIT], { pjam: true }), 0);
  assert.ok(m.jammed() && !m.get(1).lost);
}

// A new aircraft starts clean, and a frame without a world changes nothing.
{
  const m = T.createModel();
  run(m, 20, () => frame([IFRIT], { rwr: [{ id: 1, tr: 2 }] }), 0);
  m.update({ ping: true }, 21);
  assert.strictEqual(m.threats().length, 1);
  m.update(frame([IFRIT], { playerId: 6 }), 22);
  assert.strictEqual(m.threats().length, 0);
}

// Colors change every 20 points up to 100, and each further 100 is a stage of its own.
assert.deepStrictEqual([0, 25, 45, 65, 85, 400].map(T.heat), ['w', 'y', 'a', 'h', 'r', 'r']);
assert.deepStrictEqual([50, 100, 150, 250, 350, 900].map(T.hundreds), [0, 0, 1, 2, 3, 3]);

// Which weapon suits which target.
const kind = c => ({ kind: T.kindOf(c) });
assert.ok(T.canHit({ n: 'IRM-S2' }, kind(IFRIT)) && !T.canHit({ n: 'IRM-S2' }, kind(TRUCK)));
assert.ok(T.canHit({ n: 'AGM-68' }, kind(TRUCK)) && !T.canHit({ n: 'AGM-68' }, kind(IFRIT)));
assert.ok(T.canHit({ n: '30mm Rotary Cannon' }, kind(IFRIT)));
console.log('cougar-tac-model: all checks passed');
