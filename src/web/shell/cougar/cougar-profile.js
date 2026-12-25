// Profiles of the COUGAR layout (docs/cougar-mfd.md, Profiles): a window is one physical MFD, named in its
// URL (?mfd=LEFT). The name keys everything the window keeps. Every window on the origin shares
// localStorage, which is why the name is in the URL and not there.
//
// `store` is localStorage, passed in so cougar-profile.test.js runs in Node.
(function (root) {
  const LIST = 'cougar-profiles';
  const key = name => 'cougar-profile:' + name;

  function name(raw) {
    return String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 24);
  }

  // Storage can be blocked or full; the window then works without remembering.
  function read(store, k) { try { return JSON.parse(store.getItem(k)); } catch (e) { return null; } }
  function write(store, k, v) { try { store.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function list(store) {
    const l = read(store, LIST);
    return Array.isArray(l) ? l.filter(n => typeof n === 'string' && n && name(n) === n) : [];
  }
  function add(store, n) { const l = list(store); if (!l.includes(n)) write(store, LIST, [...l, n]); }
  function remove(store, n) {
    write(store, LIST, list(store).filter(x => x !== n));
    try { store.removeItem(key(n)); } catch (e) {}
  }
  const load = (store, n) => read(store, key(n));
  const save = (store, n, v) => write(store, key(n), v);

  // The picture settings of this window. They're a filter on the page: a browser can't set the monitor.
  // Brightness stops short of black, which would hide the way back.
  const DISPLAY = {
    brightness: { min: 0.2, max: 1.3, step: 0.1, def: 1 },
    contrast:   { min: 0.5, max: 1.5, step: 0.1, def: 1 },
    // For TGP's camera picture alone, on top of the two above. A night picture needs more than a page does.
    tgpBrightness: { min: 0.5, max: 2.5, step: 0.1, def: 1 },
    tgpContrast:   { min: 0.5, max: 2, step: 0.1, def: 1 },
  };
  function stepDisplay(kind, value, dir) {
    const d = DISPLAY[kind], v = typeof value === 'number' && isFinite(value) ? value : d.def;
    return Math.min(d.max, Math.max(d.min, Math.round((v + dir * d.step) * 10) / 10));
  }

  const api = { name, list, add, remove, load, save, DISPLAY, stepDisplay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarProfile = api;
})(typeof self !== 'undefined' ? self : this);
