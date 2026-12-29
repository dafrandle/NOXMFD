// The dashboards of the COUGAR layout (docs/cougar-mfd.md, Dashboards): what each page's buttons do, in
// order of importance, without naming a button. cougar-dash.js fits them to the frame.
//
// Most pages are a frame of their own (cougar-frames.js URLS) in the rectangle the labels leave free. TAC, WPN,
// OBJ and DOC draw themselves here, and `art` lists the pictures under a drawing.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./cougar-draw.js') : root.CougarDraw;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const Tac = node ? require('./cougar-tac.js') : root.CougarTac;
  const { CH, tt, box, line, lim, fitSize } = D, { Dash, G } = T;

  // ── Helpers ─────────────────────────────────────────────────────────────────────────────
  const act = (t, go, x = {}) => Object.assign({ t, go }, x);
  const REPEAT = { first: 350, every: 150 };   // ms: zooming goes on while its button is held
  const upTo = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
  const inner = (R, t = 0, b = 0) => ({ x: R.x + 4, y: R.y + t, w: R.w - 8, h: R.h - t - b });

  Object.assign(Dash.prototype, {
    // Buttons that open other pages, as many as there is room for, most useful first.
    links(...ids) {
      const to = id => ({ t: /cfg$/.test(id) ? 'CFG' : this.shell.nameOf(id), link: id });
      return G('links', 'PAGES', 'tblr', ids.map((_, i) => ids.slice(0, i + 1).map(to)), { opt: true, spread: true, tiers: ['t', 'b', 'lr'], end: true });
    },
    // Sends an action to the page inside this part.
    post(action, more) { this.shell.post(this, Object.assign({ action }, more)); },
  });

  // ── Switches ────────────────────────────────────────────────────────────────────────────
  const SW = [['gear', 'GEAR'], ['radar', 'RADAR', 'RDR'], ['guns', 'GUNS'], ['eng', 'ENGINE', 'IGN'], ['assist', 'ASSIST', 'ASST'], ['nvg', 'NVG'], ['lights', 'LIGHTS', 'LITES'], ['turret', 'TURRET', 'TURR']];
  const sw = (d, id) => { const [, t, k] = SW.find(x => x[0] === id); return { t, k, on: d.live.switchOn(id), go: () => d.live.flip(id) }; };
  // Switches borrowed from SYS, for frames with buttons to spare.
  const quick = (d, ...ids) => G('quick', 'SWITCHES', 'lr', ids.map((_, i) => ids.slice(0, i + 1).map(id => sw(d, id))), { opt: true, spread: true, tiers: ['lr', 't', 'b'] });
  // ADI, HSI, ENG and FUEL share one row. It has the same order on all four, so a button never moves when
  // the page changes.
  const AVN = ['adi', 'hsi', 'avn', 'fuel'];
  const avn = d => {
    const to = id => Object.assign({ t: d.shell.nameOf(id) }, id === d.page ? { cur: true, go: () => {} } : { link: id });
    return G('avn', 'PAGES', d.size === 60 ? 't' : 'b', [AVN.filter(x => x !== d.page).map(to), AVN.map(to), [...AVN, 'afm'].map(to)], { only: true });
  };

  // ── Contacts on a scope ─────────────────────────────────────────────────────────────────
  const MOST = 10;
  const HEAT = { a: 0, r: 1, y: 2 };
  const onOff = (s, k, t, short) => ({ t, k: short, on: !!s[k], go: () => { s[k] = !s[k]; } });
  const declutter = s => G('show', 'DISPLAY', 'tblr', [[onOff(s, 'lines', 'TARGET', 'TGT'), onOff(s, 'names', 'NAMES', 'NAME')]]);
  // A contact keeps its place in this list, and so has a button, for as long as it's on the scope. One that
  // leaves makes a gap, and the gap goes to a contact that had no button.
  function seat(s, list, size) {
    const by = new Map(list.map(c => [c.id, c]));
    s.seats = (s.seats || []).map(id => by.has(id) ? id : null);
    const wait = [...s.seats.slice(size).filter(id => id !== null).map(id => by.get(id)), ...list.filter(c => !s.seats.includes(c.id))]
      .sort((a, b) => !!b.on - !!a.on || (HEAT[a.c] ?? 3) - (HEAT[b.c] ?? 3));
    s.seats = [...s.seats.slice(0, size), ...Array(size)].slice(0, size).map(id => id ?? (wait.length ? wait.shift().id : null)).concat(wait.map(c => c.id));
    return s.seats.map(id => id === null ? null : by.get(id));
  }
  const dotGroup = (s, d, sides = 'lr', tiers = ['lr', 'tb']) => {
    const seats = seat(s, d.live.scope(d.page).items, Math.max(1, d.n('air')));
    const one = c => !c ? { t: '', off: true, free: true } : { t: c.t, line: c.id, c: c.c, cur: c.on, off: !s.lines, go: () => {
      c.on = !c.on;   // until the page reports what the game did
      d.live.send(c.on ? 'target.select' : 'target.deselect', { id: c.id });
    } };
    return G('air', 'CONTACTS', sides, upTo(MOST, n => upTo(n, i => one(seats[i - 1]))), { opt: true, spread: true, tiers });
  };
  const scope = (init, more) => Object.assign({
    init: Object.assign({ lines: true, names: true }, init),
    nearest: true, numbered: true,
    deal: () => 'scope',
    dots: (s, R, d) => Object.fromEntries(d.live.scope(d.page).items.map(c => [c.id, [R.x + c.x * R.w, R.y + c.y * R.h]])),
    // The numbers stay when NAMES is off: they say which button is whose.
    tags: (s, R, d) => ({ z: 23, in: inner(R), list: d.live.scope(d.page).items.map(c => ({ id: c.id, t: s.names ? c.t : '', on: c.on, c: c.c, keep: s.names ? c.on ? 1 : 0 : 2 })) }),
  }, more);
  const stepRange = (d, k) => { const v = d.live.scope(d.page); d.post('cougar-range', { index: lim(v.range + k, 0, Math.max(0, v.ranges.length - 1)) }); };
  const rangeGroup = d => {
    const v = d.live.scope(d.page);
    return G('range', 'RANGE', 'tblr', [[act('RNG −', () => stepRange(d, -1), { k: 'R−' }), act('RNG +', () => stepRange(d, 1), { k: 'R+' })],
      ...(v.ranges.length ? [v.ranges.map((r, i) => ({ t: r + v.unit, k: String(r), cur: v.range === i, go: () => d.post('cougar-range', { index: i }) }))] : [])], { late: true });
  };
  const rangeRk = d => ({ c: 'RANGE', f: k => stepRange(d, k) });

  const PAGES = { tgt: Tac.page };
  PAGES.rwr = scope({}, { groups: (s, d) => [declutter(s),
    // The page's own table of incoming missiles. The page remembers whether it's shown, and reports it.
    G('list', 'MISSILES', 'tblr', [[{ t: 'LIST', on: !!s.list, go: () => d.post('toggle-list') }]], { opt: true }),
    // The table is beside the scope, or below it in a part taller than wide. Lines to these sides miss it.
    s.list ? dotGroup(s, d, d.size === 40 ? 'lb' : 'lt', d.size === 40 ? ['l', 'b'] : ['l', 't']) : dotGroup(s, d), d.links('rdr', 'hsd', 'tgt', 'map', 'tgp', 'wpn', 'afm', 'adi')] });
  PAGES.rdr = scope({}, {
    groups: (s, d) => [rangeGroup(d), declutter(s),
      G('unlock', 'UNLOCK', 'tblr', [[act('UNLOCK', () => d.live.send('tgt.clear'), { k: 'UNLK' })]], { opt: true, late: true }),
      dotGroup(s, d), d.links('hsd', 'rwr', 'tgt', 'map', 'wpn', 'tgp', 'adi')],
    rk: (s, d) => [null, rangeRk(d)],
  });
  PAGES.hsd = scope({}, {
    groups: (s, d) => {
      const mode = d.live.scope('hsd').mode || 'CEN', flip = () => d.post('hsd-mode');
      // In the lower part of a split it opens looking ahead, which shows less but at nearly twice the scale.
      if (d.size === 40 && !s.set && d.live.scope('hsd').ready) { s.set = true; if (mode === 'CEN') flip(); }
      return [rangeGroup(d), declutter(s), G('mode', 'MODE', 'tblr', [[act(mode, flip, { s: 'mode' })], ['CEN', 'DEP'].map(m => ({ t: m, cur: m === mode, go: () => { if (m !== mode) flip(); } }))], { late: true }),
        dotGroup(s, d), d.links('rdr', 'rwr', 'tgt', 'map', 'wpn', 'tgp', 'adi')];
    },
    rk: (s, d) => [{ c: 'MODE', f: () => d.post('hsd-mode') }, rangeRk(d)],
  });
  const zoomPod = (d, k) => d.live.send('tgp.zoom.step', { index: k });
  PAGES.tgp = {
    // At full size the picture is as wide as the glass, and the game's text is fixed in its corners, so
    // side buttons only sit between the corner texts.
    ok: (sd, y, size) => size !== 100 || 'tb'.includes(sd) || (y > 0.39 && y < 0.65), edge: [0.398, 0.656], bleed100: true,
    groups: (s, d) => {
      const m = d.live.get('tgp'), data = m.data || {}, man = !!m.manual, stv = !!m.stv, seen = data.cnt > 0 || man, ir = seen && !!data.ir, need = man ? '' : 'TURN ON MAN FIRST';
      const send = (cmd, args) => () => d.live.send(cmd, args);
      return [G('zoom', 'ZOOM', 'bt', [[act('ZOOM −', () => zoomPod(d, -1), { k: 'Z−', repeat: REPEAT }), act('ZOOM +', () => zoomPod(d, 1), { k: 'Z+', repeat: REPEAT })]]),
        G('aim', 'AIM', 'tlr', [[{ t: 'MAN', on: man, go: send('tgp.manual-toggle') }, { t: 'TRK', on: man && !!data.pointTrack, dis: need, go: send('tgp.point-track') }, act('CENTER', send('tgp.manual-reset'), { k: 'CTR', dis: need })]], { fold: true }),
        G('cfg', 'CFG', 'blrt', [[{ t: 'CFG', link: 'tgpcfg' }]]),
        G('mark', 'MARK', 'tlrb', [[act('MARK', () => { d.live.send('tgp.mark-steerpoint'); d.say('MARKED AS A STEER POINT'); })]]),
        // TGP CFG has this one too, for a part with no room for it.
        G('view', 'VIEW', 'rlb', [[{ t: 'WIDE', on: !stv, go: send('tgp.view.set', { on: !stv }) }],
          [{ t: 'WIDE', cur: !stv, go: send('tgp.view.set', { on: false }) }, { t: 'SINGLE', k: 'SNGL', cur: stv, go: send('tgp.view.set', { on: true }) }]], { late: true, opt: true }),
        G('look', 'PICTURE', 'lrb', [[{ t: 'IR', on: ir, go: send('tgp.ir.set', { on: !ir }) }],
          [{ t: 'COLOR', cur: seen && !ir, go: send('tgp.ir.set', { on: false }) }, { t: 'IR', cur: ir, go: send('tgp.ir.set', { on: true }) }]], { late: true }),
        d.links('tgt', 'sel', 'map', 'wpn', 'rwr')];
    },
    rk: (s, d) => [null, { c: 'ZOOM', repeat: REPEAT, f: k => zoomPod(d, k) }],
  };

  // ── Flying ──────────────────────────────────────────────────────────────────────────────
  const nav = d => d.live.nav.load();
  const route = d => d.live.nav.getActiveRoute();
  const stepPoint = (d, k) => { if (route(d) || (nav(d).steerPoints || []).length) d.live.nav.stepNavigation(k); else d.say('THERE ARE NO POINTS YET'); };
  // The next point: the active route's waypoint, or without a route, the steer point.
  const wptGroup = (d, side, o) => {
    const r = route(d), data = nav(d), stp = data.steerPoints || [];
    const direct = r ? r.waypoints.map((p, i) => ({ t: `${i + 1} ${p.name || 'WPT'}`, k: 'W' + (i + 1), cur: i === r.nextIndex, go: () => d.live.nav.resetWaypoint(i) }))
      : stp.map((p, i) => ({ t: `${i + 1} ${p.name || 'STP'}`, k: 'S' + (i + 1), cur: p.id === data.activeSteerPointId, go: () => d.live.nav.setActiveSteerPoint(p.id) }));
    const [t, k] = r ? ['WPT', 'W'] : ['STP', 'S'];
    return G('wpt', 'WAYPOINT', side, [[act(t + ' −', () => stepPoint(d, -1), { k: k + '−' }), act(t + ' +', () => stepPoint(d, 1), { k: k + '+' })], ...(direct.length > 2 ? [direct] : [])], o);
  };
  const wptRk = d => ({ c: route(d) ? 'WPT' : 'STP', f: k => stepPoint(d, k) });
  const restart = d => act('RESTART', () => { if (route(d)) d.live.nav.resetWaypoint(0); else d.say('NO ROUTE IS ACTIVE'); }, { k: 'RSTRT' });
  const stepRoute = (d, k) => { if ((nav(d).routes || []).length) d.live.nav.cycleActiveRoute(k); else d.say('THERE ARE NO ROUTES YET'); };
  const routeGroup = (d, side) => G('route', 'ROUTE', side, [[act('ROUTE −', () => stepRoute(d, -1), { k: 'R−' }), act('ROUTE +', () => stepRoute(d, 1), { k: 'R+' }), restart(d)]], { fold: true });

  PAGES.adi = { groups: (s, d) => [avn(d), quick(d, 'gear', 'lights', 'nvg', 'assist', 'radar', 'eng', 'guns', 'turret'), d.links('map', 'rtd', 'rwr', 'rdr', 'wpn')] };
  PAGES.hsi = {
    groups: (s, d) => [avn(d), wptGroup(d, 'tlrb'), G('route', 'ROUTE', 'tlrb', [[restart(d)]], { opt: true }), quick(d, 'gear', 'lights', 'nvg', 'assist', 'radar', 'eng', 'guns', 'turret'), d.links('rtd', 'map', 'wpt', 'spd')],
    rk: (s, d) => [wptRk(d)],
  };
  PAGES.avn = { groups: (s, d) => [avn(d), quick(d, 'eng', 'gear', 'assist', 'radar', 'lights', 'nvg', 'guns', 'turret'), d.links('rtd', 'map', 'wpn')] };
  PAGES.fuel = { groups: (s, d) => [avn(d), quick(d, 'eng', 'gear', 'lights', 'assist', 'radar', 'nvg', 'guns', 'turret'), d.links('rtd', 'map', 'spd')] };
  PAGES.afm = {
    groups: (s, d) => [G('switches', 'SWITCHES', 'lr', [...[2, 3, 4, 5, 6].map(n => [...SW.slice(0, n).map(x => sw(d, x[0])), { t: 'OTHERS', k: 'MORE', fold: 'switches' }]), SW.map(x => sw(d, x[0]))], { fold: true, spread: true, tiers: ['lr', 'b', 't'] }),
      d.links('wpn', 'avn', 'fuel', 'adi', 'hsi', 'map')],
  };

  // ── Navigation ──────────────────────────────────────────────────────────────────────────
  PAGES.map = {
    bleed: 'top',   // the map's own scale and readouts run along its bottom edge
    groups: (s, d) => {
      const m = d.live.map;
      return [G('zoom', 'ZOOM', 'lrbt', [[act('ZOOM +', () => d.post('zoom-in'), { k: 'Z+' }), act('ZOOM −', () => d.post('zoom-out'), { k: 'Z−' })]]),
        wptGroup(d, 'btlr', { fold: true, k: 'WPT' }),
        G('aim', 'AIM', 'rltb', [[{ t: 'SLEW', on: !!m.slew, go: () => d.post('slew-toggle') }, { t: 'REF', s: 'grid', go: () => d.openWin('map', { id: 'ref', v: '', off: 0 }) }]], { fold: true }),
        G('view', 'VIEW', 'lrtb', [[{ t: 'FLW', on: !!m.follow, go: () => d.post('toggle-follow') }, { t: 'GRID', on: !!m.grid, go: () => d.post('toggle-grid') }]], { fold: true }),
        routeGroup(d, 'tbrl'), d.links('wpt', 'mapcfg', 'rtd', 'spd', 'tgt', 'rdr', 'hsd', 'tgp')];
    },
    rk: (s, d) => [wptRk(d), { c: 'ZOOM', f: k => d.post(k > 0 ? 'zoom-in' : 'zoom-out') }],
  };
  PAGES.rtd = {
    groups: (s, d) => [wptGroup(d, 'btlr'), routeGroup(d, 'tblr'), d.links('map', 'wpt', 'spd', 'hsi', 'fuel')],
    rk: (s, d) => [wptRk(d), { c: 'ROUTE', f: k => stepRoute(d, k) }],
  };
  const stepStp = (d, k) => { if ((nav(d).steerPoints || []).length) d.live.nav.cycleSteerPoint(k); else d.say('THERE ARE NO STEER POINTS YET'); };
  PAGES.spd = {
    groups: (s, d) => {
      const data = nav(d), stp = data.steerPoints || [];
      return [G('stp', 'POINT', 'btlr', [[act('STP −', () => stepStp(d, -1), { k: 'S−' }), act('STP +', () => stepStp(d, 1), { k: 'S+' })],
        ...(stp.length > 2 ? [stp.map((p, i) => ({ t: 'STP' + (i + 1), s: p.name || '', cur: p.id === data.activeSteerPointId, go: () => d.live.nav.setActiveSteerPoint(p.id) }))] : [])]), d.links('map', 'rtd', 'wpt', 'hsi', 'tgp', 'fuel')];
    },
    rk: (s, d) => [{ c: 'POINT', f: k => stepStp(d, k) }],
  };

  // ── Weapons ─────────────────────────────────────────────────────────────────────────────
  const PIPS = 8;
  const ammoBar = (w, x, y, W) => w.f > PIPS ? box(x, y, W, 12) + box(x, y, W * lim(w.a / w.f, 0, 1), 12, 'f-g') : upTo(w.f || 0, i => box(x + (i - 1) * 16, y, 11, 14, i <= w.a ? 'f-g' : 'track')).join('');
  const MODES = [['all', 'ALL'], ['aa', 'A/A'], ['ag', 'A/G']];
  PAGES.wpn = {
    groups: (s, d) => {
      const L = d.live.get('loadout'), items = d.live.loadout(), armed = L.masterArmsOn !== false, mode = L.combatMode || 'all', cat = d.live.get('cm').cmCat;
      const arm = on => ({ t: on ? 'ARM' : 'SAFE', cur: armed === on, go: () => d.live.send('master-arms.set', { on }) });
      const to = ([id, t]) => ({ t, cur: mode === id, go: () => d.live.send('combat-mode.set', { group: id }) });
      const at = MODES.findIndex(m => m[0] === mode), card = w => ({ t: w.n, go: () => d.live.pickWeapon(w.n), colW: 268, card: r => {
        const on = w.n === L.selWeapon, soft = !on && (w.n === L.softGun || w.n === L.softRel), out = w.f > 0 && !w.a, short = r.w < 200;
        const name = (short ? w.n.split(' ')[0] : w.n).toUpperCase(), z = fitSize(name, r.w - 20, 27), y = r.y + r.h / 2, wide = name.length * z * CH + 16;
        return (on || soft ? box(r.x + 2, y - z - 4, wide, z + 9, on && !out ? 'f-g' : 's-' + (out ? 'r' : 'g'), 'stroke-width="3"') : '') + tt(r.x + 10, y - 3, name, out ? 'r' : on ? 'k' : 'g', 'start', z) +
          ammoBar(w, r.x + 10, y + 14, short ? r.w - 30 : 90) + (short || !(w.f > 0) ? '' : tt(r.x + (w.f > PIPS ? 112 : 22 + w.f * 16), y + 28, `${w.a} / ${w.f}`, out ? 'r' : 'g', 'start', 21));
      } });
      // The game has no way to choose a countermeasure without using it, so these use it while they're held.
      const cm = (t, k, group, n) => ({ t, k, cur: cat === n, s: 'hold to use', repeat: { first: 120, every: 120 }, go: () => d.live.send('cm.deploy', { group }) });
      return [G('arm', 'ARM', 'rltb', [[arm(true), arm(false)]]),
        G('wpn', 'WEAPON', 'lbtr', [[act('WPN −', () => d.live.stepWeapon(-1), { k: 'W−' }), act('WPN +', () => d.live.stepWeapon(1), { k: 'W+' })], ...(items.length > 2 ? [items.map(card)] : [])]),
        G('mode', 'MODE', 'rlbt', [[act(MODES[Math.max(0, at)][1], to(MODES[(at + 1) % 3]).go, { s: 'mode' })], MODES.map(to)]),
        G('cm', 'DEFENSE', 'tbrl', [[cm('FLARES', 'FLR', 'flares', 1), cm('JAMMER', 'JAM', 'jammer', 2)]], { opt: true }), d.links('tgt', 'tgp', 'afm', 'rwr', 'map', 'rdr')];
    },
    draw: (s, R, d) => {
      const { w, items, direct, wide, hh, a, at } = weaponArea(R, d), c = d.live.get('cm'), L = d.live.get('loadout');
      if (!items.length) return tt(R.x + R.w / 2, R.y + R.h / 2, 'NO WEAPONS', 'n', 'middle', 34);
      const cm = (x, y, h) => {
        const z = h * 0.5, fl = c.flares >= 0 ? c.flares : '—', left = c.flaresMax > 0 ? Math.ceil(16 * c.flares / c.flaresMax) : 0, ew = c.ewKJMax > 0 ? lim(c.ewKJ / c.ewKJMax, 0, 1) : 0;
        return (c.cmCat === 1 ? box(x, y, 132, 28, 'f-g') : '') + tt(x + 6, y + 22, 'IR FLARES', c.cmCat === 1 ? 'k' : 'g', 'start', 22) + tt(x + 4, y + 30 + z, fl, c.flares === 0 ? 'r' : 'g', 'start', z * 1.05) +
          upTo(16, i => `<circle cx="${x + z * 1.35 + 14 + (i - 1) % 4 * 14}" cy="${y + 38 + ((i - 1) >> 2) * 14}" r="5" class="${i <= left ? 'f-g' : 's-n'}" stroke-width="2"/>`).join('') +
          (c.cmCat === 2 ? box(x + 168, y, 142, 28, 'f-g') : '') + tt(x + 174, y + 22, 'EW JAMMER', c.cmCat === 2 ? 'k' : 'g', 'start', 22) + tt(x + 172, y + 28 + z * 0.8, c.ewKJ >= 0 ? Math.round(c.ewKJ) + ' kJ' : '—', c.ewKJ === 0 ? 'r' : 'g', 'start', z * 0.85) +
          box(x + 174, y + h - 10, 136, 12) + box(x + 174, y + h - 10, 136 * ew, 12, 'f-g');
      };
      const names = (x, y, W, H) => items.map((q, i) => {
        const r = H / Math.max(5, items.length), Y = y + r * i + r / 2, on = q.n === L.selWeapon, n = q.n.toUpperCase(), z = Math.min(26, r * 0.55, fitSize(n, W * 0.66, 26)), out = q.f > 0 && !q.a;
        return (on ? box(x, Y - z * 0.8, n.length * z * CH + 12, z + 7, 'f-g') : '') + tt(x + 6, Y + z * 0.25, n, on ? 'k' : out ? 'r' : 'g', 'start', z) + (q.f > 0 ? tt(x + W, Y + z * 0.25, `${q.a}/${q.f}`, out ? 'r' : 'g', 'end', z * 0.9) : '');
      }).join('');
      const out = w && w.f > 0 && !w.a, name = w ? w.n.toUpperCase() : 'NO WEAPON SELECTED';
      const state = x => tt(x, R.y + R.h - 38, name, w ? out ? 'r' : 'w' : 'n', 'middle', fitSize(name, wide && !direct ? R.w - a - 20 : R.w - 20, 28)) + (w && w.f > 0 ? tt(x, R.y + R.h - 11, out ? 'NONE LEFT' : `${w.a} OF ${w.f}`, out ? 'r' : 'n', 'middle', 20) : '');
      // Safe is hard to miss: nothing can be fired.
      const safe = L.masterArmsOn === false ? (() => { const y = at.y + at.h / 2, x = at.x + at.w / 2; return line(at.x, at.y, at.x + at.w, at.y + at.h, 's-r', 3) + line(at.x + at.w, at.y, at.x, at.y + at.h, 's-r', 3) + box(x - 110, y - 38, 220, 76, 'safebox') + tt(x, y - 10, 'MASTER ARM', 'w', 'middle', 22) + tt(x, y + 26, 'SAFE', 'r', 'middle', 34); })() : '';
      if (!wide) return cm(R.x + R.w / 2 - 158, R.y + 4, 100) + state(R.x + R.w / 2) + (direct ? '' : names(R.x, R.y + 130, R.w * 0.42, R.h - 220)) + safe;
      if (direct) return cm(R.x + (R.w - 316) / 2, R.y + 2, hh) + state(R.x + R.w / 2) + safe;
      return names(R.x, R.y, a, R.h) + (R.w - a > 330 ? cm(R.x + a + (R.w - a - 316) / 2 + 8, R.y + 2, hh) : '') + state(R.x + a + (R.w - a) / 2 + 8) + safe;
    },
    art: (s, R, d) => {
      const { w, at } = weaponArea(R, d);
      return w ? [{ key: 'weapon', url: '/weapon?name=' + encodeURIComponent(w.n), fit: at, turn: at.h > at.w * 1.1 }] : [];
    },
    rk: (s, d) => [{ c: 'WPN', f: k => d.live.stepWeapon(k) }],
  };
  // How WPN divides its rectangle. The list of names only shows when the weapons have no buttons of their
  // own. `at` is where the selected weapon's picture goes.
  function weaponArea(R, d) {
    const items = d.live.loadout(), w = items.find(x => x.n === d.live.get('loadout').selWeapon) || null;
    const direct = d.n('wpn') > 2, wide = R.h < R.w * 0.75, hh = Math.min(100, R.h * 0.28), a = Math.max(300, R.w * 0.46);
    const left = direct ? 0 : wide ? a + 8 : R.w * 0.46, top = wide ? hh + 10 : 120;
    return { w, items, direct, wide, hh, a, at: { x: R.x + left, y: R.y + top, w: R.w - left, h: Math.max(20, R.h - top - 70) } };
  }

  // ── Mission ─────────────────────────────────────────────────────────────────────────────
  const scrollGroup = d => {
    const to = where => () => d.post('cougar-scroll', { to: where }), up = act('▲ UP', to('up'), { k: '▲' }), down = act('▼ DOWN', to('down'), { k: '▼' });
    return G('scroll', 'SCROLL', 'lrbt', [[up, down], [act('TOP', to('top')), up, down, act('END', to('end'))]], { late: true });
  };
  const scrollRk = d => ({ c: 'SCROLL', f: k => d.post('cougar-scroll', { to: k < 0 ? 'up' : 'down' }) });
  PAGES.akf = {
    init: { view: 'BOTH', compact: true },
    groups: (s, d) => {
      const show = v => () => { s.view = v; d.post('cougar-akf-view', { view: v }); };
      return [scrollGroup(d), G('view', 'SHOW', 'tblr', [[act('SHOW', show({ BOTH: 'ALL', ALL: 'MINE', MINE: 'BOTH' }[s.view]), { s: s.view.toLowerCase() })], ['ALL', 'BOTH', 'MINE'].map(v => ({ t: v, cur: s.view === v, go: show(v) }))]),
        G('cmp', 'COMPACT', 'rltb', [[{ t: 'COMPACT', k: 'CMPCT', on: s.compact, go: () => d.post('akf-compact') }]]), d.links('obj', 'pal', 'bdf', 'mis', 'doc', 'tgt')];
    },
    rk: (s, d) => [scrollRk(d)],
  };
  PAGES.pal = { groups: (s, d) => [d.links('bdf', 'akf', 'obj', 'mis', 'doc', 'map')] };
  PAGES.bdf = { groups: (s, d) => [d.links('pal', 'akf', 'obj', 'mis', 'doc', 'map')] };
  PAGES.mis = { groups: (s, d) => [scrollGroup(d), d.links('obj', 'map', 'doc', 'akf', 'pal', 'bdf')], rk: (s, d) => [scrollRk(d)] };

  // The squad's fuel and munitions, for its leader. Everyone else gets no data from the game.
  const flight = d => { const st = (d.live.list('squad') || {}).state; return st && st.role === 'leader' && d.live.stat ? d.live.stat.buildRows(st, d.live.list('stat')) : null; };
  const FUEL = { low: 'r', warn: 'a', none: 'n' };
  PAGES.stat = {
    init: { id: '' },
    opened: d => d.live.load('squad', 'stat'),
    groups: (s, d) => {
      const rows = flight(d) || [], at = Math.max(0, rows.findIndex(r => r.id === s.id)), go = k => { const r = rows[lim(at + k, 0, rows.length - 1)]; if (r) s.id = r.id; };
      const pick = G('pick', 'PILOT', 'lrbt', [[act('▲ UP', () => go(-1), { k: '▲' }), act('▼ DOWN', () => go(1), { k: '▼' })],
        ...(rows.length > 2 ? [rows.map((r, i) => ({ t: String(r.name).toUpperCase(), k: 'P' + (i + 1), cur: i === at, go: () => { s.id = r.id; } }))] : [])]);
      return [...(rows.length ? [pick] : []), d.links('sqd', 'td', 'tgt', 'map', 'rdr', 'inbox')];
    },
    draw: (s, R, d) => {
      const rows = flight(d), mid = (t, y, c = 'w', z = 30) => tt(R.x + R.w / 2, R.y + R.h / 2 + y, t, c, 'middle', fitSize(t, R.w - 20, z));
      if (!rows) return d.live.list('squad') ? mid('ONLY A SQUAD LEADER GETS THIS', -8) + mid('SQUAD is where a squad is made', 28, 'n', 24) : mid('READING FROM THE GAME', 0, 'n');
      const S = d.live.stat, at = Math.max(0, rows.findIndex(r => r.id === s.id)), who = rows[at], arms = who.weapons, lines = Math.max(1, Math.ceil(arms.length / 2));
      // A heading, the pilots, the total, and then what the picked pilot carries, where there's room for it.
      const lh = lim(R.h / (rows.length + lines + 3.2), 32, 56), z = Math.min(26, lh * 0.56, R.w / 34), n = Math.min(rows.length, Math.max(1, Math.floor(R.h / lh - 1.8))), first = lim(at - n + 2, 0, rows.length - n);
      const X = f => R.x + R.w * f, cols = S.CATEGORIES.map((c, i) => [c, X(0.62 + i * 0.115)]);
      const row = (r, y, name, c) => {
        const b = y + lh * 0.68, tone = FUEL[S.fuelClass(r.fuel)] || 'g', cell = q => !q.full ? ['—', 'n'] : !q.ammo ? ['0', 'r'] : null;
        return tt(R.x + 8, b, name, c, 'start', fitSize(name, R.w * 0.28, z)) + (r.fuel === null ? '' : box(X(0.31), y + lh * 0.34, R.w * 0.1, lh * 0.32) + box(X(0.31), y + lh * 0.34, R.w * 0.1 * lim(r.fuel / 100, 0, 1), lh * 0.32, 'f-' + tone)) +
          tt(X(0.515), b, r.fuel === null ? '—' : r.fuel + '%', tone, 'end', z) + cols.map(([k, x]) => { const q = r.sums[k.id], [t, tc] = cell(q) || [k.pct ? S.gunPct(q) + '%' : `${q.ammo}/${q.full}`, 'g']; return tt(x, b, t, tc, 'middle', z); }).join('');
      };
      const top = R.y + lh * 0.7, sum = top + n * lh, last = sum + lh, more = Math.floor((R.y + R.h - last - lh) / (lh * 0.85));
      const head = tt(R.x + 8, R.y + lh * 0.5, 'PILOT', 'n', 'start', z * 0.8) + tt(X(0.515), R.y + lh * 0.5, 'FUEL', 'n', 'end', z * 0.8) + cols.map(([k, x]) => tt(x, R.y + lh * 0.5, k.label, 'n', 'middle', z * 0.8)).join('');
      const list = rows.slice(first, first + n).map((r, i) => {
        const y = top + i * lh;
        return (r.id === who.id ? box(R.x, y + 2, R.w, lh - 4, 'pickrow') : '') + row(r, y, String(r.name).toUpperCase(), !r.aircraft ? 'n' : r.self ? 'a' : 'w') + line(R.x, y + lh, R.x + R.w, y + lh, 'track', 1);
      }).join('');
      const label = `${who.name}, ${who.aircraft || 'NO AIRCRAFT'}`.toUpperCase();
      const carried = more < 1 ? '' : tt(R.x + 8, last + lh * 0.75, label, 'n', 'start', fitSize(label, R.w - 16, z * 0.9)) + arms.slice(0, more * 2).map((w, i) => {
        const x = i % 2 ? X(0.51) : R.x + 8, y = last + lh * (1.6 + (i >> 1) * 0.85), out = w.full && !w.ammo, name = String(w.name).toUpperCase();
        return tt(x, y, name, out ? 'r' : 'w', 'start', fitSize(name, R.w * 0.33, z * 0.9)) + (w.full ? tt(x + R.w * 0.46, y, `${w.ammo}/${w.full}`, out ? 'r' : 'g', 'end', z * 0.9) : '');
      }).join('');
      return head + list + row(S.buildTotal(rows), sum, 'SQUAD', 'c') + line(R.x, sum, R.x + R.w, sum, 's-n', 2) + carried;
    },
  };

  // Objectives are remembered by name: their order changes as they're completed.
  const goals = d => d.live.get('obj').items || [];
  const DONE = 2;
  PAGES.obj = {
    init: { i: 0, shut: [] },
    groups: (s, d) => {
      const list = goals(d), n = list.length, names = list.map(o => o.n), flip = o => { const i = s.shut.indexOf(o.n); if (i < 0) s.shut.push(o.n); else s.shut.splice(i, 1); };
      s.i = lim(s.i, 0, Math.max(0, n - 1));
      const o = list[s.i], all = names.every(x => s.shut.includes(x)), word = o && s.shut.includes(o.n) ? 'UNFOLD' : 'FOLD';
      return [G('pick', 'OBJECTIVE', 'lrbt', [[act('▲ UP', () => { s.i = Math.max(0, s.i - 1); }, { k: '▲' }), act('▼ DOWN', () => { s.i = Math.min(n - 1, s.i + 1); }, { k: '▼' }), act(word, () => { if (o) flip(o); }, { k: 'FOLD' })],
        ...(n > 3 ? [list.map((x, i) => ({ t: `${i + 1} ${String(x.n).split(' ').slice(-1)[0].toUpperCase().slice(0, 9)}`, k: 'OBJ' + (i + 1), on: !s.shut.includes(x.n), go: () => { s.i = i; flip(x); } }))] : [])]),
        G('all', 'ALL', 'tblr', [[act(all ? 'OPEN ALL' : 'FOLD ALL', () => { s.shut = all ? [] : [...names]; }, { k: 'ALL' })]], { opt: true }), d.links('mis', 'map', 'akf', 'pal', 'bdf', 'doc')];
    },
    draw: (s, R, d) => {
      const m = d.live.get('obj'), list = goals(d);
      if (!list.length) return tt(R.x + R.w / 2, R.y + R.h / 2, m.present ? 'NO OBJECTIVES' : 'NOT AVAILABLE', 'n', 'middle', 30);
      const far = km => { const v = m.metric ? km : km * 0.539957; return v.toFixed(v >= 10 ? 0 : 1) + (m.metric ? ' km' : ' nm'); };
      const rows = list.flatMap((o, i) => [{ i, o, p: o.pos && o.pos.length === 1 ? o.pos[0] : null }, ...(s.shut.includes(o.n) || !o.pos || o.pos.length < 2 ? [] : o.pos.map(p => ({ i, p })))]);
      const lh = lim(R.h / Math.max(rows.length, 6), 35, 58), n = Math.floor(R.h / lh), at = rows.findIndex(r => r.o && r.i === s.i), top = lim(at - 1, 0, Math.max(0, rows.length - n)), z = Math.min(27, lh * 0.56, R.w / 34), pick = d.n('pick') === 3;
      return rows.slice(top, top + n).map((r, j) => {
        const y = R.y + j * lh, b = y + lh * 0.66, o = r.o, done = o && o.s === DONE, name = o ? `${r.i + 1} ${String(o.n || '').toUpperCase()}` : String(r.p.n || '').toUpperCase(), nz = fitSize(name, R.w * 0.53 - (o ? 8 : 40), o ? z : z * 0.9);
        return (pick && o && r.i === s.i ? box(R.x, y + 2, R.w, lh - 4, 'pickrow') : '') + tt(R.x + (o ? 8 : 40), b, name, done ? 'n' : o ? 'w' : 'g', 'start', nz) +
          (o ? done ? tt(R.x + R.w * 0.55, b, 'DONE', 'n', 'start', z * 0.85) : box(R.x + R.w * 0.55, y + lh * 0.34, R.w * 0.15, lh * 0.3) + box(R.x + R.w * 0.55, y + lh * 0.34, R.w * 0.15 * lim(o.p || 0, 0, 1), lh * 0.3, 'f-g') : '') +
          (r.p ? tt(R.x + R.w * 0.8, b, r.p.g || '—', 'g', 'middle', z * 0.9) + tt(R.x + R.w - 6, b, far(r.p.r || 0), 'w', 'end', z * 0.9) : '') + line(R.x, y + lh, R.x + R.w, y + lh, 'track', 1);
      }).join('');
    },
    rk: (s, d) => [{ c: 'MOVE', f: k => { s.i = lim(s.i + k, 0, Math.max(0, goals(d).length - 1)); } }],
  };

  // Documents. `z` is 0 the whole page, 1 as wide as the glass, 2 closer.
  const ZOOMS = ['WHOLE', 'WIDTH', 'CLOSE'];
  const docUrl = name => '/doc-image?name=' + encodeURIComponent(name);
  function sheet(s, R, d) {
    const name = s.name, size = name && d.live.sizeOf(docUrl(name));
    if (!size) return null;
    const { w, h } = size, whole = Math.min(R.w / w, R.h / h), k = s.z === 0 ? whole : R.w / w * (s.z === 2 ? 1.6 : 1), W = w * k, H = h * k;
    return { x: W <= R.w ? R.x + (R.w - W) / 2 : R.x - (W - R.w) * s.x, y: H <= R.h ? R.y + (R.h - H) / 2 : R.y - (H - R.h) * s.y, w: W, h: H };
  }
  PAGES.doc = {
    init: { name: '', z: null, x: 0.5, y: 0 },
    opened: d => d.live.load('docs'),
    groups: (s, d) => {
      s.z ??= d.size === 100 ? 0 : 1;
      const files = d.live.list('docs') || [];
      if (!files.includes(s.name)) s.name = files[0] || '';
      const open = i => { s.name = files[(i + files.length) % files.length] || ''; s.y = 0; }, at = files.indexOf(s.name), none = files.length ? '' : 'THERE ARE NO DOCUMENTS';
      const zoom = k => () => { s.z = lim(s.z + k, 0, 2); };
      return [G('move', 'MOVE', 'lrbt', [[act('▲ UP', () => { s.y = Math.max(0, s.y - 0.2); }, { k: '▲' }), act('▼ DOWN', () => { s.y = Math.min(1, s.y + 0.2); }, { k: '▼' })]]),
        G('zoom', 'ZOOM', 'rlbt', [[act('ZOOM +', zoom(1), { k: 'Z+' }), act('ZOOM −', zoom(-1), { k: 'Z−' })], ZOOMS.map((t, z) => ({ t, cur: s.z === z, go: () => { s.z = z; } }))]),
        G('file', 'FILE', 'btlr', [[act('FILE −', () => open(at - 1), { k: 'F−', dis: none }), act('FILE +', () => open(at + 1), { k: 'F+', dis: none })],
          ...(files.length > 2 ? [files.map((f, i) => ({ t: f.replace(/\.\w+$/, '').split(/[-_ ]/)[0].toUpperCase(), k: 'DOC' + (i + 1), cur: i === at, go: () => open(i) }))] : [])], { fold: true, late: true }),
        G('pan', 'PAN', 'btlr', [[act('◀ LEFT', () => { s.x = Math.max(0, s.x - 0.25); }, { k: '◀' }), act('RIGHT ▶', () => { s.x = Math.min(1, s.x + 0.25); }, { k: '▶' })]], { opt: s.z !== 2 }), d.links('map', 'mis', 'obj', 'akf')];
    },
    art: (s, R, d) => s.name ? [Object.assign({ key: 'doc', url: docUrl(s.name) }, sheet(s, R, d) || { x: 0, y: 0, w: 0, h: 0 })] : [],
    draw: (s, R, d) => {
      if (!s.name) return tt(R.x + R.w / 2, R.y + R.h / 2, d.live.list('docs') ? 'NO DOCUMENTS IN THE FOLDER' : 'READING THE FOLDER', 'n', 'middle', 26);
      const q = sheet(s, R, d);
      return q && q.h > R.h ? box(R.x + R.w - 8, R.y, 8, R.h, 'dimbar') + box(R.x + R.w - 8, R.y + (R.h - R.h * R.h / q.h) * s.y, 8, R.h * R.h / q.h, 'f-g') : '';
    },
    rk: s => [{ c: 'MOVE', f: k => { s.y = lim(s.y + k * 0.2, 0, 1); } }, { c: 'ZOOM', f: k => { s.z = lim(s.z + k, 0, 2); } }],
  };

  // A page that an extension adds. Its buttons only lead away from it: the toolkit can't know what it does.
  const extension = () => ({ groups: (s, d) => [d.links('ext', 'map', 'rdr', 'rwr', 'wpn', 'tgt')] });

  // The menu as a page (cougar-menu.js): what a window shows until a page is chosen.
  PAGES.main = { menu: true, groups: () => [] };

  const NAMES = { main: 'MAIN', rdr: 'FCR', hsd: 'HSD', rwr: 'RWR', tgp: 'TGP', tgt: 'TAC', wpn: 'WPN', map: 'MAP', rtd: 'RTD', spd: 'SPD', adi: 'ADI', hsi: 'HSI', avn: 'ENG', fuel: 'FUEL', afm: 'SYS', akf: 'AKF', obj: 'OBJ', mis: 'MIS', pal: 'PAL', bdf: 'BDF', doc: 'DOC',
    inbox: 'INBOX', sqd: 'SQUAD', td: 'TD', stat: 'STAT', modes: 'MODES', ext: 'EXTRAS', hud: 'HUD', key: 'KEYS', lyt: 'LAYOUTS', set: 'SETTINGS', ui: 'THEMES', mapcfg: 'MAP CFG', tgpcfg: 'TGP CFG', wpt: 'ROUTES', sel: 'SEL' };

  const api = { PAGES, NAMES, REPEAT, extension, seat };
  if (node) module.exports = api; else root.CougarPages = api;
})(typeof self !== 'undefined' ? self : this);
