// The line under each name in the COUGAR menu (docs/cougar-mfd.md, The menu): what the page would say
// first, as [text, color], or nothing. A group's button repeats the most urgent line of what's in it.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const M = node ? require('./cougar-menu.js') : root.CougarMenu;
  const C = node ? require('./cougar-dialogues.js') : root.CougarDialogues;
  const low = t => String(t || '').toLowerCase();
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const URGENT = { r: 2, a: 1 };

  const LINES = {
    rwr: v => { const n = v.get('rwr').items || [], hot = n.filter(c => c.tr === 2).length; return (v.get('mw').items || []).length ? ['missile', 'r'] : hot ? ['locked on', 'r'] : [n.length ? many(n.length, 'emitter') : 'quiet']; },
    rdr: v => [v.switchOn('radar') ? 'on' : 'off'],
    tgp: v => [v.get('tgp').active ? v.get('tgp').manual ? 'manual' : 'on target' : 'no target'],
    tgt: v => { const bad = v.tac.threats().length; return bad ? [many(bad, 'threat'), 'r'] : [v.tac.list().filter(e => e.locked).length + ' locked']; },
    wpn: v => { const w = v.loadout().find(x => x.n === v.get('loadout').selWeapon); return v.get('loadout').masterArmsOn === false ? ['safe'] : !w ? ['none'] : w.f > 0 && !w.a ? ['none left', 'r'] : [low(w.n).split(' ')[0] + (w.f > 0 ? ' ' + w.a : '')]; },
    rtd: v => { const r = v.nav && v.nav.getActiveRoute(); return [r ? low(r.name) : 'no route']; },
    map: v => { const r = v.nav && v.nav.getActiveRoute(); return r ? ['point ' + (r.nextIndex + 1)] : null; },
    spd: v => { const d = v.nav ? v.nav.load() : {}, p = (d.steerPoints || []).find(x => x.id === d.activeSteerPointId); return p ? [low(p.name) || 'on'] : null; },
    fuel: v => { const f = v.get('avn').fuel; return f >= 0 ? [Math.round(f * 100) + '%', f < 0.2 ? 'a' : 'n'] : null; },
    avn: v => [v.switchOn('eng') ? 'on' : 'off'],
    hsi: v => { const h = v.get('mapinfo').hdg; return typeof h === 'number' ? [String(Math.round(h) % 360).padStart(3, '0') + '°'] : null; },
    afm: v => { const n = (v.get('avn').failures || []).length; return n ? [many(n, 'fault'), 'a'] : ['no faults']; },
    obj: v => { const n = (v.get('obj').items || []).filter(o => o.s !== 2).length; return n ? [n + ' active'] : null; },
    wpt: v => { const n = v.nav ? (v.nav.load().routes || []).length : 0; return [many(n, 'route')]; },
    sel: v => [many((v.get('targets').items || []).length, 'target')],
    inbox: v => { const n = C.waitingFor(v).length; return n ? [n + ' waiting', 'a'] : ['empty']; },
    sqd: v => { const s = (v.list('squad') || {}).state || {}; return [s.role === 'leader' ? 'leading' : s.role === 'member' ? 'member' : 'not in one']; },
    stat: v => {
      const s = (v.list('squad') || {}).state;
      if (!s || s.role !== 'leader' || !v.stat) return ['leader only'];
      const least = v.stat.buildRows(s, v.list('stat')).filter(r => r.fuel !== null).sort((a, b) => a.fuel - b.fuel)[0];
      return least ? ['fuel ' + least.fuel + '%', { low: 'r', warn: 'a' }[v.stat.fuelClass(least.fuel)] || 'n'] : ['nobody flying'];
    },
    modes: v => { const d = v.get('master-mode-push').data || {}, on = d.active && d.modes[d.active - 1]; return [on ? low(on.name) : 'none in use']; },
    ext: v => { const n = (v.list('ext') || []).length; return n ? [many(n, 'page')] : ['none']; },
    lyt: v => [low(v.host && v.host.profile())],
  };
  const FIRST = { sens: 'rwr', tac: 'tgt', nav: 'rtd', flt: 'afm', miss: 'obj', sq: 'inbox', plan: 'wpt' };
  // These two hold other groups, and only the inbox can be waiting in them.
  const HOLDS = { tools: 'setup, squad', more: 'mission, tools' };

  function status(live, id) {
    if (LINES[id]) return LINES[id](live) || [];
    const g = M.GROUPS[id];
    if (!g) return [];
    if (HOLDS[id]) { const n = C.waitingFor(live).length; return n ? ['inbox ' + n, 'a'] : [HOLDS[id]]; }
    const all = g[2].map(x => LINES[x] ? LINES[x](live) : null).filter(Boolean);
    const top = all.reduce((a, b) => (URGENT[b[1]] || 0) > (URGENT[a[1]] || 0) ? b : a, ['']);
    return URGENT[top[1]] ? top : FIRST[id] && LINES[FIRST[id]](live) || [];
  }

  const api = { status };
  if (node) module.exports = api; else root.CougarStatus = api;
})(typeof self !== 'undefined' ? self : this);
