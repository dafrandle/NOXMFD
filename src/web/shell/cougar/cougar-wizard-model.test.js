// Self-check for the Cougar binding wizard's steps (cougar-wizard-model.js). Run: `node cougar-wizard-model.test.js`.
const assert = require('assert');
const W = require('./cougar-wizard-model.js');

// Clockwise round the frame then the rockers, no repeats.
const ORDER = W.orderFor({ t: 5, l: 5, r: 5, b: 5, rk: true });
assert.strictEqual(ORDER.length, 28);
assert.strictEqual(new Set(ORDER).size, 28);
// Other frames: as many as each side has, and no rockers when there are none.
assert.deepStrictEqual(W.orderFor({ t: 6, l: 4, r: 4, b: 4, rk: false }), ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'R1', 'R2', 'R3', 'R4', 'B4', 'B3', 'B2', 'B1', 'L4', 'L3', 'L2', 'L1']);
assert.strictEqual(W.orderFor({ t: 12, l: 12, r: 12, b: 12, rk: true }).length, 56);
assert.deepStrictEqual(ORDER.slice(0, 6), ['T1', 'T2', 'T3', 'T4', 'T5', 'R1']);
assert.deepStrictEqual(ORDER.slice(10, 11), ['B5']);
assert.deepStrictEqual(ORDER.slice(20), ['tl-', 'tl+', 'tr-', 'tr+', 'bl-', 'bl+', 'br-', 'br+']);
assert.ok(W.isRocker('br+') && !W.isRocker('B1') && !W.isRocker('t1-'));

const m = W.createModel();
m.start(ORDER);
assert.strictEqual(m.current(), 'T1');

// Bind, skip, then undo both and redo.
m.bound(null, 0);                         // T1 -> 0
assert.strictEqual(m.current(), 'T2');
assert.ok(m.skip({}));                    // face key: may skip
assert.strictEqual(m.current(), 'T3');
let e = m.back();
assert.deepStrictEqual(e, { input: 'T2', skipped: true });
assert.strictEqual(m.current(), 'T2');
e = m.back();
assert.deepStrictEqual(e, { input: 'T1', prev: null, next: 0, skipped: false });   // caller restores prev (none)
assert.strictEqual(m.current(), 'T1');
assert.ok(!m.canBack() && m.canRedo());
e = m.redo();
assert.strictEqual(e.next, 0);
assert.strictEqual(m.current(), 'T2');
// A new step after an undo drops what could be redone.
m.bound(7, 1);
assert.ok(!m.canRedo());
assert.strictEqual(m.current(), 'T3');

// Rockers: no skipping an unbound half; an already-bound one can be kept.
for (let i = m.step(); i < 20; i++) m.skip({});
assert.strictEqual(m.current(), 'tl-');
assert.ok(!m.canSkip({}));
assert.ok(!m.skip({}));
assert.strictEqual(m.current(), 'tl-');
assert.ok(m.canSkip({ 'tl-': 20 }));
assert.ok(m.skip({ 'tl-': 20 }));
assert.strictEqual(m.current(), 'tl+');

// Done once every input is visited.
for (const input of ORDER.slice(m.step())) { assert.strictEqual(m.current(), input); m.bound(null, 30); }
assert.strictEqual(m.current(), null);
assert.ok(!m.canSkip({}));
m.bound(null, 1);                         // ignored once done
assert.strictEqual(m.current(), null);
assert.strictEqual(m.back().input, 'br+');   // and BACK still reaches the last step

// start() resets.
m.start(ORDER);
assert.strictEqual(m.current(), 'T1');
assert.ok(!m.canBack() && !m.canRedo());

console.log('cougar-wizard-model: all checks passed');
