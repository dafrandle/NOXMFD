// What the COUGAR glass knows about the game: the latest message of each type from the telemetry tap,
// what the scope pages report about their contacts, and the lists the dialogues fetch (settings, keybinds,
// themes, ...). The pages and dialogues read it when they draw, and send() is how they act.
//
// No DOM and no fetch of its own: cougar.js passes both in, so the tests run it in Node.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const TacModel = node ? require('./tgt/cougar-tac-model.js') : root.CougarTacModel;

  // The lists a dialogue needs, and the push that replaces each one. Those without a push are read again
  // after a command that changes them.
  const LISTS = {
    hud:        ['/hud-options', 'hud-options-push'],
    keys:       ['/keybinds-config', 'keybinds-config-push'],
    themes:     ['/themes', 'themes-push'],
    squad:      ['/squad', 'sqd-state'],
    td:         ['/td-state', 'td-state-push'],
    stat:       ['/stat-state', 'stat-state-push'],
    players:    ['/server-players', 'server-players-push'],
    hudPresets: ['/hud-presets'],
    tgtPresets: ['/tgt-presets'],
    rates:      ['/rates-config'],
    layouts:    ['/layout-options'],
    soi:        ['/soi-excluded'],   // cougar.js adds which window
    pressed:    ['/keybinds-pressed'],
    docs:       ['/doc-list'],
    ext:        ['/ext-manifest'],
  };
  const PUSHED = Object.fromEntries(Object.entries(LISTS).filter(([, v]) => v[1]).map(([k, v]) => [v[1], k]));

  class Live {
    // o: { send(cmd, args) -> promise, read(url) -> promise of JSON, later(fn, ms), changed() }
    constructor(o) {
      Object.assign(this, { on: o, slices: {}, lists: {}, scopes: {}, map: {} });
      this.tac = TacModel.createModel();
    }

    // ── Telemetry ─────────────────────────────────────────────────────────────────────────
    // `now` in seconds. Returns true when it's something the glass may have to be redrawn for.
    take(m, now) {
      this.slices[m.type] = m;
      if (m.type === 'map-frame' && m.data) this.tac.update(m.data, now);
      if (PUSHED[m.type]) this.lists[PUSHED[m.type]] = m.data;
      return true;
    }
    get(type) { return this.slices[type] || {}; }
    get frame() { return this.get('map-frame').data || {}; }
    get metric() { return this.get('mapinfo').metric !== false; }
    scope(page) { return this.scopes[page] || { items: [], ranges: [], range: 0 }; }

    // ── Commands ──────────────────────────────────────────────────────────────────────────
    send(cmd, args) { return Promise.resolve(this.on.send(cmd, args || {})).catch(() => {}); }
    // Sends, then reads a list again that the game doesn't push.
    edit(list, cmd, args) { return this.send(cmd, args).then(() => this.load(list)); }
    later(fn, ms) { this.on.later(() => { fn(); this.on.changed(); }, ms); }

    // ── Lists ─────────────────────────────────────────────────────────────────────────────
    // What was last read, or null before the first answer.
    list(name) { return this.lists[name] || null; }
    load(...names) {
      return Promise.all(names.map(n => Promise.resolve(this.on.read(LISTS[n][0]))
        .then(d => { this.lists[n] = d; this.on.changed(); }, () => { if (!this.lists[n]) { this.failed = n; this.on.changed(); } })));
    }

    // ── Weapons ───────────────────────────────────────────────────────────────────────────
    loadout() { return this.get('loadout').items || []; }
    pickWeapon(name) { this.send('weapon.select', { wname: name }); }
    stepWeapon(k) {
      const list = this.loadout(), i = list.findIndex(w => w.n === this.get('loadout').selWeapon);
      if (list.length) this.pickWeapon(list[i < 0 ? 0 : (i + k + list.length) % list.length].n);
    }

    // ── The SYS switches ──────────────────────────────────────────────────────────────────
    switchOn(id) {
      const a = this.get('avn');
      return !!a[{ gear: 'gearDown', eng: 'ignition', lights: 'navLights' }[id] || id];
    }
    flip(id) { this.send('avn.toggle', { group: id }); }
  }

  const api = { Live, LISTS };
  if (node) module.exports = api; else root.CougarLive = api;
})(typeof self !== 'undefined' ? self : this);
