// Self-check for the Cougar TAC data (cougar-tac-data.js). Run: `node cougar-tac-data.test.js`.
const assert = require('assert');
const D = require('./cougar-tac-data.js');

const ifrit = { id: 7, t: 'KR-67 Ifrit' };
const none = Object.fromEntries(Object.keys(D.FIELDS).map((k) => [k, null]));

// Today's frame has no tac block: nothing is known, and nothing throws.
for (const frame of [null, undefined, {}, { tac: null }, { tac: {} }, { tac: { c: 'x', m: 5 } }, { tac: { c: [null], m: [null] } }]) {
  const d = D.read(frame);
  assert.deepStrictEqual(d.contact(ifrit), none);
  assert.deepStrictEqual(d.missiles, []);
}

// The exact form CougarTacWire.Json writes. 0 and false are answers, not gaps.
const sent = JSON.parse('{"tac":{"c":[{"id":7,"msl":["MMR-S3"],"gun":false,"radar":true,"sight":3500.0,"clear":false,"spd":300.5,"cls":-20.0,"alt":4000.0,"seen":0.0,"jam":true}],"m":[{"id":90,"x":1.5,"z":-2.0,"by":7,"n":"MMR-S3"},{"id":91,"x":0.0,"z":0.0}]}}');
const d = D.read(sent);
assert.deepStrictEqual(d.contact(ifrit), { missiles: ['MMR-S3'], gun: false, radar: true, sight: 3500, clear: false, speed: 300.5, closing: -20, alt: 4000, seen: 0, jamming: true });
assert.deepStrictEqual(d.contact({ id: 8, t: 'KR-67 Ifrit' }), none);
assert.deepStrictEqual(d.missiles, [
  { id: 90, x: 1.5, z: -2, by: 7, weapon: 'MMR-S3' },
  { id: 91, x: 0, z: 0, by: null, weapon: null },
]);

// The table never leaks into the plugin's answer: null has to mean NO DATA, or TAC couldn't tell.
assert.deepStrictEqual(D.read({}).contact(ifrit), none);

// A value of the wrong kind counts as no data.
assert.deepStrictEqual(D.read({ tac: { c: [{ id: 7, msl: 'MMR-S3', sight: '6600', gun: 1, spd: null }] } }).contact(ifrit), none);

// The table: well formed, and only own keys count.
assert.ok(Object.keys(D.TYPES).length > 70);
for (const [name, [weapon, range, gun, others]] of Object.entries(D.TYPES)) {
  for (const m of others || []) assert.ok(D.MISSILES[m] && D.MISSILES[m][0] <= range, name + ' ' + m);
  if (D.MISSILES[weapon]) assert.strictEqual(D.MISSILES[weapon][0], range, name);
  assert.ok(typeof gun === 'boolean' && Number.isInteger(range) && (weapon === null) === (range === 0), name);
}
assert.deepStrictEqual(D.typical('KR-67 Ifrit'), { weapon: 'AAM-29 Scythe', maxRange: 35000, gun: true, missiles: ['AAM-29 Scythe', 'IRM-S2'] });
assert.deepStrictEqual(D.typical('AeroSentry SPAAG').missiles, []);   // its weapon is a gun
assert.strictEqual(D.typical('toString'), null);

// Flight times: at the table's points, between them, with closing speed, and out of reach.
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.05, a + ' is not ' + b);
for (const [name, [, , flown]] of Object.entries(D.MISSILES)) {
  if (!flown) continue;
  assert.strictEqual(flown.length, D.FLIGHT.length, name);
  flown.forEach((d, i) => { assert.ok(i === 0 || d > flown[i - 1], name); near(D.flightTime(name, d, 0), D.FLIGHT[i]); });
}
near(D.flightTime('AAM-29 Scythe', 19250, 0), 25);
near(D.flightTime('AAM-29 Scythe', 15700 + 250 * 20, 250), 20);
near(D.flightTime('AAM-29 Scythe', 15700 - 250 * 20, -250), 20);
assert.strictEqual(D.flightTime('AAM-29 Scythe', 0, 0), 0);
assert.strictEqual(D.flightTime('AAM-29 Scythe', 38000, 0), null);
assert.strictEqual(D.flightTime('IRM-S1', 5000, -400), null);            // you outrun it
assert.strictEqual(D.flightTime('AIR-2 Genie', 100, 0), null);           // no flight data
assert.strictEqual(D.flightTime('Some Missile', 100, 0), null);
// Every type's missiles have flight data.
for (const name of Object.keys(D.TYPES)) for (const m of D.typical(name).missiles) assert.ok(D.MISSILES[m][2], name + ' ' + m);

// The weapon part of the score.
assert.deepStrictEqual(D.read({ tac: { c: [{ id: 7, msl: [5] }] } }).contact(ifrit), none);
const w = (known, name, distance, closing) => {
  const r = D.weaponPoints(Object.assign({}, none, known), name, distance, closing);
  assert.strictEqual(r.inRange, r.points === D.POINTS.inRange);
  return Math.round(r.points * 100) / 100;
};
const { inRange, unarmed } = D.POINTS;
// All the points up to EVADE seconds, a quarter at twice that, nothing beyond the maximum range.
assert.strictEqual(w({}, 'KR-67 Ifrit', 6000, 0), inRange);
assert.strictEqual(w({}, 'KR-67 Ifrit', 15700, 0), inRange);
assert.ok(w({}, 'KR-67 Ifrit', 16400, 0) < inRange);
assert.strictEqual(w({}, 'KR-67 Ifrit', 28600, 0), inRange / 4);
assert.ok(w({}, 'KR-67 Ifrit', 34900, 250) > 0);
assert.strictEqual(w({}, 'KR-67 Ifrit', 35100, 250), 0);
// Closing speed: 250 m/s for 20 s is 5 km, either way.
assert.strictEqual(w({}, 'KR-67 Ifrit', 20700, 250), inRange);
assert.strictEqual(w({}, 'KR-67 Ifrit', 10700, -250), inRange);
assert.ok(w({}, 'KR-67 Ifrit', 11400, -250) < inRange);
// The points never go up with distance.
for (const name of Object.keys(D.TYPES)) for (const c of [-300, 0, 300]) {
  let last = Infinity;
  for (let d = 0; d < 60000; d += 250) { const v = w({}, name, d, c); assert.ok(v <= last, name + ' ' + d); last = v; }
}
// Guns: their range, plus closing speed for GUN_REACT seconds. An air defense gun has its own range.
assert.strictEqual(w({}, 'Pillbox', D.GUN_RANGE, 0), inRange);
assert.strictEqual(w({}, 'Pillbox', D.GUN_RANGE + 1, 0), 0);
assert.strictEqual(w({}, 'Pillbox', D.GUN_RANGE + 1000, 200), inRange);
assert.strictEqual(w({}, 'Pillbox', 0, -900), 0);
assert.strictEqual(w({}, 'AeroSentry SPAAG', 4000, 0), inRange);
assert.strictEqual(w({}, 'AeroSentry SPAAG', 4001, 0), 0);
// No weapon at all: the deduction. Not in the table: nothing.
assert.strictEqual(w({}, 'C-75 Mercator', 100, 0), unarmed);
assert.strictEqual(w({}, 'Some Mod', 100, 0), 0);
// The plugin's answer about the gun wins over the table.
assert.strictEqual(w({ gun: true }, 'Some Mod', 100, 0), inRange);
assert.strictEqual(w({ gun: false }, 'Some Mod', 100, 0), 0);
assert.strictEqual(w({ gun: false }, 'Pillbox', 100, 0), unarmed);
assert.strictEqual(w({ gun: true }, 'C-75 Mercator', 100, 0), inRange);
// So does its answer about the missiles, which is what makes a modded type work.
assert.strictEqual(w({ missiles: ['MMR-S3'] }, 'Some Mod', 9000, 0), inRange);
assert.strictEqual(w({ missiles: [], gun: false }, 'Some Mod', 9000, 0), unarmed);
assert.strictEqual(w({ missiles: [] }, 'Some Mod', 9000, 0), 0);                          // the gun is still unknown
assert.strictEqual(w({ missiles: ['Modded Missile'], gun: false }, 'Some Mod', 9000, 0), 0);   // no flight data
assert.strictEqual(w({ missiles: ['IRM-S1'] }, 'KR-67 Ifrit', 9000, 0), 0);

// Facing away: more than 90 degrees off, aircraft only, never for a stale contact. Heading 0 is north (+z).
const me = { x: 0, z: 0 }, plane = (x, z, h, more) => Object.assign({ c: 'a', x, z, h }, more);
assert.strictEqual(D.facingAway(plane(0, 5000, 180), me), false);       // north of you, flying south
assert.strictEqual(D.facingAway(plane(0, 5000, 0), me), true);
assert.strictEqual(D.facingAway(plane(0, 5000, 265), me), false);
assert.strictEqual(D.facingAway(plane(0, 5000, 275), me), true);
assert.strictEqual(D.facingAway(plane(5000, 0, 270), me), false);       // east of you, flying west
assert.strictEqual(D.facingAway(plane(5000, 0, 90), me), true);
assert.strictEqual(D.facingAway(plane(-3000, -3000, 45), me), false);
assert.strictEqual(D.facingAway(plane(-3000, -3000, -135), me), true);
assert.strictEqual(D.facingAway(plane(0, 5000, 0, { st: 1 }), me), false);
assert.strictEqual(D.facingAway(plane(0, 5000, 0, { c: 'g' }), me), false);
assert.strictEqual(D.facingAway(plane(0, 5000, undefined), me), false);
// Its missiles earn nothing then, and it isn't called unarmed. A gun still counts.
const back = D.weaponPoints(none, 'KR-67 Ifrit', 8000, -250, true);
assert.deepStrictEqual(back, { points: 0, time: null, inRange: false });
assert.strictEqual(D.weaponPoints(none, 'EW-25 Medusa', 8000, 0, true).points, 0);
assert.strictEqual(D.weaponPoints(none, 'KR-67 Ifrit', 1000, 0, true).points, inRange);

console.log('cougar-tac-data: all checks passed');
