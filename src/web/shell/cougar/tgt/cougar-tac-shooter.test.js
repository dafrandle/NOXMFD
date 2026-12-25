// Self-check for guessing who fired a missile (cougar-tac-shooter.js). Run: `node cougar-tac-shooter.test.js`.
const assert = require('assert');
const S = require('./cougar-tac-shooter.js');

// The player is at 0,0. Enemies are to the north, so a missile flies south: heading 180.
const own = { x: 0, z: 0 };
const ifrit = { id: 1, t: 'KR-67 Ifrit', c: 'a', f: 2, x: 0, z: 15000 };       // AAM-29 Scythe, IRM-S2
const medusa = { id: 2, t: 'EW-25 Medusa', c: 'a', f: 2, x: 9000, z: 9000 };   // MMR-S3
const truck = { id: 3, t: 'HLT Flatbed', c: 'g', f: 2, x: 0, z: 12000 };
const msl = (o) => Object.assign({ x: 0, z: 11000, h: 180, weapon: 'AAM-29 Scythe', seeker: 'ARH' }, o);
const locked = (e) => Object.assign({ tier: 2 }, e);

// On the line back, with the right missile and a lock: named. The truck in between can't have fired.
assert.strictEqual(S.pick(msl(), [locked(ifrit), medusa, truck], own), 1);
assert.strictEqual(S.fit(msl(), truck, own), 0);
// Nobody fits: the only enemy is well off the line, or beyond the missile's maximum range, or there's none.
assert.strictEqual(S.pick(msl({ h: 90 }), [locked(ifrit)], own), null);
assert.strictEqual(S.pick(msl({ z: 45000 }), [locked(Object.assign({}, ifrit, { z: 46000 }))], own), null);
assert.strictEqual(S.pick(msl(), [], own), null);
// Two that fit about equally: nobody is named. At the launch, the one right beside the missile is.
const wing = Object.assign({}, ifrit, { id: 4, x: 500 });
assert.strictEqual(S.pick(msl(), [locked(ifrit), locked(wing)], own), null);
assert.strictEqual(S.pick(msl({ z: 14900 }), [locked(ifrit), locked(Object.assign({}, wing, { x: 1500 }))], own), 1);
// A lock counts for a radar-guided missile, and not for a heat-seeking one.
assert.ok(S.fit(msl(), locked(ifrit), own) > S.fit(msl(), ifrit, own));
const ir = msl({ weapon: 'IRM-S2', seeker: 'IR' }), close = Object.assign({}, ifrit, { z: 9000 });
assert.strictEqual(S.fit(Object.assign(ir, { z: 7000 }), locked(close), own), S.fit(ir, close, own));
// An aircraft may carry something unusual, a vehicle can't. A mod isn't ruled out either.
const at = msl({ z: 14900, weapon: 'MMR-S3', seeker: 'IR' });
assert.ok(S.fit(at, Object.assign({}, ifrit, { z: 14900 }), own) > 0);
assert.strictEqual(S.fit(at, { id: 5, t: 'AFV6 AA', c: 'g', x: 0, z: 14900 }, own), 0);
assert.ok(S.fit(at, { id: 6, t: 'Some Mod', c: 'a', x: 0, z: 14900 }, own) > 0);

// The tracker, on frames as the plugin sends them.
const contact = (o) => Object.assign({ id: 90, t: 'AAM-29 Scythe', c: 'm', f: 2, x: 0, z: 14900, h: 180 }, o);
const frame = (o) => Object.assign({ world: own, contacts: [ifrit, medusa, truck], rwr: [{ id: 1, tr: 2 }], mw: [] }, o);
let t = S.createTracker();
assert.deepStrictEqual(t.update(frame({ contacts: [ifrit, medusa, contact()] }), 0), []);   // seen, but no warning yet
// The warning comes much later, beside somebody else. The answer is the one from the launch.
t.update(frame({ contacts: [contact({ z: 9000 })] }), 4);
const passer = Object.assign({}, medusa, { x: 0, z: 5000 });
let r = t.update(frame({ contacts: [ifrit, passer, contact({ z: 4600 })], mw: [{ x: 0, z: 4500, h: 180, st: 'ARH' }] }), 8);
assert.deepStrictEqual(r, [{ key: 90, x: 0, z: 4500, h: 180, weapon: 'AAM-29 Scythe', seeker: 'ARH', by: 1, from: 'guess' }]);
// The plugin's answer wins, by id. Without a shooter in it, the guess stays.
r = t.update(frame({ contacts: [contact({ z: 4500 })], mw: [{ x: 0, z: 4400, h: 180, st: 'ARH' }] }), 8.1, [{ id: 90, x: 0, z: 4400, by: 2 }]);
assert.deepStrictEqual([r[0].by, r[0].from], [2, 'plugin']);
r = t.update(frame({ contacts: [contact({ z: 4400 })], mw: [{ x: 0, z: 4300, h: 180, st: 'ARH' }] }), 8.2, [{ id: 90, x: 0, z: 4300, by: null }]);
assert.deepStrictEqual([r[0].by, r[0].from], [1, 'guess']);

// Jammed: no contacts at all. The last known enemies and the guidance still give an answer, and it holds.
t = S.createTracker();
t.update(frame(), 0);
const jam = (z) => ({ world: own, pjam: true, contacts: [], rwr: [{ id: 1, tr: 2 }], mw: [{ x: 0, z: z, h: 180, st: 'ARH' }] });
r = t.update(jam(13500), 1);
assert.deepStrictEqual([r[0].by, r[0].from, r[0].weapon], [1, 'guess', '']);
const key = r[0].key;
r = t.update(jam(13400), 1.1);
assert.strictEqual(r[0].key, key);
// Two missiles side by side stay two, and a missile that's gone is forgotten.
r = t.update(Object.assign(jam(13300), { mw: [{ x: 0, z: 13300, h: 180, st: 'ARH' }, { x: 50, z: 13300, h: 180, st: 'ARH' }] }), 1.2);
assert.notStrictEqual(r[0].key, r[1].key);
r = t.update(jam(13300), 9);
t.update(Object.assign(jam(0), { mw: [] }), 20);
assert.notStrictEqual(t.update(jam(13300), 20.1)[0].key, key);
// Frames with fields missing don't throw.
assert.deepStrictEqual(S.createTracker().update({}, 0), []);

console.log('cougar-tac-shooter: all checks passed');
