/* The game's side of the COUGAR layout's commands, for the dev server only. tools/serve_web.py puts it
   into /cougar and nowhere else, and it isn't part of the mod.

   The dev server has no game, so it drops the commands only a game can carry out (locks, switches,
   weapons, the HUD, routes). A button then looks broken when it works. This applies those commands to the
   fake telemetry (preview-mock.js) and to the lists the dialogues read. Everything lasts until the page
   reloads. Commands the dev server does carry out (keybinds, squad, themes, layouts, presets) only pass
   through.

   It doesn't check what the game would refuse, so a button that works here still needs a check in game. */
(function () {
  const realFetch = window.fetch.bind(window);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const newId = p => p + Math.random().toString(36).slice(2, 10);
  let grid = null;
  import('/assets/services/telemetry-source.js').then(m => { grid = m; }).catch(() => {});

  // The live frame: __setFrame changes it and returns it. null until the telemetry frame has loaded.
  function frame() {
    const tap = document.getElementById('map-tap'), w = tap && tap.contentWindow;
    try { return w && w.__setFrame ? w.__setFrame({}) : null; } catch (e) { return null; }
  }

  // ── Locks ───────────────────────────────────────────────────────────────────────────────
  // The target list, in the order it was locked. The mock sorts from a copy it took at the start, so
  // keep() puts this one back whenever the mock has replaced it.
  let locks = null, shown = null, sorted = '';
  const list = F => locks || (locks = [...(F.targets || [])]);
  function keep() {
    const F = frame();
    if (!F || !locks) return;
    const by = (F.tgtSort || '') + F.tgtSortDir;
    if (F.targets === shown && by === sorted && shown.length === locks.length) return;
    const src = t => t.st ? 'STALE' : t.dl ? 'DATALINK' : 'SENSOR', val = { n: t => String(t.n).toLowerCase(), src, r: t => t.r }[F.tgtSort];
    sorted = by;
    shown = F.targets = !val ? [...locks] : [...locks].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (F.tgtSortDir || 1));
  }
  setInterval(keep, 100);
  const places = F => [F.contacts, F.rdr && F.rdr.items, F.hsd && F.hsd.items].filter(Array.isArray);
  function lock(F, id, on) {
    let c = null;
    places(F).forEach(l => l.forEach(x => { if (x.id === id) { x.tg = on ? 1 : 0; c = c || x; } }));
    const all = list(F).filter(t => t.id !== id), at = F.world || { x: 0, z: 0 };
    if (on && c) all.push({ id, n: c.t || c.n, g: grid ? grid.gridLabel(c.x, c.z, F.map) : '', r: Math.hypot(c.x - at.x, c.z - at.z) / 1000, f: c.f === undefined ? 2 : c.f, st: !!c.st, dl: !!c.dl });
    locks = all;
    F.lockedTargetIds = (F.lockedTargetIds || []).filter(x => x !== id);
    if (on) F.lockedTargetIds.push(id);
    if (!on && F.focusedTargetId === id) F.focusedTargetId = 0;
    keep();
  }
  function unlock(F, which) {
    const gone = new Set(list(F).filter(which).map(t => t.id));
    places(F).forEach(l => l.forEach(x => { if (x.tg && (gone.has(x.id) || which(x))) { x.tg = 0; gone.add(x.id); } }));
    locks = locks.filter(t => !gone.has(t.id));
    F.lockedTargetIds = (F.lockedTargetIds || []).filter(id => !gone.has(id));
    if (gone.has(F.focusedTargetId)) F.focusedTargetId = 0;
    keep();
  }

  // ── The lists the dialogues read ────────────────────────────────────────────────────────
  // Read from the dev server once, then changed here.
  const kept = {};
  const LISTS = ['/hud-options', '/rates-config', '/wpt-options'];
  const read = url => kept[url] || (kept[url] = realFetch(url, { cache: 'no-store' }).then(r => r.json()));

  const RATE = { tgp: 'tgpHz', contact: 'contactHz', fast: 'fastHz' };
  function rates(d, m) {
    if (m.hz !== undefined) d[RATE[m.group] || 'fastHz'] = m.hz;
    else if (/^(tgpResolution|tgpQuality)$/.test(m.group)) d.tgpResolution = m.wname;
    else if (m.group === 'tgpJpegQuality') d.tgpJpegQuality = m.wname;
    else if (m.group === 'mapContactOpacity') d.mapContactOpacity = m.index;
    else if (m.group === 'mapFilteredContacts') d.mapFilteredContacts = m.wname;
    else d[m.group] = m.wname === 'on' || !!m.on;
  }
  function hud(d, m) {
    if (m.cmd === 'hud.mode') d.mode = m.index;
    else if (m.cmd === 'declutter.set') d.declutter[m.group] = !!m.on;
    else if (m.group === 'category') d.categories[m.index] = !!m.on;
    else { const x = (m.group === 'building' ? d.buildings : d.vehicles)[m.index]; if (x) x.on = !!m.on; }
  }

  // Routes and steer points, by the rules of RouteStore.cs.
  function routes(d, m) {
    const c = m.cmd.slice(4), find = id => d.routes.find(r => r.id === id), active = () => find(d.activeRouteId), r = m.bind ? find(m.bind) : active(), pts = r && r.waypoints;
    const steer = d.steerPoints, stp = steer.find(p => p.id === m.bind), step = (n, at, k) => ((at + k) % n + n) % n;
    const guide = id => { d.activeSteerPointId = id; };
    const addSteer = p => { if (d.replaceSteerPoint) steer.length = 0; steer.push(p); if (!active()) guide(p.id); };
    const nextWaypoint = k => { const a = active(); if (a) a.nextIndex = lim(a.nextIndex + k, 0, a.waypoints.length); };
    const nextSteer = k => { if (steer.length) guide(steer[step(steer.length, Math.max(0, steer.findIndex(p => p.id === d.activeSteerPointId)), k)].id); };
    const addWaypoint = () => {
      let a = active();
      if (!a) { a = { id: newId('r_'), name: 'ROUTE ' + (d.routes.length + 1), nextIndex: 0, sharedBy: '', waypoints: [] }; d.routes.push(a); d.activeRouteId = a.id; }
      a.waypoints.push({ id: newId('w_'), name: m.wname || '', x: m.wx, z: m.wz });
    };
    const steerHere = () => addSteer({ id: newId('s_'), name: m.wname || '', x: m.wx, z: m.wz, sharedBy: '', sharedWithSquad: false });
    const take = (key, add) => { const p = (d[key] || []).find(x => x.id === m.bind); d[key] = (d[key] || []).filter(x => x !== p); if (p && add) add(p); };
    const own = r && !r.sharedBy;
    const DO = {
      create: () => { const n = { id: newId('r_'), name: m.wname || 'ROUTE ' + (d.routes.length + 1), nextIndex: 0, sharedBy: '', waypoints: [] }; d.routes.push(n); d.activeRouteId = n.id; },
      rename: () => { if (r) r.name = m.wname; },
      delete: () => { d.routes = d.routes.filter(x => x !== r); if (r && r.id === d.activeRouteId) d.activeRouteId = null; },
      'set-active': () => { d.activeRouteId = m.bind || null; },
      clear: () => { d.routes = []; d.activeRouteId = null; },
      'reset-route': () => { if (r) r.nextIndex = 0; },
      'rename-waypoint': () => { if (own && pts[m.index]) pts[m.index].name = m.wname; },
      'reorder-waypoint': () => { if (own && pts[m.index] && pts[m.n]) pts.splice(m.n, 0, pts.splice(m.index, 1)[0]); },
      'reset-waypoint': () => { if (active()) active().nextIndex = lim(m.index, 0, active().waypoints.length); },
      'remove-waypoint': () => { if (own && pts[m.index]) { pts.splice(m.index, 1); if (m.index < r.nextIndex) r.nextIndex--; } },
      'cycle-route': () => { const n = step(d.routes.length + 1, d.routes.findIndex(x => x.id === d.activeRouteId) + 1, m.index); d.activeRouteId = n ? d.routes[n - 1].id : null; },
      'step-waypoint': () => nextWaypoint(m.index),
      'step-navigation': () => active() ? nextWaypoint(m.index) : nextSteer(m.index),
      'add-waypoint': addWaypoint,
      'add-navigation-point': () => active() ? addWaypoint() : steerHere(),
      'add-steerpoint': steerHere,
      'replace-steerpoint': () => { d.replaceSteerPoint = !!m.on; },
      'rename-steerpoint': () => { if (stp) stp.name = m.wname; },
      'delete-steerpoint': () => { d.steerPoints = steer.filter(p => p !== stp); if (stp && stp.id === d.activeSteerPointId) guide((d.steerPoints[0] || { id: null }).id); },
      'set-active-steerpoint': () => guide(m.bind || null),
      'cycle-steerpoint': () => nextSteer(m.index),
      share: () => { if (r) r.sharedWithSquad = true; },
      'share-steerpoint': () => { if (stp) stp.sharedWithSquad = true; },
      'accept-shared': () => take('pendingShared', p => d.routes.push({ id: p.id, name: p.name, nextIndex: 0, sharedBy: p.fromName, waypoints: Array.from({ length: p.waypointCount }, (_, i) => ({ id: newId('w_'), name: '', x: i * 4000, z: i * 3000 })) })),
      'reject-shared': () => take('pendingShared'),
      'accept-shared-steerpoint': () => take('pendingSharedSteerPoints', p => steer.push({ id: p.id, name: p.name, x: p.x, z: p.z, sharedBy: p.fromName, sharedWithSquad: false })),
      'reject-shared-steerpoint': () => take('pendingSharedSteerPoints'),
    };
    if (DO[c]) DO[c]();
  }

  // ── The aircraft ────────────────────────────────────────────────────────────────────────
  const SWITCH = { radar: 'radar', guns: 'guns', eng: 'ign', assist: 'assist', turret: 'turret', nvg: 'nvg', lights: 'navlt' };
  function filter(F, m, only) {
    const l = (F.tgt || {})[m.group] || [], x = l[m.index];
    if (!x) return;
    if (only) l.forEach(y => { y.on = y === x; }); else x.on = !!m.on;
  }
  const pod = F => F.tgp || (F.tgp = {});
  const GAME = {
    'target.select': (F, m) => lock(F, m.id, true),
    'target.deselect': (F, m) => lock(F, m.id, false),
    'tgt.clear': F => unlock(F, () => true),
    'tgt.clear-stale': F => unlock(F, t => !!t.st),
    'tgt.clear-datalink': F => unlock(F, t => !!t.dl),
    'tgt.set': (F, m) => filter(F, m),
    'tgt.only': (F, m) => filter(F, m, true),
    'tgt.reset': F => ['faction', 'category', 'vehicle'].forEach(g => ((F.tgt || {})[g] || []).forEach(x => { x.on = true; })),
    'tgt.laser': (F, m) => { F.tgt.laser = !!m.on; },
    'tgt.hud': (F, m) => { F.tgt.hud = !!m.on; },
    'avn.toggle': (F, m) => { if (m.group === 'gear') F.gear = F.gear === 'down' ? 'up' : 'down'; else if (SWITCH[m.group]) F[SWITCH[m.group]] = !F[SWITCH[m.group]]; },
    'master-arms.set': (F, m) => { F.masterArmsOn = !!m.on; },
    'combat-mode.set': (F, m) => { F.combatMode = m.group; },
    'weapon.select': (F, m) => { F.selWeapon = m.wname; },
    'cm.deploy': (F, m) => {
      if (m.group === 'jammer') { F.cmCat = 2; F.ewKJ = Math.max(0, F.ewKJ - 1); } else { F.cmCat = 1; F.flares = Math.max(0, F.flares - 1); }
    },
    'tgp.manual-toggle': F => { F.tgpManual = !F.tgpManual; if (!F.tgpManual) pod(F).pointTrack = false; },
    'tgp.point-track': F => { pod(F).pointTrack = !pod(F).pointTrack; },
    'tgp.manual-reset': F => { pod(F).pointTrack = false; },
    'tgp.ir.set': (F, m) => { pod(F).ir = !!m.on; },
    'tgp.view.set': (F, m) => { F.tgpStv = !!m.on; },
    'tgp.slew': F => { F.tgpManual = true; },
  };

  // ── The frame ───────────────────────────────────────────────────────────────────────────
  // There is no joystick here, so letters and digits on the keyboard stand in for the frame's buttons:
  // while a button is asked for, the key pressed is bound to it, and after that the key presses it.
  const rig = { profiles: [], live: { connected: {}, capture: { seq: 0 } } };
  let asked = null, clash = null;
  // It has to come from the telemetry frame, as the game's messages do, or the shell ignores it.
  function tell(type, data) {
    const w = document.getElementById('map-tap').contentWindow;
    new w.Function('m', 'parent.postMessage(m, "*")')({ mfd: true, type, data: JSON.parse(JSON.stringify(data)) });
  }
  const profileOf = n => { let p = rig.profiles.find(x => x.name === n); if (!p) rig.profiles.push(p = { name: n, device: '', deviceName: '', binds: {} }); return p; };
  const captured = o => { rig.live.capture = Object.assign({ seq: rig.live.capture.seq + 1 }, o); tell('cougar-state', rig); };
  function pairUp(n) { Object.assign(profileOf(n), { device: 'keyboard', deviceName: 'KEYBOARD (DEV SERVER)' }); rig.live.connected[n] = true; }
  function bindKey(code, force) {
    const { profile, input } = asked, owner = rig.profiles.flatMap(p => Object.keys(p.binds).filter(i => p.binds[i] === code && !(p.name === profile && i === input)).map(i => ({ profile: p.name, input: i })))[0];
    if (owner && !force) { clash = code; captured({ result: 'conflict', owner }); return; }
    if (owner) delete profileOf(owner.profile).binds[owner.input];
    pairUp(profile);
    profileOf(profile).binds[input] = code;
    const done = asked;
    asked = clash = null;
    captured({ result: 'bound', done });
  }
  const FRAME_DO = {
    arm: m => { asked = { profile: m.wname, input: m.bind }; clash = null; },
    cancel: () => { asked = clash = null; },
    force: () => { if (asked && clash !== null) bindKey(clash, true); },
    set: m => { const b = profileOf(m.wname).binds; if (m.index < 0) delete b[m.bind]; else b[m.bind] = m.index; tell('cougar-state', rig); },
    clear: m => { rig.profiles = rig.profiles.filter(p => p.name !== m.wname); tell('cougar-state', rig); },
  };
  const keysDown = new Set();
  function key(e, down) {
    if (!/^(Key[A-Z]|Digit\d|Numpad\d)$/.test(e.code) || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (down && e.repeat) return;
    if (asked && down) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (asked.input === 'pair') { const done = asked; asked = null; pairUp(done.profile); captured({ result: 'paired', done }); } else bindKey(e.keyCode);
      return;
    }
    if (!down && !keysDown.delete(e.code)) return;
    const hits = rig.profiles.flatMap(p => Object.keys(p.binds).filter(i => p.binds[i] === e.keyCode).map(input => ({ profile: p.name, input, down })));
    if (down && hits.length) keysDown.add(e.code);
    if (hits.length) tell('cougar-press', hits);
  }
  window.addEventListener('keydown', e => key(e, true), true);
  window.addEventListener('keyup', e => key(e, false), true);
  const greet = setInterval(() => { if (frame() && document.readyState === 'complete') { clearInterval(greet); tell('cougar-state', rig); } }, 200);

  // ── Taking the commands ─────────────────────────────────────────────────────────────────
  async function run(m) {
    const F = frame(), cmd = String(m.cmd || '');
    if (F && GAME[cmd]) GAME[cmd](F, m);
    else if (F && cmd.startsWith('cougar.') && FRAME_DO[cmd.slice(7)]) FRAME_DO[cmd.slice(7)](m);
    else if (/^(hud|declutter)\./.test(cmd)) hud(await read('/hud-options'), m);
    else if (cmd === 'rates.set') rates(await read('/rates-config'), m);
    else if (cmd.startsWith('wpt.')) routes(await read('/wpt-options'), m);
    // The spot the pod looks at isn't in the fake data, so the mark goes where the aircraft is.
    else if (F && cmd === 'tgp.mark-steerpoint') routes(await read('/wpt-options'), { cmd: 'wpt.add-steerpoint', wx: F.world.x, wz: F.world.z });
  }
  function take(url, o) {
    const u = String(url && url.url || url);
    if (LISTS.includes(u)) return read(u).then(d => new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } }));
    if (u !== '/command' || !o || !o.body) return null;
    let m = {};
    try { m = JSON.parse(o.body); } catch (e) { return null; }
    return run(m).catch(e => console.error('[cougar-mock]', m.cmd, e)).then(() => realFetch(url, o));
  }
  window.fetch = (url, o) => take(url, o) || realFetch(url, o);
  // The pages on the glass send commands of their own.
  function wrap(f) {
    try {
      const w = f.contentWindow;
      if (f.id === 'map-tap' || !w || w.__cougarMock || !w.document.body) return;
      const own = w.fetch.bind(w);
      w.__cougarMock = true;
      w.fetch = (url, o) => take(url, o) || own(url, o);
    } catch (e) { /* not a page of this server */ }
  }
  setInterval(() => document.querySelectorAll('iframe').forEach(wrap), 300);
})();
