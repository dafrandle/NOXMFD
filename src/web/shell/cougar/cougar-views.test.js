// Self-check for the pages, the split and the saved views of the COUGAR layout. Run:
// `node cougar-views.test.js`.
const assert = require('assert');
const { Views, PINS } = require('./cougar-views.js');

const known = id => ['main', 'map', 'rwr', 'rdr', 'tgt', 'wpn', 'avn'].includes(id);
const views = state => { const v = new Views(known); if (state) v.apply(state); return v; };

// A new window starts on MAIN, in both parts if it's split.
assert.deepStrictEqual(views().show, ['main']);
{ const v = views(); v.toggle(0); assert.deepStrictEqual(v.show, ['main', 'main']); v.open(1, 'rwr'); assert.deepStrictEqual(v.show, ['main', 'rwr']); v.open(0, 'rwr'); assert.deepStrictEqual(v.show, ['rwr', 'main']); }

// Splitting brings back the page that was there, and full view keeps the part that asked for it.
{
  const v = views({ pages: ['tgt'] });
  assert.deepStrictEqual(v.show, ['tgt']);
  v.toggle(0);
  assert.deepStrictEqual(v.show, ['tgt', 'main'], 'a part nobody chose a page for');
  v.open(1, 'wpn');
  v.toggle(1);
  assert.deepStrictEqual(v.show, ['wpn']);
  v.toggle(0);
  assert.deepStrictEqual(v.show, ['tgt', 'wpn']);
  // A page can't be in both parts: opening it in the other one trades them.
  v.open(0, 'wpn');
  assert.deepStrictEqual(v.show, ['wpn', 'tgt']);
  v.swap();
  assert.deepStrictEqual(v.show, ['tgt', 'wpn']);
}

// PIN goes through the saved views, then to the one that isn't saved.
{
  const v = views({ pages: ['map'] });
  assert.match(v.next(), /PRESS TWICE/);
  assert.strictEqual(v.save(), 'SAVED AS VIEW 1');
  assert.match(v.save(), /ALREADY/);
  v.open(0, 'rwr'); assert.strictEqual(v.save(), 'SAVED AS VIEW 2');
  v.open(0, 'tgt');
  assert.strictEqual(v.pinAt(), -1);
  const seen = [];
  for (let i = 0; i < 6; i++) { assert.strictEqual(v.next(), ''); seen.push(v.show[0]); }
  assert.deepStrictEqual(seen, ['map', 'rwr', 'tgt', 'map', 'rwr', 'tgt']);
  assert.match(v.clear(), /NOT SAVED/);
  v.next();
  assert.strictEqual(v.clear(), 'VIEW 1 CLEARED');
  assert.deepStrictEqual(v.show, ['map'], 'clearing leaves the glass as it is');
  for (const p of ['wpn', 'avn']) { v.open(0, p); v.save(); }
  v.open(0, 'rdr');
  assert.strictEqual(v.pins.length, PINS);
  assert.match(v.save(), /3 VIEWS ARE SAVED/);
}

// The page before, for each part.
{
  const v = views({ pages: ['main'] });
  v.open(0, 'map');
  assert.strictEqual(v.before(0), null, 'MAIN is not a page to go back to');
  v.open(0, 'rwr'); v.open(0, 'rwr');
  assert.strictEqual(v.before(0), 'map');
  v.open(0, v.before(0));
  assert.deepStrictEqual([v.show[0], v.before(0)], ['map', 'rwr'], 'back and forth');
  v.toggle(0); v.open(1, 'wpn'); v.open(1, 'avn');
  assert.deepStrictEqual([v.before(0), v.before(1)], ['rwr', 'wpn'], 'each part has its own');
  v.swap();
  assert.deepStrictEqual([v.before(0), v.before(1)], ['wpn', 'rwr']);
  // PIN changes the page too, and a loaded layout starts clean.
  const p = views({ pages: ['map'], views: [{ pages: ['tgt'] }] });
  assert.strictEqual(p.next(), '');
  assert.strictEqual(p.before(0), 'map');
  p.apply({ pages: ['rwr'] });
  assert.strictEqual(p.before(0), null);
}

// Saving and loading.
{
  const v = views({ splitMode: true, splitVariant: 'tw', pages: ['map', 'rwr'], views: [{ splitMode: false, pages: ['tgt'] }, { splitMode: true, splitVariant: 'tw', pages: ['wpn', 'avn'] }] });
  const saved = v.capture();
  assert.deepStrictEqual(saved, { splitMode: true, splitVariant: 'tw', pages: ['map', 'rwr'], views: [{ splitMode: false, pages: ['tgt'] }, { splitMode: true, splitVariant: 'tw', pages: ['wpn', 'avn'] }] });
  assert.deepStrictEqual(views(JSON.parse(JSON.stringify(saved))).capture(), saved);
  // Profiles from before the saved views and the 60/40 split.
  assert.deepStrictEqual(views({ splitMode: true, splitVariant: 'bw', pages: ['map', 'rwr'] }).show, ['rwr', 'map'], 'the larger page goes on top');
  assert.deepStrictEqual(views({ splitMode: true, pages: ['wpt', 'rwr'] }).show, ['main', 'rwr'], 'a page that is a window here');
  assert.strictEqual(views({ pages: ['map'], pinnedLayout: { splitMode: false, pages: ['tgt'] } }).pins.length, 1);
  for (const junk of [null, {}, { pages: [] }, { pages: ['nope'] }, { pages: 'map' }, { splitMode: true, pages: ['rwr'] }, { pages: ['map'], views: [null, 5, { pages: ['nope'] }] }]) {
    const w = views(junk);
    assert.ok(w.show.length && w.show.every(known) && w.show[0] !== undefined, JSON.stringify(junk));
    assert.deepStrictEqual(w.pins, []);
  }
}
console.log('cougar-views: all checks passed');
