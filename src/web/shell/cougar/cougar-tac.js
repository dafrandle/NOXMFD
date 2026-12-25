// TAC on the COUGAR glass (docs/cougar-mfd.md, TAC): the enemies for one task, drawn over the map around
// the player, each joined by a line to the button that locks it. The player's heading is always at the
// top. What it shows about an enemy comes from tgt/cougar-tac-model.js.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./cougar-draw.js') : root.CougarDraw;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const M = node ? require('./tgt/cougar-tac-model.js') : root.CougarTacModel;
  const { tt, box, pol } = D, { G } = T;

  const TASKS = {
    WEAPON: ['WPN', (e, w) => M.canHit(w, e)],
    THREAT: ['THRT'],
    AIR:    ['AIR', e => e.kind === 'air'],
    SEAD:   ['SEAD', e => e.kind === 'sam'],
    STRIKE: ['STRK', e => e.kind === 'gnd' || e.kind === 'bld'],
    SHIPS:  ['SHIPS', e => e.kind === 'ship'],
  };
  const NM = 1852;
  // Zooming goes in steps of `step`, from one step to `max`. `auto` is what AUTO chooses from.
  const RANGES = { metric: { unit: 1000, name: 'KM', step: 2, max: 80, auto: [5, 10, 15, 20, 30, 40, 60, 80] }, other: { unit: NM, name: 'NM', step: 1, max: 45, auto: [3, 5, 8, 10, 15, 20, 30, 45] } };
  const ranges = d => RANGES[d.live.tac.metric() ? 'metric' : 'other'];
  // AUTO goes to a closer range only when everyone is well inside it, for this long (ms), so an enemy near
  // the edge doesn't make the map jump in and out.
  const INSIDE = 0.85, CALM = 3000;
  // AUTO: the closest range that shows the nearest enemies of the task, as many as there are buttons.
  function autoRange(s, d, found, most) {
    const { auto, unit } = ranges(d), steps = auto.map(v => v * unit), w = selected(d.live), key = [s.task, w && w.n, d.live.tac.metric()].join(), now = d.shell.now();
    const near = found.filter(e => !e.old && e.dist <= steps[steps.length - 1]).map(e => e.dist).sort((a, b) => a - b), need = near[Math.min(most, near.length) - 1];
    const fit = share => { const i = steps.findIndex(v => v * share >= need); return i < 0 ? steps.length - 1 : i; };
    if (s.autoFor !== key) { s.autoFor = key; s.auto = need === undefined ? s.auto ?? 4 : fit(1); s.calm = null; return; }
    if (need === undefined) { s.calm = null; return; }
    if (need > steps[s.auto]) { s.auto = fit(1); s.calm = null; return; }
    const closer = fit(INSIDE);
    if (closer >= s.auto) s.calm = null;
    else if (s.calm === null) s.calm = now;
    else if (now - s.calm >= CALM) { s.auto = closer; s.calm = null; }
  }
  // While the player is jammed, every enemy jumps to a new place twice a second: by up to WILD of its
  // distance, and SIDE radians to the side.
  const WILD = 0.2, SIDE = 0.052;
  const dice = (id, t, n) => { const v = Math.sin((id % 997 + 1) * 78.23 + Math.floor(t * 2) * 12.99 + n * 37.7) * 43758.55; return (v - Math.floor(v)) * 2 - 1; };

  // ── Symbols ─────────────────────────────────────────────────────────────────────────────
  // A contact is a shape. Under its name are two symbols: its radar, and its weapons.
  const n1 = v => (+v).toFixed(1);
  const hollow = art => art.replace(/class="f-(\w)"/, 'class="s-$1" fill="none" stroke-width="2.5"');
  const shapeOf = (k, q, c, turn) => k === 'air' ? `<path d="M0 ${-q * 1.3}L${q} ${q}L0 ${q * 0.5}L${-q} ${q}Z" transform="rotate(${turn.toFixed(0)})" class="f-${c}"/>`
    : k === 'sam' ? `<path d="M0 ${-q * 1.25}L${q * 1.25} 0L0 ${q * 1.25}L${-q * 1.25} 0Z" class="f-${c}"/>`
    : k === 'ship' ? `<path d="M${-q * 1.5} ${-q * 0.5}H${q * 1.5}L${q} ${q * 0.8}H${-q}ZM${-q * 0.5} ${-q * 0.5}v${-q * 0.7}h${q}v${q * 0.7}z" class="f-${c}"/>`
    : k === 'bld' ? `<path d="M${-q} ${q}V${-q * 0.3}L0 ${-q * 1.2}L${q} ${-q * 0.3}V${q}Z" class="f-${c}"/>` : box(-q, -q, 2 * q, 2 * q, 'f-' + c);
  // The glass is redrawn many times a second. An animation that restarted each time would never get
  // going, so each one picks up at the time of day.
  const clock = () => typeof performance !== 'undefined' ? performance.now() : 0;
  const beat = (ms, back = 0) => `style="animation-delay:-${Math.round((clock() + ms - back) % ms)}ms"`;
  // Its radar: a gray ring, a turning one while it searches (yellow) or tracks you (red), or a crosshair
  // when it has locked onto you.
  function radarSign(e, q) {
    const w = (q * 0.17).toFixed(1), hand = `M0 0V${n1(-q)}`;
    if (e.lock) return `<circle r="${n1(q * 0.72)}" class="s-r" stroke-width="${w}"/><path d="M0 ${n1(-q * 1.05)}V${n1(-q * 0.3)}M0 ${n1(q * 1.05)}V${n1(q * 0.3)}M${n1(-q * 1.05)} 0H${n1(-q * 0.3)}M${n1(q * 1.05)} 0H${n1(q * 0.3)}" class="s-r" stroke-width="${w}"/>`;
    const on = e.track ? 'r' : e.search ? 'y' : '';
    if (!on) return `<g opacity=".45"><circle r="${n1(q)}" class="s-n" stroke-width="${w}"/><path d="${hand}" class="s-n" stroke-width="${w}"/></g>`;
    const at = a => `${n1(q * Math.sin(a * Math.PI / 180))} ${n1(-q * Math.cos(a * Math.PI / 180))}`;
    return `<circle r="${n1(q)}" class="s-${on}" stroke-width="${w}"/><g class="m-turn" ${beat(1800)}>${[0.6, 0.4, 0.24, 0.1].map((o, i) => `<path d="M0 0L${at(-30 * i)}A${n1(q)} ${n1(q)} 0 0 0 ${at(-30 * i - 30)}Z" class="f-${on}" opacity="${o}"/>`).join('')}<path d="${hand}" class="s-${on}" stroke-width="${w}"/></g>`;
  }
  const rocket = q => `<path d="M0 ${-q * 1.15}Q${q * 0.36} ${-q * 0.7} ${q * 0.32} ${-q * 0.3}V${q * 0.45}L${q * 0.75} ${q}H${-q * 0.75}L${-q * 0.32} ${q * 0.45}V${-q * 0.3}Q${-q * 0.36} ${-q * 0.7} 0 ${-q * 1.15}Z" class="f-r"/>`;
  // Its weapons: a missile in flight, R when it could hit you soon (red) or at all (gray), or ? when it
  // could have come that close unseen, or nobody knows what it carries.
  const armSign = (e, q) => e.msl ? `<g transform="rotate(35)">${rocket(q)}</g>` : e.range ? tt(0, q * 0.82, 'R', 'r', 'middle', q * 2.3)
    : e.far ? tt(0, q * 0.82, 'R', 'n', 'middle', q * 2.3) : e.maybe ? tt(0, q * 0.82, '?', 'n', 'middle', q * 2.3) : '';
  const under = e => {
    const arm = q => armSign(e, q), n = (e.radar ? 1 : 0) + (arm(9) ? 1 : 0);
    if (!n) return null;
    return { w: z => z * (n > 1 ? 2.5 : 1.15), h: z => z * 1.18, quiet: !(e.lock || e.track || e.search || arm(9)),
      draw: (x, y, z) => {
        const q = z * 0.54, at = (i, art) => `<g transform="translate(${n1(x + (i ? q * 3.4 : q + 1))} ${n1(y + z * 0.6)})">${art}</g>`;
        return (e.radar ? at(0, radarSign(e, q)) : '') + at(e.radar ? 1 : 0, arm(q));
      } };
  };
  // Jamming is drawn between the contact and you. `to` is the way to your aircraft.
  const waves = (held, to) => `<g transform="rotate(${n1(Math.atan2(to[1], to[0]) * 180 / Math.PI)})">${[0, 7, 14].map((d, i) => { const r = (held ? 29 : 19) + d; return `<path d="M${n1(r * 0.82)} ${n1(-r * 0.57)}A${r} ${r} 0 0 1 ${n1(r * 0.82)} ${n1(r * 0.57)}" class="s-a m-wave" stroke-width="3" ${beat(1200, i * 250)}/>`; }).join('')}</g>`;
  // One contact around 0,0. Its color is its threat score, and each hundred adds an effect.
  function sign(e, to, hdg) {
    const hot = M.hundreds(e.m.score), art = shapeOf(e.kind, 9, M.heat(e.m.score), (e.h || 0) - hdg);
    const one = e.lost ? `<g opacity="${M.faded(e).toFixed(2)}">${hollow(art)}</g>` : art;
    return (e.jam ? waves(e.locked, to) : '') + (hot > 1 ? `<circle r="38" class="m-ping" ${beat(1200)}/>` : '') +
      (hot > 2 ? `<path d="M-30-20V-30H-20M20-30H30V-20M30 20V30H20M-20 30H-30V20" class="m-close" ${beat(450)}/>` : '') +
      (hot ? `<g class="m-pulse${hot > 2 ? ' fast' : ''}" ${beat(hot > 2 ? 450 : 900)}>${one}</g>` : one) + (e.locked ? '<circle r="22" class="s-c" stroke-width="3"/>' : '');
  }
  // The line to its button pulses in step with it: above 100, wider above 200, and fast, flashing white,
  // above 300.
  const pulse = e => { const hot = M.hundreds(e.m.score); return hot ? { c: 'hot' + hot, more: beat(hot > 2 ? 450 : 900) } : null; };
  const beam = (x, y, X, Y, c = 'a') => `<path d="M${n1(x)} ${n1(y)}L${n1(X)} ${n1(Y)}" class="m-beam s-${c}"/>`;
  const JET = 'M0-9L2.5-2L9 3L9 5L2.5 3.5L2 7L4 9L-4 9L-2 7L-2.5 3.5L-9 5L-9 3L-2.5-2Z';

  // ── The page ────────────────────────────────────────────────────────────────────────────
  const selected = live => live.loadout().find(w => w.n === live.get('loadout').selWeapon) || null;
  // The range on the map in meters: the player's own (`range`), or AUTO's.
  const rangeOf = (s, d) => s.range || ranges(d).auto[s.auto ?? 4] * ranges(d).unit;
  // Zooms in (1) or out (-1) to the next whole step, which turns AUTO off.
  const zoom = (s, d, k) => {
    const { unit, step, max } = ranges(d), at = rangeOf(s, d) / unit / step;
    s.range = Math.max(step, Math.min(max, (k > 0 ? Math.ceil(at - 0.001) - 1 : Math.floor(at + 0.001) + 1) * step)) * unit;
  };
  const REPEAT = { first: 350, every: 150 };   // ms: zooming goes on while its button is held
  const shake = (s, id, [x, y], R, d) => {
    const tac = d.live.tac;
    if (!tac.jammed()) return null;
    const dx = x - R.x - R.w / 2, dy = y - R.y - R.h / 2, far = dice(id, tac.time(), 0) * WILD, side = dice(id, tac.time(), 1) * SIDE;
    return [dx * far - dy * side, dy * far + dx * side];
  };
  function at0(s, R, d) {
    const tac = d.live.tac, n = d.pick.contacts + 1, page = s.page % s.pages(n), on = s.on(page, n), own = tac.own(), small = R.h < 420;
    const r = Math.min(R.w, R.h) / 2 - 18, cx = R.x + R.w / 2, cy = R.y + R.h / 2, x1 = R.x + R.w - 38, y1 = R.y + R.h - 38, k = r / rangeOf(s, d);
    const spot = e => pol(cx, cy, Math.hypot(e.x - own.x, e.z - own.z) * k, Math.atan2(e.x - own.x, e.z - own.z) * 180 / Math.PI - own.hdg);
    // A lock or threat beyond the edge of the map waits at the edge, on the side it's on, clear of the
    // text in the corners.
    const place = e => {
      const [x, y] = spot(e), f = Math.max(1, Math.abs(x - cx) / (x1 - cx), Math.abs(y - cy) / (y1 - cy)), X = cx + (x - cx) / f;
      let Y = cy + (y - cy) / f;
      if (Y < R.y + 90 && (X < R.x + 270 || X > R.x + R.w - 130)) Y = R.y + 104;
      return [X, Y, f > 1];
    };
    // Threats and locked targets are drawn in full even when their button is on another page.
    const bright = [...on, ...tac.list().filter(e => !on.includes(e) && (e.locked || (s.pool.includes(e) && e.m.on)))], rest = s.pool.filter(e => !bright.includes(e));
    const at = e => { const [x, y, off] = place(e), [a, b] = shake(s, e.id, [x, y], R, d) || [0, 0]; return [x + a, y + b, off]; };
    return { cx, cy, r, k, small, on, page, pages: s.pages(n), bright, rest, place, at, spot, own, north: pol(cx, cy, r, -own.hdg) };
  }

  const page = {
    init: { task: 'WEAPON', page: 0, range: 0 },
    plates: true,
    groups: (s, d) => {
      const tac = d.live.tac, w = selected(d.live), all = tac.list(), bad = tac.threats(), room = Object.values(d.slots()).flat().length, most = room > 34 ? 14 : 10;
      const near = (a, b) => a.dist - b.dist, locks = all.filter(e => e.locked).sort(near);
      const found = s.task === 'THREAT' ? bad : all.filter(e => (s.task !== 'WEAPON' || w) && TASKS[s.task][1](e, w)).sort(near);
      if (!s.range) autoRange(s, d, found, s.task === 'THREAT' ? found.length : d.capNow || most);
      const reach = rangeOf(s, d), fits = s.task === 'THREAT' ? bad : found.filter(e => e.dist <= reach);
      // Locked targets stay in every task, after the ones the task asked for. Contacts whose position
      // means nothing anymore come last, unless they're locked.
      const last = e => s.task !== 'THREAT' && e.old && !e.locked;
      s.pool = [...fits.filter(e => !last(e)), ...locks.filter(e => !fits.includes(e)), ...fits.filter(last)];
      // That order counts only when the player changes the task or returns to the first page. Until then
      // everyone stays on the page they're on: whoever leaves makes a blank seat, and whoever arrives takes
      // a blank one on this page, or goes to the end.
      if (!s.seats || s.sat !== s.task || (s.page === 0 && s.seen > 0) || d.seated !== s) s.seats = s.pool.map(e => e.id);
      d.seated = s; s.sat = s.task; s.seen = s.page;
      s.seats = s.seats.map(id => s.pool.some(e => e.id === id) ? id : null);
      while (s.seats.length && s.seats[s.seats.length - 1] === null) s.seats.pop();
      const size = d.capNow || most, from = s.page * size;
      s.pool.filter(e => !s.seats.includes(e.id)).forEach(e => {
        let i = s.seats.findIndex((v, k) => v === null && k >= from && k < from + size);
        if (i < 0) i = s.seats.indexOf(null);
        if (i < 0) i = s.seats.length;
        s.seats[i] = e.id;
      });
      s.on = (p, n) => s.seats.slice(p * n, p * n + n).map(id => id === null ? null : tac.get(id)).filter(Boolean);
      s.pages = n => Math.max(1, Math.ceil(s.seats.length / n));
      const lock = e => () => {
        const on = !e.locked;
        d.live.send(on ? 'target.select' : 'target.deselect', { id: e.id });
        e.locked = on;   // until the next frame says what the game did
        // The game may refuse a lock while the player is jammed.
        if (on && tac.jammed()) d.live.later(() => { const now = tac.get(e.id); if (now && !now.locked) d.say('NOT LOCKED'); }, 900);
      };
      const show = n => {
        const got = s.on(s.page % s.pages(n), n).map(e => ({ t: e.name, line: e.id, lc: 'c', c: M.heat(e.m.score).replace('w', 'n'), cur: e.locked, fx: pulse(e), go: lock(e),
          hold: s.task === 'THREAT' && e.m.on ? () => { tac.dismiss(e.id); d.say('DISMISSED'); } : null }));
        // Spare buttons stay blank, so a contact that appears takes one and nothing else moves.
        return [...got, ...Array.from({ length: n - got.length }, () => ({ t: '', off: true, free: true }))];
      };
      const pages = s.pages(size), away = s.pool.filter(e => e.m.on && !s.on(s.page % pages, size).includes(e)).length, names = Object.keys(TASKS);
      const set = t => { if (s.task !== t) s.page = 0; s.task = t; };
      const next = { t: 'NEXT', s: `${s.page % pages + 1} of ${pages}`, sc: away ? 'r' : 'n', off: pages < 2, go: () => { s.page = (s.page + 1) % pages; } };
      return [
        G('contacts', 'CONTACTS', 'lr', Array.from({ length: most }, (_, i) => show(i + 1)), { greedy: true, spread: true, tiers: ['lr', 'tb'] }),
        G('task', 'TASK', 'tblr', [[{ t: 'TASK', s: s.task.toLowerCase(), go: () => set(names[(names.indexOf(s.task) + 1) % names.length]) }],
          names.map(t => ({ t, k: TASKS[t][0], cur: s.task === t, go: () => set(t), ...(t === 'THREAT' && bad.length ? { s: bad.length + ' now', sc: 'r' } : {}) }))], { late: true, spread: true, tiers: ['b', 't', 'lr'] }),
        // One button that opens them, unless there's room once the contacts have theirs.
        G('zoom', 'ZOOM', 'tblr', [[{ t: 'ZOOM', s: s.range ? '' : 'auto', fold: 'zoom' }], [{ t: 'RESET', k: 'RST', s: 'auto', cur: !s.range, go: () => { s.range = 0; s.autoFor = null; } },
          { t: 'ZOOM −', k: 'Z−', repeat: REPEAT, go: () => zoom(s, d, -1) }, { t: 'ZOOM +', k: 'Z+', repeat: REPEAT, go: () => zoom(s, d, 1) }]], { late: true }),
        G('next', 'NEXT', 'tblr', [[next]]),
        G('sel', 'SEL', 'tblr', [[{ t: 'SEL', link: 'sel' }]]),
        d.links('tgp', 'wpn', 'map', 'rwr', 'hsd')];
    },
    // Each contact takes the closest button as things move, so its line is short and easy to follow.
    nearest: true, numbered: true,
    deal: s => [s.task, s.page].join(),
    shake,
    dots: (s, R, d) => { const { bright, rest, place } = at0(s, R, d); return Object.fromEntries([...bright, ...rest].map(e => [e.id, place(e)])); },
    tags: (s, R, d) => {
      const { bright, cx, cy, small, north: [nx, ny], place } = at0(s, R, d);
      return { z: small ? 21 : 24, in: { x: R.x + 4, y: R.y, w: R.w - 8, h: R.h }, avoid: [[cx - 18, cy - 18, 36, 36], [nx - 15, ny - 15, 30, 30], [R.x, R.y, 270, 66], [R.x + R.w - 130, R.y, 130, 40]],
        list: bright.map(e => ({ id: e.id, t: e.name, gap: M.hundreds(e.m.score) > 1 ? 40 : 0, by: shake(s, e.id, place(e), R, d), o: M.faded(e), on: e.locked, keep: e.m.on ? 2 : e.locked ? 1 : 0, c: M.heat(e.m.score), under: under(e) })) };
    },
    // Where the map picture goes, for cougar.js, which keeps it as an image under the drawing.
    backdrop: (s, R, d) => { const { cx, cy, k, own } = at0(s, R, d); return { cx, cy, k, x: own.x, z: own.z, turn: -own.hdg }; },
    draw: (s, R, d) => {
      const { cx, cy, r, k, small, bright, rest, at, spot, own, north: [nx, ny] } = at0(s, R, d), tac = d.live.tac, bad = tac.threats(), locks = tac.list().filter(e => e.locked).length, z = small ? 26 : 32;
      const ring = f => `<circle cx="${cx}" cy="${cy}" r="${n1(r * f)}" class="m-ring"/>`, put = (x, y, art) => `<g transform="translate(${n1(x)} ${n1(y)})">${art}</g>`;
      const w = selected(d.live), title = s.task === 'WEAPON' ? (w ? w.n.toUpperCase() : 'NO WEAPON') : s.task;
      const shooters = tac.list().filter(e => e.msl);
      return ring(1) + ring(0.5) + `<circle cx="${nx}" cy="${ny}" r="15" class="m-land"/>` + tt(nx, ny + 9, 'N', 'w', 'middle', 26) +
        bright.filter(e => e.jam).map(e => { const [x, y] = at(e); return beam(x, y, cx, cy); }).join('') +
        // Where an enemy that nobody can see could be by now.
        bright.map(e => { const [x, y, off] = at(e), q = e.lost && !off ? e.drift * k : 0; return q > 16 ? `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(q)}" class="m-drift" opacity="${M.faded(e).toFixed(2)}"/>` : ''; }).join('') +
        // The shooter is drawn even in a task that wouldn't show it.
        shooters.map(e => { const [x, y] = at(e); return beam(x, y, cx, cy, 'r') + (bright.includes(e) ? '' : put(x, y, sign(e, [0, 1], own.hdg))); }).join('') +
        `<path d="${JET}" transform="translate(${cx} ${cy}) scale(1.8)" class="f-w"/>` +
        rest.map(e => { const [x, y] = at(e); return `<circle cx="${n1(x)}" cy="${n1(y)}" r="6" class="f-n"/>`; }).join('') +
        bright.map(e => { const [x, y, off] = at(e), a = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
          return put(x, y, sign(e, [cx - x, cy - y], own.hdg) + (off ? `<path d="M24-9L34 0L24 9" transform="rotate(${a.toFixed(0)})" class="s-${e.locked ? 'c' : 'r'}" stroke-width="4"/>` : '')); }).join('') +
        // Missiles flying at you, in every task. They have no button, because you can't target them.
        tac.missiles().map(m => { const [x, y] = spot(m), a = Math.atan2(cy - y, cx - x) * 180 / Math.PI + 90; return put(x, y, `<g transform="rotate(${a.toFixed(0)})" class="m-msl">${rocket(15)}<path d="M0 17V44" class="s-r" stroke-width="3" stroke-dasharray="5 4"/></g>`); }).join('') +
        tt(R.x + 6, R.y + z * 0.9, title, 'a', 'start', D.fitSize(title, R.w * 0.6, z)) +
        (s.task === 'THREAT' ? tt(R.x + 6, R.y + z * 0.9 + 25, bad.length ? 'HOLD TO DISMISS' : 'NONE NOW', 'n', 'start', 19)
          : tt(R.x + 6, R.y + z * 0.9 + 25, bad.length ? bad.length + (bad.length > 1 ? ' THREATS' : ' THREAT') : locks + ' LOCKED', bad.length ? 'r' : 'n', 'start', 19)) +
        tt(R.x + R.w - 6, R.y + z * 0.9, Math.round(rangeOf(s, d) / ranges(d).unit) + ' ' + ranges(d).name.toLowerCase(), 'w', 'end', z * 0.9) +
        (tac.jammed() ? tt(R.x + R.w - 6, R.y + z * 0.9 + 25, 'JAMMED', 'a', 'end', 19) : '');
    },
    // The way to each missile flying at you, from you to the outer circle, on top of everything.
    over: (s, R, d) => {
      const { cx, cy, r, own } = at0(s, R, d);
      return d.live.tac.missiles().map(m => { const [x, y] = pol(cx, cy, r, Math.atan2(m.x - own.x, m.z - own.z) * 180 / Math.PI - own.hdg); return `<path d="M${n1(cx)} ${n1(cy)}L${n1(x)} ${n1(y)}" class="m-in s-r"/>`; }).join('');
    },
    rk: (s, d) => [{ c: 'WPN', f: k => d.live.stepWeapon(k) }, { c: 'ZOOM', repeat: REPEAT, f: k => zoom(s, d, k) }],
  };

  const api = { page, TASKS, RANGES };
  if (node) module.exports = api; else root.CougarTac = api;
})(typeof self !== 'undefined' ? self : this);
