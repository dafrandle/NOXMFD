// Self-check for the profiles of the COUGAR layout. Run: `node cougar-profile.test.js`.
const assert = require('assert');
const P = require('./cougar-profile.js');

function store(full) {
  const m = new Map();
  return { getItem: k => m.has(k) ? m.get(k) : null, setItem(k, v) { if (full) throw new Error('full'); m.set(k, v); }, removeItem: k => m.delete(k) };
}

// The plugin accepts only this form (CougarBindStore.CleanName).
assert.strictEqual(P.name('  left mfd '), 'LEFT MFD');
assert.strictEqual(P.name('a/b<c>'), 'ABC');
assert.strictEqual(P.name('x'.repeat(40)).length, 24);
assert.strictEqual(P.name(null), '');

const s = store();
P.add(s, 'LEFT'); P.add(s, 'RIGHT'); P.add(s, 'LEFT');
assert.deepStrictEqual(P.list(s), ['LEFT', 'RIGHT']);
P.save(s, 'LEFT', { pages: ['map'] });
assert.deepStrictEqual(P.load(s, 'LEFT'), { pages: ['map'] });
P.remove(s, 'LEFT');
assert.deepStrictEqual(P.list(s), ['RIGHT']);
assert.strictEqual(P.load(s, 'LEFT'), null);

// Damaged or blocked storage must not stop the window.
const bad = store();
bad.setItem('cougar-profiles', '{oops');
bad.setItem('cougar-profile:LEFT', 'oops');
assert.deepStrictEqual(P.list(bad), []);
assert.strictEqual(P.load(bad, 'LEFT'), null);
P.save(store(true), 'LEFT', {});

// Brightness never reaches black.
let v = 1;
for (let i = 0; i < 30; i++) v = P.stepDisplay('brightness', v, -1);
assert.strictEqual(v, 0.2);
assert.strictEqual(P.stepDisplay('contrast', undefined, 1), 1.1);
// Profiles saved before TGP had its own start at no change.
assert.strictEqual(P.stepDisplay('tgpBrightness', undefined, 0), 1);
console.log('cougar-profile: all checks passed');
