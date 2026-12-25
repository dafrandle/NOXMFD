// Self-check for what the COUGAR layout sends its page frames. Run: `node cougar-frames.test.js`.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { URLS, DRAWN, FEEDS, message } = require('./cougar-frames.js');
const { PAGES } = require('./cougar-pages.js');

// Every page either draws itself on the glass or has a frame, and every frame gets something.
assert.deepStrictEqual([...Object.keys(URLS), ...DRAWN].sort(), Object.keys(PAGES).sort());
assert.deepStrictEqual(Object.keys(FEEDS).sort(), Object.keys(URLS).sort());
for (const url of Object.values(URLS)) {
  const m = /^\/assets\/(.+\.html)/.exec(url);
  if (m) assert.ok(fs.existsSync(path.join(__dirname, '..', '..', m[1])), url);
}

const slices = {
  avn: { type: 'avn', name: 'CI-22', gearDown: true }, loadout: { items: [{ n: 'AGM-68' }] },
  hsd: { type: 'hsd', metric: true, items: [{ id: 1, rd: 1 }], focusedTargetId: 1 }, mapinfo: { x: 5, z: 6, hdg: 90 }, rdr: { type: 'rdr', present: true, range: 74000, cone: 60 },
  rwr: { type: 'rwr', items: [{ n: 'TOR' }, { n: 'A' }] }, 'map-frame': { type: 'map-frame', data: { rwr: [{ id: 7 }, { id: 8 }], lockedTargetIds: [8] } },
  ext_radio: { type: 'ext_radio', data: { on: true } },
};
assert.strictEqual(message('avn', 'avn', slices), slices.avn, 'most messages go through as they came');
const afm = message('afm', 'avn', slices);
assert.strictEqual(afm.type, 'afm'); assert.strictEqual(afm.gearDown, true); assert.strictEqual(afm.loadout[0].n, 'AGM-68');
const hsd = message('hsd', 'hsd', slices);
assert.deepStrictEqual([hsd.ownX, hsd.ownZ, hsd.hdg, hsd.radarRange, hsd.items[0].rd], [5, 6, 90, 74000, 1]);
// The lines from RWR's emitters to the buttons need to know which contact each one is.
assert.deepStrictEqual(message('rwr', 'rwr', slices).items.map(c => [c.n, c.id, c.tg]), [['TOR', 7, false], ['A', 8, true]]);
assert.deepStrictEqual(message('radio', 'ext_radio', slices), { mfd: true, type: 'ext', data: { on: true } });
assert.ok(!message('hsd', 'hsd', {}) && !message('avn', 'avn', {}), 'nothing before the first telemetry');
console.log('cougar-frames: all checks passed');
