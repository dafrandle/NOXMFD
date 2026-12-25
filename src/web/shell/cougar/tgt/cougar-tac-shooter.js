// Who fired the missiles flying at the player, for the COUGAR layout's TAC page. Pure: no DOM, so
// cougar-tac-shooter.test.js pins it in Node. Needs cougar-tac-data.js.
//
// The plugin can say this for certain, but its collector is a stub that reports NO DATA
// (CougarTacData.Shooter). Until then this is the fallback: an educated guess, made from what the
// frame already carries. It never names an enemy the frame doesn't, so it gives nothing away.
//
// The guess. A missile your side detects is an ordinary contact (c = 'm') with an id, a name and a
// heading, and every missile the game warns about is one. It usually appears some way into its flight,
// not at launch. So at its first appearance every known enemy gets a fit from 0 to 1, a product of:
//   place    near where the missile appeared, or on the line straight back along its heading
//   carries  its type usually has that missile (cougar-tac-data.js)
//   range    the player was within that missile's maximum range of it; otherwise it's ruled out
//   lock     for a radar-guided missile, its radar has the player locked, or at least tracked
// The best one is named only if it fits well (MIN_FIT) and clearly better than the next (MARGIN).
// Blaming the wrong enemy is worse than blaming nobody, because the shooter gets the highest points.
// One answer per missile, so the line drawn from the shooter can't jump.
(function (root) {
  const Data = typeof module !== 'undefined' && module.exports ? require('./cougar-tac-data.js') : root.CougarTacData;

  // Chosen by comparing settings on simulated attacks. Not tested in the game yet.
  const NEAR = 200, NEAR_END = 3000;   // meters from the missile: fits fully, and no longer
  const LINE = 10, LINE_END = 35;       // degrees off the line back: fits fully, and no longer
  const LINE_FIT = 0.7;                 // being on the line says less than being right there
  const RANGE_SLACK = 1.15;             // the shooter may have moved away since it fired
  const UNUSUAL = 0.55;                 // an aircraft with that missile outside its usual loadout, or a mod
  const TRACKED = 0.8, NO_LOCK = 0.6;   // a radar-guided missile, and the enemy isn't locked onto you
  const MIN_FIT = 0.5, MARGIN = 1.3;
  const JOIN = 700;      // meters: a warning and a contact this close are the same missile
  const FORGET = 5;      // seconds without a missile before it's forgotten

  const dist = function (a, b) { return Math.hypot(a.x - b.x, a.z - b.z); };
  const fall = function (v, full, none) { return Math.min(1, Math.max(0, (none - v) / (none - full))); };

  // How well `enemy` {x, z, t, k, c, tier} fits as the shooter of `m` {x, z, h, weapon, seeker}.
  function fit(m, enemy, own) {
    const away = dist(m, enemy);
    const back = Math.atan2(enemy.x - m.x, enemy.z - m.z) * 180 / Math.PI - (m.h + 180);
    const off = Math.abs(((back % 360) + 540) % 360 - 180);
    const place = Math.max(fall(away, NEAR, NEAR_END), LINE_FIT * fall(off, LINE, LINE_END));

    const usual = Data.typical(enemy.t, enemy.k), missile = Data.MISSILES[m.weapon];
    let carries = 1, range = missile ? missile[0] : usual ? usual.maxRange : Infinity;
    if (!usual) carries = UNUSUAL;
    else if (missile && usual.missiles.indexOf(m.weapon) < 0) carries = enemy.c === 'a' ? UNUSUAL : 0;
    else if (!missile) {
      // No name (jammed): one of its missiles has to be guided the same way.
      const same = usual.missiles.filter(function (w) { return !m.seeker || Data.MISSILES[w][1] === m.seeker; });
      if (!same.length) carries = enemy.c === 'a' ? UNUSUAL : 0;
      else range = Math.max.apply(null, same.map(function (w) { return Data.MISSILES[w][0]; }));
    }
    if (dist(enemy, own) > range * RANGE_SLACK) return 0;

    const guided = missile ? missile[1] : m.seeker;
    const lock = guided === 'ARH' || guided === 'SARH' ? (enemy.tier === 2 ? 1 : enemy.tier === 1 ? TRACKED : NO_LOCK) : 1;
    return place * carries * lock;
  }

  // The id of the enemy that clearly fits best, or null.
  function pick(m, enemies, own) {
    const fits = enemies.map(function (e) { return { id: e.id, fit: fit(m, e, own) }; }).sort(function (a, b) { return b.fit - a.fit; });
    if (!fits.length || fits[0].fit < MIN_FIT) return null;
    return fits.length > 1 && fits[0].fit < fits[1].fit * MARGIN ? null : fits[0].id;
  }

  // Remembers missiles between frames. update() takes every frame, a time in seconds, and the
  // plugin's missiles (CougarTacData.read(frame).missiles). It returns the missiles flying at the
  // player: {key, x, z, h, weapon, seeker, by, from}; from is 'plugin', 'guess', or null with by null.
  function createTracker() {
    let enemies = [], seen = new Map(), loose = 0;

    function update(frame, now, sent) {
      const own = frame.world || { x: 0, z: 0 };
      const contacts = (frame.contacts || []).filter(function (c) { return c.f === 2; });
      const tiers = new Map((frame.rwr || []).map(function (r) { return [r.id, r.tr]; }));
      // While the picture is jammed the frame has no enemies: go on with the last ones.
      if (!frame.pjam) enemies = contacts.filter(function (c) { return c.c !== 'm'; });
      const known = function () {
        return enemies.map(function (c) { return { id: c.id, t: c.t, k: String(c.k || '').toUpperCase(), c: c.c, x: c.x, z: c.z, tier: tiers.get(c.id) }; });
      };
      const add = function (key, m) {
        const track = { key: key, weapon: m.weapon, seeker: m.seeker, by: pick(m, known(), own) };
        seen.set(key, track);
        return track;
      };

      // Every enemy missile is judged when it appears, which can be long before it's a warning.
      const missiles = contacts.filter(function (c) { return c.c === 'm'; });
      missiles.forEach(function (c) {
        const track = seen.get(c.id) || add(c.id, { x: c.x, z: c.z, h: c.h, weapon: String(c.t || '').trim(), seeker: '' });
        track.x = c.x; track.z = c.z; track.at = now;
      });

      const taken = new Set();
      const out = (frame.mw || []).map(function (w) {
        // The warning has no id: it's the nearest missile already known, or a new one.
        let best = null, away = JOIN;
        seen.forEach(function (t) { const d = dist(t, w); if (d < away && !taken.has(t.key)) { best = t; away = d; } });
        const track = best || add('w' + (++loose), { x: w.x, z: w.z, h: w.h, weapon: '', seeker: w.st || '' });
        taken.add(track.key);
        track.x = w.x; track.z = w.z; track.at = now; track.seeker = w.st || track.seeker;

        let real = null;
        (sent || []).forEach(function (p) { if (p.by !== null && (p.id === track.key || dist(p, w) < 1)) real = p.by; });
        return { key: track.key, x: w.x, z: w.z, h: w.h, weapon: track.weapon, seeker: track.seeker,
                 by: real !== null ? real : track.by, from: real !== null ? 'plugin' : track.by !== null ? 'guess' : null };
      });
      seen.forEach(function (t, key) { if (now - t.at > FORGET) seen.delete(key); });
      return out;
    }
    return { update: update };
  }

  const api = { fit: fit, pick: pick, createTracker: createTracker };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarTacShooter = api;
})(typeof self !== 'undefined' ? self : this);
