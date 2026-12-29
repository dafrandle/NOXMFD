// Self-check for a COUGAR window's half of Master Mode. Run: `node cougar-master.test.js`.
const assert = require('assert');
const { Master } = require('./cougar-master.js');

const kept = {}, store = { getItem: k => kept[k] || null, setItem: (k, v) => { kept[k] = v; } };
const open = (profile, s = store) => { const log = []; return { log, m: new Master({ profile, store: s, send: (cmd, a) => log.push([cmd, a]), load: id => log.push(id) }) }; };
const mode = (stamp, screens, active = 1) => ({ active, stamp, modes: [{ name: 'STRIKE', screens }] });

{
  const { m, log } = open('LEFT');
  m.connected('');
  m.connected('c1');
  assert.deepStrictEqual(log.splice(0), [['screen.name', { cid: 'c1', wname: 'LEFT', group: 'cougar' }]]);
  m.state(mode('5', { LEFT: 'l1', RIGHT: 'l2' }));
  assert.deepStrictEqual(log, [], 'not before its own pages are back');
  m.start();
  assert.deepStrictEqual(log.splice(0), ['l1']);
  m.state(mode('5', { LEFT: 'l9' }));
  assert.deepStrictEqual(log, [], 'an edit loads nothing');
  m.state(mode('6', { LEFT: 'l1' }));
  assert.deepStrictEqual(log.splice(0), ['l1'], 'the same mode pressed again');
  m.state(mode('7', { RIGHT: 'l2' }));
  assert.deepStrictEqual(log, [], 'a mode without this screen');
}
{
  // A reload keeps what was changed since. Another profile in the same window hasn't had the press yet.
  const again = open('LEFT'), other = open('RIGHT');
  for (const x of [again, other]) { x.m.state(mode('7', { LEFT: 'l1', RIGHT: 'l2' })); x.m.start(); }
  assert.deepStrictEqual([again.log, other.log], [[], ['l2']]);
}
{
  const no = () => { throw new Error('blocked'); }, { m, log } = open('Seat 2 LEFT', { getItem: no, setItem: no });
  assert.strictEqual(m.name, 'SEAT2LEFT', 'written the way the plugin writes it');
  m.start(); m.state(mode('1', { SEAT2LEFT: 'l3' })); m.state(mode('1', { SEAT2LEFT: 'l3' }));
  assert.deepStrictEqual(log, ['l3']);
}
console.log('cougar-master: all checks passed');
