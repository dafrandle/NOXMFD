// This window's half of Master Mode (docs/master-mode.md, docs/cougar-mfd.md): tells the plugin which
// screen it is, and loads the active mode's layout for it once per press.
//
// The other shells do this in shared/master-screen.js, which finds a name for a window that has none and
// lets the player change it. A COUGAR window always has one, its profile, so only that file's rules are
// used here: how a name is written, and when a pressed mode still has to be handled.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const Shared = node ? require('../shared/master-screen.js') : root.MasterScreen;
  const { cleanName } = Shared;

  class Master {
    // o: { profile, store (sessionStorage), send(cmd, args), load(layout id) }
    constructor(o) {
      Object.assign(this, { on: o, name: cleanName(o.profile), key: 'cougar-master-stamp:' + o.profile, data: null, ready: false });
      // Storage can be blocked. The window then only remembers the stamp until it's reloaded.
      try { this.handled = o.store.getItem(this.key) || ''; } catch (e) { this.handled = ''; }
    }
    // On every connection: the plugin forgets a screen when its connection ends.
    connected(cid) { if (cid) this.on.send('screen.name', { cid, wname: this.name, group: 'cougar' }); }
    // The window's own pages are back. A layout loaded before that would be replaced by them.
    start() { this.ready = true; this.apply(); }
    state(data) { this.data = data; this.apply(); }
    apply() {
      const act = this.ready ? Shared.decide(this.data, this.name, this.handled) : null;
      if (!act) return;
      this.handled = act.stamp;
      try { this.on.store.setItem(this.key, act.stamp); } catch (e) { /* see the constructor */ }
      if (act.layout) this.on.load(act.layout);
    }
  }

  const api = { Master, cleanName };
  if (node) module.exports = api; else root.CougarMaster = api;
})(typeof self !== 'undefined' ? self : this);
