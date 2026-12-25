// What the COUGAR layout's TAC page remembers about every enemy (docs/cougar-mfd.md, TAC): where it is or
// was last seen, how it moves, what it's doing to the player, and its threat score. Pure: no DOM, so
// cougar-tac-model.test.js pins it in Node. Needs cougar-tac-data.js and cougar-tac-shooter.js.
//
// It reads the telemetry frame. Each value the plugin doesn't send has a fallback here, and a value that
// starts to arrive replaces its fallback without a change.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Data = node ? require('./cougar-tac-data.js') : root.CougarTacData;
  const Shooter = node ? require('./cougar-tac-shooter.js') : root.CougarTacShooter;

  // The threat score. An enemy joins at `add` and leaves at `drop`, so it can't flicker. The score loses
  // `loss` of itself every second, so it settles where that equals what the enemy earns. A dismissal
  // clears it, keeps it at 0 for `gone` seconds, and takes `cut` off what the enemy earns after that,
  // down to `floor`. Dismissals are forgotten `forget` seconds after the last one.
  const TH = { add: 50, drop: 20, hot: 100, loss: 0.2, gone: 30, cut: 0.1, floor: 0.1, forget: 300 };
  // Points a second. Only the highest of msl, lock and track counts: they're steps of one attack.
  // Points for weapons are in cougar-tac-data.js.
  const PT = { msl: 120, lock: 20, track: 14, jam: 18, near: 5, speed: 1, closing: 3 };
  const FAR = 20000;       // meters at which distance stops earning points
  const FAST = 2000 / 3.6; // m/s at which speed and closing speed earn all of theirs
  const DRIFT = 5000;      // meters an unseen enemy may have moved before its position means nothing
  const FAINT = 0.45;      // opacity at that point
  const STEP = 20;         // points per color
  const HEAT = ['w', 'y', 'a', 'h', 'r'];
  const SMOOTH = 1;        // seconds over which speeds are averaged
  const TICK = 0.1;        // seconds per scoring step
  const RADAR_KINDS = ['RDR', 'R_SAM'];

  const lim = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const heat = function (score) { return HEAT[Math.min(HEAT.length - 1, Math.floor(score / STEP))]; };
  const hundreds = function (score) { return lim(Math.ceil(score / TH.hot) - 1, 0, 3); };
  const share = function (n) { return Math.max(TH.floor, 1 - TH.cut * n); };
  const fresh = function () { return { score: 0, on: false, out: 0, n: 0, since: 0, seq: 0 }; };

  // The kind of contact, which decides its symbol and the tasks it belongs to.
  function kindOf(c) {
    if (c.c === 'a' || (!c.c && c.ac)) return 'air';
    if (c.c === 's') return 'ship';
    if (['AAA', 'IR_SAM', 'R_SAM', 'RDR'].indexOf(String(c.k || '').toUpperCase()) >= 0) return 'sam';
    return c.c === 'b' ? 'bld' : 'gnd';
  }

  // How much a position still counts, and how visible it is.
  const trust = function (e) { return e.lost ? lim(1 - e.drift / DRIFT, 0, 1) : 1; };
  const faded = function (e) { return e.lost ? 1 - (1 - FAINT) * lim(e.drift / DRIFT, 0, 1) : 1; };

  function pointsFor(e) {
    // Something on the ground without a weapon against aircraft, such as a radar station, can watch the
    // player but not attack.
    const t = trust(e), w = e.weapon.points, armed = e.kind === 'air' || w >= 0;
    return Math.max(0, (e.msl ? PT.msl : !armed ? 0 : e.lock ? PT.lock : e.track ? PT.track : 0) + (e.jam ? PT.jam : 0) + (w > 0 ? w * t : w) +
      t * (PT.near * lim(1 - e.dist / FAR, 0, 1) + PT.speed * lim(e.speed / FAST, 0, 1) + PT.closing * lim(e.closing / FAST, 0, 1)));
  }
  function scoreStep(m, points, dt) {
    if (m.n && (m.since += dt) >= TH.forget) m.n = 0;
    if (m.out > 0) { m.out = Math.max(0, m.out - dt); m.score = 0; return; }
    m.score += (points * share(m.n) - TH.loss * m.score) * dt;
    if (m.score >= TH.add) m.on = true; else if (m.score <= TH.drop) m.on = false;
  }

  function createModel() {
    let enemies = new Map(), mem = new Map(), last = null, own = { x: 0, z: 0, hdg: 0 }, seq = 0, player = null;
    let tracker = Shooter.createTracker(), missiles = [], jammed = false, metric = true;

    function reset() { enemies = new Map(); mem = new Map(); last = null; tracker = Shooter.createTracker(); missiles = []; }
    function memo(id) { if (!mem.has(id)) mem.set(id, fresh()); return mem.get(id); }

    // Takes a frame and a time in seconds.
    function update(frame, now) {
      if (!frame || frame.ping || !frame.world) return;
      // A new aircraft starts with no scores and no dismissals.
      if (player !== null && frame.playerId && frame.playerId !== player) reset();
      if (frame.playerId) player = frame.playerId;
      if (last !== null && now < last) reset();
      const dt = last === null ? 0 : Math.min(now - last, 2);
      last = now;
      own = { x: frame.world.x, z: frame.world.z, y: frame.world.y, hdg: frame.hdg || 0 };
      metric = frame.metric !== false;
      // Only the jamming signal starts this. It doesn't matter whether positions still arrive.
      jammed = !!(frame.pjam || frame.pjm);
      const blind = !!frame.pjam;
      const sent = Data.read(frame);
      const tiers = new Map((frame.rwr || []).map(function (r) { return [r.id, r.tr]; }));
      missiles = tracker.update(frame, now, sent.missiles);
      const shooters = new Set(missiles.filter(function (m) { return m.by !== null; }).map(function (m) { return m.by; }));

      const here = new Set();
      (frame.contacts || []).forEach(function (c) {
        if (!c || c.f !== 2 || c.c === 'm' || !c.id) return;
        here.add(c.id);
        let e = enemies.get(c.id);
        if (!e) { e = { id: c.id, speed: 0, closing: 0, drift: 0, turn: 0 }; enemies.set(c.id, e); }
        const d = Math.hypot(c.x - own.x, c.z - own.z);
        // Speeds come from how positions change, unless the plugin sends them.
        if (dt > 0 && e.x !== undefined && !e.lost && !c.st) {
          const k = Math.min(1, dt / SMOOTH);
          e.speed += (Math.hypot(c.x - e.x, c.z - e.z) / dt - e.speed) * k;
          e.closing += ((e.flat - d) / dt - e.closing) * k;
        }
        Object.assign(e, { name: String(c.t || '').trim(), kind: kindOf(c), sub: String(c.k || '').toUpperCase(), x: c.x, z: c.z, h: c.h, c: c.c || (c.ac ? 'a' : ''), flat: d, locked: !!c.tg, stale: !!c.st, raw: c });
      });
      enemies.forEach(function (e, id) {
        // Gone from the picture. While it's jammed the plugin sends no enemies, so they stay as last seen.
        if (!here.has(id)) { if (!blind) { enemies.delete(id); return; } e.stale = true; }
        const known = sent.contact(e), tier = tiers.has(id) ? tiers.get(id) : -1;
        if (known.speed !== null) e.speed = known.speed;
        if (known.closing !== null) e.closing = known.closing;
        const up = known.alt !== null && typeof own.y === 'number' ? known.alt - own.y : 0;
        e.dist = Math.hypot(e.x - own.x, e.z - own.z, up);
        e.flat = Math.hypot(e.x - own.x, e.z - own.z);
        e.lost = e.stale;
        e.drift = !e.lost ? 0 : Math.min(DRIFT, known.seen !== null ? e.speed * known.seen : e.drift + e.speed * dt);
        // Near enough to see it, with nothing in the way, and it isn't there.
        if (e.lost && known.clear && known.sight !== null && e.dist <= known.sight) e.drift = DRIFT;
        e.old = e.lost && e.drift >= DRIFT;
        e.search = tier === 0; e.track = tier === 1; e.lock = tier === 2;
        e.jam = known.jamming === true || (!!frame.pjb && frame.pjb === id);
        e.msl = shooters.has(id);
        const usual = Data.typical(e.name, e.sub);
        const guided = usual && usual.missiles.some(function (m) { return Data.MISSILES[m][1] !== 'IR'; });
        e.radar = known.radar !== null ? known.radar : e.radar || tier >= 0 || RADAR_KINDS.indexOf(e.sub) >= 0 || !!guided;
        const away = Data.facingAway({ c: e.c, st: e.lost, h: e.h, x: e.x, z: e.z }, own);
        e.weapon = Data.weaponPoints(known, e.name, e.dist, e.closing, away, e.sub);
        e.range = !e.lost && e.weapon.inRange;
        e.far = !e.lost && !e.range && e.weapon.points > 0;
        // It could have come close enough, or nobody knows what it carries.
        e.maybe = e.lost ? Data.weaponPoints(known, e.name, Math.max(0, e.dist - e.drift), e.closing, false, e.sub).inRange
          : !usual && known.missiles === null && known.gun === null && (e.kind === 'air' || e.kind === 'sam');
        const m = memo(id), was = m.on, p = pointsFor(e);
        for (let t = 0; t < dt - 1e-6; t += TICK) scoreStep(m, p, Math.min(TICK, dt - t));
        if (m.on && !was) m.seq = ++seq;
        e.m = m;
      });
      mem.forEach(function (m, id) { if (!enemies.has(id)) mem.delete(id); });
    }

    return {
      update: update, reset: reset,
      list: function () { return Array.from(enemies.values()); },
      get: function (id) { return enemies.get(id) || null; },
      threats: function () { return Array.from(enemies.values()).filter(function (e) { return e.m.on; }).sort(function (a, b) { return a.m.seq - b.m.seq; }); },
      dismiss: function (id) { const m = memo(id); m.n++; m.since = 0; m.on = false; m.score = 0; m.out = TH.gone; },
      own: function () { return own; },
      missiles: function () { return missiles; },
      jammed: function () { return jammed; },
      metric: function () { return metric; },
      time: function () { return last || 0; },
    };
  }

  // What the selected weapon is for, by its name: 'air', 'ship', 'sam' (radars and air defenses), 'any'
  // (guns) or 'gnd'. The telemetry has no such field.
  function weaponKind(w) {
    const n = String(w && w.n || '');
    if (Data.MISSILES[n] || Object.keys(Data.MISSILES).some(function (m) { return n.indexOf(m.split(' ')[0]) === 0; })) return 'air';
    if (/^(AAM|IRM|MMR|RAM|AIR)-/i.test(n)) return 'air';
    if (/ARAD|\bARM\b|HARM|anti-?rad/i.test(n)) return 'sam';
    if (/AShM|anti-?ship|torpedo/i.test(n)) return 'ship';
    if (/mm\b|cannon|gun|gatling|autocannon/i.test(n)) return 'any';
    return 'gnd';
  }
  function canHit(w, e) {
    const k = weaponKind(w);
    if (k === 'any') return true;
    if (k === 'gnd') return e.kind !== 'air';
    return e.kind === k;
  }

  const api = { TH: TH, PT: PT, DRIFT: DRIFT, STEP: STEP, HEAT: HEAT, createModel: createModel, pointsFor: pointsFor, scoreStep: scoreStep, fresh: fresh,
                share: share, trust: trust, faded: faded, heat: heat, hundreds: hundreds, kindOf: kindOf, weaponKind: weaponKind, canHit: canHit };
  if (node) module.exports = api; else root.CougarTacModel = api;
})(typeof self !== 'undefined' ? self : this);
