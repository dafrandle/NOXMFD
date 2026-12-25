// The dialogues of the COUGAR layout (docs/cougar-mfd.md, Dialogues): what each asks and what its
// buttons do. cougar-windows.js draws them and describes the format. This file has the parts they share,
// and the dialogues for navigation, targets and the squad. cougar-setup.js adds the settings.
//
// P[id](s, m): `s` is what the dialogue remembers, `m` its window. NEEDS[id] lists what to read from the
// game when it opens (cougar-live.js LISTS).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./cougar-draw.js') : root.CougarDraw;
  const R = node ? require('../../pages/wpt/wpt-route.js') : root.WptRoute;
  const { lim } = D;
  const P = {}, INIT = {}, NEEDS = {};

  // ── Shared parts ────────────────────────────────────────────────────────────────────────
  const top = s => s.lv[s.lv.length - 1];
  const upper = t => String(t == null ? '' : t).toUpperCase();
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const ten = a => ({ L: a.slice(0, 5), R: a.slice(5, 10) });
  // One button for each value of a setting.
  const choices = (now, list, set) => list.map(v => { const [val, t, s] = Array.isArray(v) ? v : [v, String(v)]; return { t, s, cur: now === val, go: () => set(val) }; });
  const onOff = (now, set) => choices(now, [[true, 'ON'], [false, 'OFF']], set);
  const step = (c, now, lo, hi, by, set) => ({ c, a: '−', b: '+', f: k => set(lim(+(now + k * by).toFixed(2), lo, hi)) });
  const cycle = (c, now, list, set) => ({ c, a: '◀', b: '▶', f: k => set(list[(list.indexOf(now) + k + list.length) % list.length]) });
  const picked = (s, n) => lim(s.sel['lv' + s.lv.length] ?? 0, 0, Math.max(0, n - 1));
  const reading = title => ({ title, mid: [{ t: 'READING FROM THE GAME', z: 'mid' }] });

  // Two presses for each character: a group, then the character. A keyboard also works (type below).
  const KEYSETS = ['ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQR', 'STU', 'VWX', 'YZ-', '0123456789'];
  const NAME_MAX = 24;
  // The name a dialogue starts with counts as selected: the first character replaces it, and SPACE or
  // DELETE keeps it to change it.
  function put(l, c) {
    if (l.whole && c !== ' ') l.v = '';
    l.whole = false;
    if (l.v.length < NAME_MAX) l.v += c;
    l.g = null;
  }
  const cut = l => { l.whole = false; l.v = l.v.slice(0, -1); };
  function nameLevel(s, m, l) {
    const items = l.g == null ? KEYSETS.map((k, i) => ({ t: k.length > 5 ? '0–9' : k.split('').join(' '), go: () => { l.g = i; } }))
      : KEYSETS[l.g].split('').map(c => ({ t: c, go: () => put(l, c) }));
    return Object.assign({
      title: l.title, k: 'name', mid: [{ t: l.v, z: 'big' }, { t: l.g == null ? 'Pick a group, or type' : 'Pick a character' }],
      cmds: [{ t: 'SPACE', go: () => put(l, ' ') }, { t: 'DELETE', k: 'DEL', go: () => cut(l) }, { t: 'SAVE', dis: l.v.trim() ? '' : 'THE NAME IS EMPTY', go: () => finish(s, l) }],
      back: () => { if (l.g != null) l.g = null; else s.lv.pop(); },
    }, ten(items));
  }
  function finish(s, l) { if (l.v.trim()) { s.lv.pop(); l.done(l.v.trim()); } }
  const rename = (m, title, v, done) => m.open(m.page, { id: 'name', title, v: upper(v).slice(0, NAME_MAX), g: null, whole: true, done });
  // A key on the computer's own keyboard, while a name is being typed. True when it was used.
  function type(s, key) {
    const l = top(s);
    if (!l || l.id !== 'name') return false;
    if (key === 'Backspace') cut(l);
    else if (key === 'Enter') finish(s, l);
    else if (key === 'Escape') s.lv.pop();
    else if (/^[ -~]$/.test(key)) put(l, key.toUpperCase()); else return false;
    return true;
  }

  // A grid reference such as Kg53, a character at a time. `rows` moves the ten letters that fit.
  function gridLevel(s, m, l) {
    const g = m.live.grid, at = m.live.get('mapinfo'), meta = at.w ? at : null, span = g && g.gridEntryRange(meta);
    if (!span) return { title: l.title, mid: [{ t: 'THERE IS NO MAP YET', z: 'mid' }], back: () => s.lv.pop() };
    const seq = (a, b, f) => Array.from({ length: b - a + 1 }, (_, i) => f(a + i)), n = l.v.length;
    const all = [seq(span.z[0], span.z[1], i => String.fromCharCode(65 + i)), 'abcdefghij'.split(''), seq(span.x[0], Math.min(9, span.x[1]), String), '0123456789'.split('')][n];
    l.off = lim(l.off, 0, Math.max(0, all.length - 10));
    const put = c => {
      const v = l.v + c;
      if (v.length < 4) { l.v = v; l.off = 0; return; }
      const w = g.gridToWorld(v, meta);
      if (!w) { m.say(v + ' IS OUTSIDE THE MAP'); return; }
      s.lv.pop();
      l.done(w, v);
    };
    return Object.assign({
      title: l.title, k: 'ref', mid: [{ t: l.v.padEnd(4, '_').split('').join(' '), z: 'big' }, { t: ['Large square, down the side', 'Small square, down the side', 'Large square, across', 'Small square, across'][n] }],
      tr: all.length > 10 ? { c: 'ROWS', a: '▲', b: '▼', f: k => { l.off = lim(l.off + k * 5, 0, all.length - 10); } } : null,
      back: () => { if (n) l.v = l.v.slice(0, -1); else s.lv.pop(); },
    }, ten(all.slice(l.off, l.off + 10).map(c => ({ t: c, go: () => put(c) }))));
  }

  // The five saved filters of HUD and SEL. `list` is the live list, `cmd` the prefix of its commands.
  function presets(s, m, what, list, cmd) {
    const data = m.live.list(list);
    if (!data) return reading(what + ' PRESETS');
    const all = data.presets, i = picked(s, all.length), p = all[i], name = upper(p.name) || 'PRESET ' + p.index;
    const send = (op, args, t) => () => { m.live.edit(list, `${cmd}.${op}`, Object.assign({ index: p.index }, args)); m.say(t); };
    return {
      title: what + ' PRESETS', lines: all.map(q => ({ t: q.hasData ? upper(q.name) || 'PRESET ' + q.index : 'EMPTY', d: 'preset ' + q.index, lamp: q.index === data.current, dim: !q.hasData })),
      acts: p.hasData ? [{ t: 'LOAD', go: send('load', {}, name + ' LOADED') }, { t: 'SAVE OVER', hold: true, go: send('save', { wname: p.name || name }, name + ' UPDATED') },
        { t: 'RENAME', fold: true, s: 'and save', go: () => rename(m, 'NAME THIS PRESET', name, v => send('save', { wname: v }, 'SAVED AS ' + v)()) }, null, { t: 'CLEAR', hold: true, go: send('delete', {}, name + ' CLEARED') }]
        : [{ t: 'SAVE HERE', go: send('save', { wname: name }, 'SAVED AS ' + name) }],
    };
  }

  const kit = { P, INIT, NEEDS, top, upper, count, ten, choices, onOff, step, cycle, picked, reading, nameLevel, rename, presets };

  // ── Map and routes ──────────────────────────────────────────────────────────────────────
  // MAP is a dashboard; this is only its grid entry.
  P.map = (s, m) => {
    const l = top(s) || (s.lv.push({ id: 'ref', v: '', off: 0 }), top(s));
    l.title = 'AIM THE TGP AT A GRID';
    l.done = (w, v) => { m.live.send('tgp.slew', { wx: w.x, wz: w.z }); m.say('TGP AIMED AT ' + v); };
    return gridLevel(s, m, l);
  };

  P.wpt = (s, m) => {
    const N = m.live.nav, data = N.load(), at = m.live.get('mapinfo'), metric = m.live.metric, l = top(s), grid = (x, z) => m.live.grid && at.w ? m.live.grid.gridLabel(x, z, at) : '';
    const away = p => at.x == null ? '' : R.formatDistance(R.distanceBearing(at.x, at.z, p.x, p.z).distM, metric);
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (l && l.id === 'ref') return gridLevel(s, m, l);
    const steer = data.steerPoints || [], routes = data.routes || [], ref = () => m.open('wpt', { id: 'ref', title: 'NEW STEER POINT', v: '', off: 0, done: (w, v) => { N.addSteerPoint(w.x, w.z, ''); m.say('STEER POINT ADDED AT ' + v); } });
    if (l && l.id === 'pts') {
      const r = routes.find(x => x.id === l.r);
      if (!r) return { title: 'ROUTE', mid: [{ t: 'THIS ROUTE IS GONE', z: 'mid' }], back: () => s.lv.pop() };
      const pts = r.waypoints, i = picked(s, pts.length), p = pts[i], own = r.id === data.activeRouteId, move = k => () => { N.reorderWaypoint(i, i + k, r.id); s.sel.lv1 = i + k; }, name = q => q.name ? ' ' + upper(q.name) : '';
      return {
        title: upper(r.name), info: count(pts.length, 'POINT', 'POINTS'), empty: 'HOLD A SPOT ON MAP TO ADD POINTS',
        lines: pts.map((q, n) => ({ t: (n + 1) + name(q), r: `${grid(q.x, q.z)}  ${away(q)}`, c: own && n === r.nextIndex ? 'a' : '', dim: own && n < r.nextIndex })),
        acts: p ? [{ t: 'FLY TO', go: () => { if (!own) N.setActiveRoute(r.id).then(() => N.resetWaypoint(i)); else N.resetWaypoint(i); m.say('NEXT POINT IS ' + (i + 1) + name(p)); } }, i ? { t: 'MOVE UP', go: move(-1) } : null, i < pts.length - 1 ? { t: 'MOVE DOWN', go: move(1) } : null,
          { t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS POINT', p.name, v => N.renameWaypoint(i, v, r.id)) }, { t: 'DELETE', hold: true, go: () => N.removeWaypoint(i, r.id) }] : [],
      };
    }
    if (l && l.id === 'stp') {
      const i = picked(s, steer.length), p = steer[i];
      return {
        title: 'STEER POINTS', info: data.replaceSteerPoint ? 'A NEW ONE REPLACES THE LAST' : 'NEW ONES ARE ADDED', empty: 'THERE ARE NO STEER POINTS',
        lines: steer.map((q, n) => ({ t: 'STP' + (n + 1) + (q.name ? ' ' + upper(q.name) : ''), r: `${grid(q.x, q.z)}  ${away(q)}`, lamp: q.id === data.activeSteerPointId })),
        acts: p ? [{ t: 'GUIDE TO', go: () => { N.setActiveSteerPoint(p.id); m.say('GUIDING TO STP' + (i + 1)); } }, { t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS POINT', p.name, v => N.renameSteerPoint(p.id, v)) },
          { t: 'SHARE', s: 'to squad', go: () => { N.shareSteerPoint(p.id); m.say('SHARED WITH YOUR SQUAD'); } }, { t: 'DELETE', hold: true, go: () => N.deleteSteerPoint(p.id) }] : [],
        cmds: [{ t: 'NEW', fold: true, go: ref }, { t: data.replaceSteerPoint ? 'REPLACE' : 'STACK', s: 'new ones', go: () => N.setReplaceSteerPoint(!data.replaceSteerPoint) }],
      };
    }
    const i = picked(s, routes.length + 1), r = routes[i], on = r && r.id === data.activeRouteId;
    return {
      title: 'ROUTES',
      lines: [...routes.map(x => ({ t: upper(x.name), d: `${count(x.waypoints.length, 'point')}, ${R.formatDistance(R.routeLength(x.waypoints), metric)}${x.sharedBy ? ', shared' : ''}`, lamp: x.id === data.activeRouteId, r: x.id === data.activeRouteId ? 'ACTIVE' : '', rc: 'g' })),
        { t: 'STEER POINTS', d: count(steer.length, 'point'), lamp: false, open: () => m.open('wpt', { id: 'stp' }) }],
      acts: r ? [{ t: 'POINTS', fold: true, go: () => m.open('wpt', { id: 'pts', r: r.id }) }, { t: on ? 'STOP' : 'ACTIVATE', go: () => N.setActiveRoute(on ? '' : r.id) }, { t: 'SHARE', s: 'to squad', go: () => { N.shareRoute(r.id); m.say('SHARED WITH YOUR SQUAD'); } },
        { t: 'RESTART', go: () => { N.resetRoute(r.id); m.say('ROUTE RESTARTED'); } }, { t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS ROUTE', r.name, v => N.renameRoute(r.id, v)) },
        { t: 'EXPORT', s: 'to a file', go: () => m.live.host.saveFile(`${r.name || 'route'}.json`, N.exportRoute(r.id)) }, { t: 'DELETE', hold: true, go: () => { N.deleteRoute(r.id); m.say('ROUTE DELETED'); } }] : [],
      cmds: [{ t: 'NEW ROUTE', k: 'NEW', go: () => { N.createRoute('').then(() => m.live.on.changed()); m.say('ROUTE CREATED. HOLD A SPOT ON MAP TO ADD POINTS'); } }],
    };
  };

  // ── Targets ─────────────────────────────────────────────────────────────────────────────
  const SORTS = [['', 'LOCK ORDER'], ['r', 'RANGE'], ['n', 'NAME'], ['src', 'SOURCE']];
  INIT.sel = { only: false };
  NEEDS.sel = ['tgtPresets'];
  P.sel = (s, m) => {
    const l = top(s), send = (cmd, args) => () => m.live.send(cmd, args), f = m.live.get('tgt'), T = m.live.get('targets'), items = T.items || [];
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (l && l.id === 'pre') return presets(s, m, 'TARGET', 'tgtPresets', 'tgt-preset');
    const filter = (group, x, i) => ({ t: x.n.replace('_', ' '), on: x.on, go: () => { m.live.send(s.only ? 'tgt.only' : 'tgt.set', { group, index: i, on: !x.on }); s.only = false; } });
    const only = { t: 'ONLY', on: s.only, go: () => { s.only = !s.only; } }, msg = s.only ? 'PRESS THE ONE FILTER TO KEEP ON' : '';
    if (l && f.present === false) return { title: 'FILTERS', mid: [{ t: 'THE GAME HAS NO TARGET FILTERS NOW', z: 'mid' }], back: () => s.lv.pop() };
    if (l && l.id === 'veh') return Object.assign({ title: 'VEHICLE TYPES', msg, cmds: [only] }, ten((f.vehicle || []).map((x, i) => filter('vehicle', x, i))));
    if (l && l.id === 'flt') return {
      title: 'FILTERS', msg, L: [...(f.faction || []).map((x, i) => filter('faction', x, i)), { t: 'LASER', on: !!f.laser, go: send('tgt.laser', { on: !f.laser }) }, { t: 'HUD', on: !!f.hud, go: send('tgt.hud', { on: !f.hud }) }, { t: 'VEHICLES', fold: true, s: 'by type', go: () => m.open('sel', { id: 'veh' }) }],
      R: (f.category || []).map((x, i) => filter('category', x, i)), cmds: [{ t: 'ALL ON', go: send('tgt.reset') }, only],
    };
    const i = picked(s, items.length), c = items[i], stale = items.filter(x => x.st).length, link = items.filter(x => x.dl).length, sort = SORTS.find(x => x[0] === (T.sortKey || '')) || SORTS[0];
    const eta = x => typeof x.tti === 'number' && x.tti >= 0 ? `${x.wpn ? upper(x.wpn) + ' ' : ''}${Math.floor(x.tti / 60)}:${String(Math.round(x.tti) % 60).padStart(2, '0')}  ` : '';
    return {
      title: 'SELECTED ' + items.length, info: 'BY ' + sort[1], empty: 'NO TARGETS ARE SELECTED',
      lines: items.map(x => ({ t: upper(x.n), c: x.f === 1 ? 'f' : x.f === 0 ? 'n' : 'r', dim: x.st, r: `${eta(x)}${x.g}  ${R.formatDistance(x.r * 1000, T.metric)}`, rc: x.id === T.focusedTargetId ? 'a' : 'n' })),
      acts: c ? [{ t: 'DESELECT', go: () => { s.undo = { id: c.id, n: upper(c.n) }; m.live.send('target.deselect', { id: c.id }); m.say(s.undo.n + ' DESELECTED'); } },
        s.undo && !items.some(x => x.id === s.undo.id) ? { t: 'UNDO', s: s.undo.n, go: () => { m.live.send('target.select', { id: s.undo.id }); s.undo = null; } } : null,
        stale ? { t: 'CLR STALE', s: count(stale, 'target'), go: send('tgt.clear-stale') } : null, link ? { t: 'CLR DLINK', s: count(link, 'target'), go: send('tgt.clear-datalink') } : null, { t: 'CLEAR ALL', hold: true, go: send('tgt.clear') }]
        : s.undo ? [{ t: 'UNDO', s: s.undo.n, go: () => { m.live.send('target.select', { id: s.undo.id }); s.undo = null; } }] : [],
      tr: { c: 'SORT', a: '◀', b: '▶', f: k => { const to = SORTS[(SORTS.indexOf(sort) + k + SORTS.length) % SORTS.length]; m.live.send('tgt.sort', { key: to[0], index: 1 }); } },
      cmds: [{ t: 'FILTER', fold: true, go: () => m.open('sel', { id: 'flt' }) }, { t: 'PRESET', fold: true, go: () => m.open('sel', { id: 'pre' }) }],
    };
  };

  // A pilot's callsign, or failing that the name they play under.
  function pilotName(st, id) {
    const p = (st.pilots || {})[id], who = [...(st.members || []), { id: st.self, name: st.selfName }, { id: st.leaderId, name: st.leaderName }].find(x => x.id === id);
    return upper(p ? p.d : who && who.name) || 'PILOT';
  }
  const meName = st => st.me && st.me.callsign ? `${st.me.callsign} ${st.me.flight}-${st.me.number}` : upper(st.selfName) || 'YOU';

  // Handing out targets, for a squad leader. Presses show at once: `mine` replaces the game's
  // assignments until the game answers.
  NEEDS.td = ['squad', 'td'];
  P.td = (s, m) => {
    const sq = m.live.list('squad'), td = m.live.list('td'), T = m.live.get('targets').items || [];
    if (!sq || !td) return reading('ASSIGN TARGETS');
    const st = sq.state || {}, mine = (td.state || {}).assignments || {}, sent = (td.state || {}).sent || {};
    if (st.role !== 'leader') return { title: 'ASSIGN TARGETS', mid: [{ t: st.role === 'member' ? 'ONLY THE SQUAD LEADER ASSIGNS TARGETS' : 'YOU ARE NOT IN A SQUAD', z: 'mid' }, { t: 'SQUAD, under MENU, is where one is made' }] };
    const pilots = [st.self, ...(st.members || []).map(x => x.id)], i = lim(s.sel.lv0 ?? 1, 0, T.length), who = i ? [T[i - 1]].filter(Boolean) : T;
    const has = (t, p) => (mine[t.id] || []).includes(p), set = (t, p) => { const a = mine[t.id] || []; mine[t.id] = a.includes(p) ? a.filter(x => x !== p) : [...a, p]; m.live.send('td.cell', { id: t.id, peer: p }); };
    const ids = p => T.filter(t => has(t, p)).map(t => t.id), same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
    const waiting = pilots.slice(1).filter(p => sent[p] ? !same(sent[p], ids(p)) : ids(p).length), full = p => who.length > 0 && who.every(t => has(t, p)), all = pilots.every(full);
    const flip = (list, on) => who.forEach(t => list.forEach(p => { if (has(t, p) !== on) set(t, p); })), num = p => (/-(\d)$/.exec(pilotName(st, p)) || [0, pilots.indexOf(p) + 1])[1];
    return {
      title: 'ASSIGN TARGETS', info: waiting.length ? 'NOT SENT TO ' + count(waiting.length, 'PILOT', 'PILOTS') : 'ALL SENT', start: 1,
      lines: T.length ? [{ t: 'ALL TARGETS', r: T.length }, ...T.map(t => ({ t: upper(t.n), c: 'r', r: pilots.filter(p => has(t, p)).map(num).join('  ') || '—', rc: 'c' }))] : [], empty: 'SELECT TARGETS FIRST',
      acts: T.length ? [...pilots.map(p => ({ t: p === st.self ? 'YOU' : pilotName(st, p), on: full(p), s: count(ids(p).length, 'target'), go: () => flip([p], !full(p)) })), ...(pilots.length > 2 ? [{ t: 'EVERYONE', on: all, go: () => flip(pilots, !all) }] : [])] : [],
      cmds: [{ t: 'CLEAR', hold: true, verb: 'CLEAR EVERY ASSIGNMENT', go: () => { Object.keys(mine).forEach(k => { delete mine[k]; }); m.live.send('td.clear'); } },
        { t: 'SEND', dis: waiting.length ? '' : 'NOTHING HAS CHANGED SINCE YOU SENT IT', go: () => {
          waiting.forEach(p => m.live.send('td.designate', { peer: p, text: JSON.stringify(T.filter(t => has(t, p)).map(t => ({ id: t.id, n: t.n, g: t.g, r: t.r, f: t.f, dl: !!t.dl }))) }));
          m.say('SENT TO ' + count(waiting.length, 'PILOT', 'PILOTS'));
        } }],
    };
  };

  // ── Squad ───────────────────────────────────────────────────────────────────────────────
  // Everything someone else sent that waits for an answer.
  function waitingFor(live) {
    const sq = live.list('squad'), td = live.list('td'), st = (sq && sq.state) || {}, got = ((td && td.state) || {}).designated || [], N = live.nav, from = x => upper(x.fromName) || 'YOUR SQUAD';
    const yes = (t, go, no, more) => [{ t, go }, more || 0, 0, { t: 'DISMISS', go: no }];
    return [
      ...(st.pendingInvites || []).map(q => ({ t: 'INVITED TO A SQUAD', d: upper(q.callsign ? `${q.callsign} ${q.flight || ''}` : q.name || q.leaderName), acts: yes('JOIN', () => live.send('sqd.accept', { peer: q.leaderId }), () => live.send('sqd.decline', { peer: q.leaderId })) })),
      ...(got.length ? [{ t: `${st.leaderId ? pilotName(st, st.leaderId) : 'YOUR LEADER'} SENT ${count(got.length, 'TARGET', 'TARGETS')}`, d: got.map(t => upper(t.n)).join(', '),
        acts: yes('ADD', () => live.send('td.accept', { on: false }), () => live.send('td.dismiss'), { t: 'REPLACE', s: 'your targets', go: () => live.send('td.accept', { on: true }) }) }] : []),
      ...(N ? N.pendingShared() : []).map(r => ({ t: from(r) + ' SHARED A ROUTE', d: `${upper(r.name)}, ${count(r.waypointCount || 0, 'point')}`, acts: yes('ACCEPT', () => N.acceptShared(r.id), () => N.rejectShared(r.id)) })),
      ...(N ? N.pendingSharedSteerPoints() : []).map(r => ({ t: from(r) + ' SHARED A POINT', d: upper(r.name) || 'STEER POINT', acts: yes('ACCEPT', () => N.acceptSharedSteerPoint(r.id), () => N.rejectSharedSteerPoint(r.id)) })),
    ];
  }
  NEEDS.inbox = ['squad', 'td'];
  P.inbox = (s, m) => {
    const q = waitingFor(m.live), auto = !!((m.live.list('td') || {}).state || {}).autoAccept, i = picked(s, q.length + 1);
    return {
      title: 'INBOX', info: q.length ? q.length + ' WAITING' : 'EMPTY',
      lines: [...q, { t: 'AUTO ACCEPT TARGETS', d: 'Add targets from your squad leader without asking.', r: auto ? 'ON' : 'OFF', rc: auto ? 'g' : 'n' }],
      acts: q[i] ? q[i].acts : onOff(auto, on => m.live.edit('td', 'td.auto-accept', { on })),
    };
  };

  NEEDS.sqd = ['squad', 'players'];
  P.sqd = (s, m) => {
    const sq = m.live.list('squad'), l = top(s), send = (cmd, args) => m.live.edit('squad', cmd, args);
    if (!sq || !sq.state) return reading('SQUAD');
    const st = sq.state, me = st.me || { callsign: '', flight: 1, number: 1, favorites: [] }, fav = me.favorites || [], squads = (st.faction && st.faction.squads) || [], role = st.role, mem = st.members || [], calls = st.callsigns && st.callsigns.length ? st.callsigns : m.live.callsigns || [];
    if (l && l.id === 'pick') {
      const all = [...fav, ...calls.filter(c => !fav.includes(c))], n = Math.ceil(all.length / 10) || 1;
      l.p = (l.p + n) % n;
      return Object.assign({ title: 'CALLSIGN', info: `${l.p + 1} OF ${n}`, k: 'pick', mid: [{ t: l.f.cs || 'NONE YET', z: 'big' }, { t: 'Favorites come first' }], tl: { c: 'PAGE', a: '◀', b: '▶', f: k => { l.p += k; } } },
        ten(all.slice(l.p * 10, l.p * 10 + 10).map(c => ({ t: c, s: fav.includes(c) ? 'favorite' : undefined, cur: c === l.f.cs, go: () => { l.f.cs = c; s.lv.pop(); } }))));
    }
    if (l && l.id === 'form') {
      const f = l.f, i = picked(s, l.self ? 3 : 2), nums = [1, 2, 3, 4, 5, 6, 7, 8, 9], liked = fav.includes(f.cs), taken = !l.self && squads.some(q => upper(q.callsign) === f.cs && q.flight === f.fl && q.leader !== st.self);
      const others = l.self && Object.keys(st.pilots || {}).filter(id => id !== st.self && upper(st.pilots[id].d) === `${f.cs} ${f.fl}-${f.no}`).length;
      return {
        title: l.title, info: f.cs ? `${f.cs} ${f.fl}${l.self ? '-' + f.no : ''}` : '', msg: taken ? `${f.cs} ${f.fl} IS TAKEN` : others ? 'SOMEONE ELSE USES THIS. BOTH OF YOU WILL SEE A WARNING.' : 'NOTHING CHANGES UNTIL YOU SAVE',
        lines: [{ t: 'CALLSIGN', r: f.cs || 'NONE', rc: 'a' }, { t: 'FLIGHT', r: f.fl, rc: 'a' }, ...(l.self ? [{ t: 'PILOT NUMBER', r: f.no, rc: 'a' }] : [])],
        acts: i === 0 ? [{ t: 'CHOOSE', fold: true, go: () => m.open('sqd', { id: 'pick', p: 0, f }) }, f.cs ? { t: 'FAVORITE', on: liked, go: () => send('sqd.favorite-callsign', { name: f.cs, on: !liked }) } : null] : i === 1 ? choices(f.fl, nums, v => { f.fl = v; }) : choices(f.no, nums, v => { f.no = v; }),
        tr: i ? step('VALUE', i === 1 ? f.fl : f.no, 1, 9, 1, v => { f[i === 1 ? 'fl' : 'no'] = v; }) : null,
        cmds: [l.self && me.callsign ? { t: 'NO CALLSIGN', k: 'NONE', go: () => { send('sqd.clear-self-callsign'); s.lv.pop(); } } : null, { t: 'SAVE', dis: !f.cs ? 'CHOOSE A CALLSIGN FIRST' : taken ? 'ANOTHER SQUAD HAS THIS NAME' : '', go: () => { s.lv.pop(); l.save(f); } }],
      };
    }
    const form = (title, self, cs, save) => m.open('sqd', { id: 'form', title, self, save, f: { cs: upper(cs), fl: 1, no: 1, ...(self ? { fl: me.flight || 1, no: me.number || 1 } : st.flight ? { fl: st.flight } : {}) } });
    if (l && l.id === 'un') {
      const busy = new Set([st.self, ...mem.map(x => x.id), ...squads.flatMap(q => q.members.map(x => x.id))]), sent = st.pendingSent || [], free = (m.live.list('players') || []).filter(p => !busy.has(p.id)), p = free[picked(s, free.length)], asked = p && sent.some(x => x.id === p.id);
      return { title: 'PILOTS WITHOUT A SQUAD', info: free.length, empty: 'EVERYONE IS IN A SQUAD', lines: free.map(x => ({ t: upper(x.name), d: [st.pilots && st.pilots[x.id] && st.pilots[x.id].d, x.aircraft].filter(Boolean).join(', '), r: sent.some(y => y.id === x.id) ? 'INVITED' : x.update ? 'OLDER MOD' : '', rc: 'a' })),
        acts: p && role === 'leader' ? [{ t: asked ? 'INVITED' : 'INVITE', dis: asked ? 'THEY HAVE NOT ANSWERED YET' : p.update ? 'THEIR MOD IS TOO OLD FOR SQUADS' : '', go: () => { send('sqd.invite', { peer: p.id, name: p.name }); m.say(upper(p.name) + ' INVITED'); } }] : [] };
    }
    if (l && l.id === 'oth') return { title: 'OTHER SQUADS', empty: 'THERE ARE NO OTHER SQUADS', lines: squads.filter(q => q.leader !== st.self && q.leader !== st.leaderId).map(q => ({ t: `${upper(q.callsign)} ${q.flight}`, c: 'c', r: count(q.members.length, 'pilot'), d: q.members.map(x => upper(x.name)).join(', ') })), acts: [] };
    const own = role === 'leader' || role === 'member', leader = role === 'leader', rows = [
      { t: meName(st), r: leader ? 'YOU LEAD' : 'YOU', c: 'a', acts: [{ t: 'CHANGE', s: 'callsign', fold: true, go: () => form('YOUR CALLSIGN', true, me.callsign, f => send('sqd.set-self-callsign', { name: f.cs, index: f.fl, n: f.no })) }] },
      own ? { t: `${upper(st.callsign)} ${st.flight}`, r: 'YOUR SQUAD', acts: leader ? [{ t: 'EDIT', s: 'its name', fold: true, go: () => form('SQUAD NAME', false, st.callsign, f => send('sqd.set-callsign', { name: f.cs, index: f.fl })) },
        mem.length ? { t: 'LEAVE', hold: true, go: () => send('sqd.relinquish', { peer: '' }) } : null, { t: 'DISBAND', hold: true, go: () => send('sqd.disband') }] : [{ t: 'LEAVE', hold: true, go: () => send('sqd.leave') }] }
        : { t: 'NO SQUAD', r: 'MAKE ONE', acts: [{ t: 'CREATE', fold: true, dis: me.callsign ? '' : 'CHOOSE YOUR OWN CALLSIGN FIRST', go: () => form('NEW SQUAD', false, me.callsign, f => send('sqd.create', { name: f.cs, index: f.fl })) }] },
      ...mem.map(x => ({ t: pilotName(st, x.id), c: 'c', r: `${upper(x.name)}  ${upper(x.aircraft).split(' ')[0]}`, acts: leader ? [{ t: 'MAKE LEAD', hold: true, go: () => send('sqd.relinquish', { peer: x.id }) }, { t: 'REMOVE', hold: true, go: () => send('sqd.kick', { peer: x.id }) }] : [] })),
      { t: 'PILOTS WITHOUT A SQUAD', open: () => m.open('sqd', { id: 'un' }) }, { t: 'OTHER SQUADS', open: () => m.open('sqd', { id: 'oth' }) },
    ];
    return { title: 'SQUAD', info: own ? `${upper(st.callsign)} ${st.flight} · ${count(mem.length + 1, 'PILOT', 'PILOTS')}` : 'NO SQUAD', msg: upper(st.notice), lines: rows, acts: rows[picked(s, rows.length)].acts || [] };
  };

  const api = Object.assign(kit, { type, waitingFor, pilotName });
  if (node) module.exports = api; else root.CougarDialogues = api;
})(typeof self !== 'undefined' ? self : this);
