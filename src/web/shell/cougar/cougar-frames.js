// The page frames and pictures under the COUGAR glass's drawing (docs/cougar-mfd.md, Page frames). A page
// that draws itself in HTML runs in an iframe, in the rectangle its labels leave free, and gets the
// telemetry it needs by message. A picture (TAC's map, WPN's weapon, a DOC file) is an <img> that stays in
// place while the drawing over it is rebuilt.
(function (root) {
  const HERE = '/assets/shell/cougar/';
  // The F-35's MAP without ?grips, which moves the map's status bar clear of the F-35's corner grips.
  const URLS = {
    map: '/map-view?bare&relay=1', tgp: '/tgp', rtd: '/rtd', spd: '/rtd?spd',
    rwr: HERE + 'rdr/cougar-rwr.html', rdr: HERE + 'rdr/cougar-rdr.html', hsd: HERE + 'rdr/cougar-hsd.html',
    adi: HERE + 'avn/cougar-adi.html', hsi: HERE + 'avn/cougar-hsi.html', avn: HERE + 'avn/cougar-eng.html', fuel: HERE + 'avn/cougar-eng.html?fuel', afm: HERE + 'avn/cougar-sys.html',
    akf: HERE + 'akf/cougar-akf.html', mis: HERE + 'md/cougar-mis.html', bdf: HERE + 'md/cougar-bdf.html', pal: HERE + 'md/cougar-bdf.html?pal',
  };
  // These draw on the glass itself (cougar-pages.js, cougar-tac.js).
  const DRAWN = ['main', 'tgt', 'wpn', 'obj', 'doc', 'stat'];
  const FEEDS = {
    avn: ['avn'], fuel: ['avn'], afm: ['avn'], adi: ['adi'], hsi: ['adi', 'mapinfo', 'wpt-routes'],
    rwr: ['rwr', 'mw'], rdr: ['rdr', 'sysdmg-push'], hsd: ['hsd', 'mapinfo', 'rdr', 'wpt-routes', 'sysdmg-push'],
    tgp: ['tgp', 'sysdmg-push'], map: ['map-frame', 'wpt-routes'], rtd: ['mapinfo', 'wpt-routes'], spd: ['mapinfo', 'wpt-routes'],
    akf: ['akf'], mis: ['mis'], bdf: ['bdf'], pal: ['pal'],
  };
  // Pages that can be pointed at with the game's own cursor (SOI).
  const CURSOR = new Set(['map', 'rdr', 'hsd', 'tgp', 'rtd', 'spd', 'akf']);

  // What some pages get instead of the message as it came.
  const SHAPE = {
    afm: s => { const m = s.avn || {}; return { type: 'afm', name: m.name, parts: m.parts, failures: m.failures, pylons: m.pylons, gearDown: m.gearDown, radar: m.radar, guns: m.guns, ignition: m.ignition,
      assist: m.assist, turret: m.turret, nvg: m.nvg, navLights: m.navLights, loadout: s.loadout ? s.loadout.items : null }; },
    hsd: s => { const h = s.hsd || {}, at = s.mapinfo || {}, r = s.rdr || {}; return { type: 'hsd', metric: !!h.metric, hdg: at.hdg || 0, ownX: at.x || 0, ownZ: at.z || 0, radarPresent: !!r.present, radarRange: r.range || 0, radarCone: r.cone || 0,
      items: Array.isArray(h.items) ? h.items : [], threats: Array.isArray(h.threats) ? h.threats : [], focusedTargetId: h.focusedTargetId || 0 }; },
    // The shared RWR message leaves out who each emitter is, which the lines to the buttons need. The
    // frame lists the same emitters in the same order.
    rwr: s => { const raw = ((s['map-frame'] || {}).data || {}).rwr || [], locked = new Set(((s['map-frame'] || {}).data || {}).lockedTargetIds || []);
      return Object.assign({}, s.rwr, { items: ((s.rwr || {}).items || []).map((c, i) => raw[i] ? Object.assign({}, c, { id: raw[i].id, tg: locked.has(raw[i].id) }) : c) }); },
  };
  const SHAPED = { afm: ['avn'], hsd: ['hsd', 'mapinfo', 'rdr'], rwr: ['rwr'] };

  function message(page, type, slices) {
    if (SHAPED[page] && SHAPED[page].includes(type)) return slices[type] ? Object.assign({ mfd: true }, SHAPE[page](slices)) : null;
    const m = slices[type];
    return !m ? null : type.startsWith('ext_') ? { mfd: true, type: 'ext', data: m.data } : m;
  }

  class Frames {
    // o: { frames, pictures (elements), slices(), added(page, iframe), loaded(page), removed(page), size() -> [w, h] px,
    //      picture() called when a picture has arrived }
    constructor(o) { this.on = o; this.open = new Map(); this.pics = new Map(); this.sizes = new Map(); }

    feeds(page) { return FEEDS[page] || ['ext_' + page]; }
    window(page) { const f = this.open.get(page); return f ? f.contentWindow : null; }
    cursor(page) { return CURSOR.has(page) ? this.window(page) : null; }
    pageOf(win) { for (const [page, f] of this.open) if (f.contentWindow === win) return page; return null; }
    post(page, msg) { const w = this.window(page); if (w) w.postMessage(Object.assign({ mfd: true }, msg), '*'); }

    // Telemetry: one message to the pages that use it.
    feed(type) {
      for (const page of this.open.keys()) if (this.feeds(page).includes(type)) this.send(page, type);
    }
    send(page, type) {
      const m = message(page, type, this.on.slices()), w = this.window(page);
      if (m && w) w.postMessage(m, '*');
    }

    // Keeps one iframe for each page on the glass. A page that stays keeps its iframe when the split
    // changes, so it isn't loaded again.
    show(pages) {
      const want = pages.filter(p => !DRAWN.includes(p));
      for (const [page, f] of this.open) if (!want.includes(page)) { f.remove(); this.open.delete(page); this.on.removed(page); }
      want.filter(p => !this.open.has(p)).forEach(page => {
        const f = document.createElement('iframe');
        f.className = 'page-frame'; f.title = page;
        f.addEventListener('load', () => { this.feeds(page).forEach(t => this.send(page, t)); this.on.loaded(page); });
        f.src = URLS[page] || '/ext/' + page;
        this.on.frames.appendChild(f);
        this.open.set(page, f);
        this.on.added(page, f);
      });
    }

    // Puts everything where the last drawing left room for it. `R` is null while a menu covers a part.
    place(parts, glass) {
      const [w, h] = this.on.size(), X = w / glass.W, Y = h / glass.H, used = new Set();
      parts.forEach(d => {
        const f = this.open.get(d.page), R = d.R;
        if (f) {
          set(f, 'visibility', R ? 'visible' : 'hidden');
          if (R) { set(f, 'left', R.x / glass.W * 100 + '%'); set(f, 'top', R.y / glass.H * 100 + '%'); set(f, 'width', R.w / glass.W * 100 + '%'); set(f, 'height', R.h / glass.H * 100 + '%'); }
        }
        if (!R) return;
        if (d.images.map) used.add(this.map(d, d.images.map, X, Y));
        d.images.art.forEach(a => used.add(this.art(d, a, X, Y)));
      });
      for (const [key, p] of this.pics) if (!used.has(key)) { p.clip.remove(); this.pics.delete(key); }
    }
    pic(d, key, url, X, Y) {
      let p = this.pics.get(key);
      if (!p) {
        p = { clip: document.createElement('div'), img: document.createElement('img'), url: '' };
        p.clip.className = 'picture ' + key;
        p.img.alt = '';
        p.img.addEventListener('load', () => { p.img.classList.add('here'); this.sizes.set(p.url, { w: p.img.naturalWidth, h: p.img.naturalHeight }); this.on.picture(); });
        p.clip.appendChild(p.img);
        this.on.pictures.appendChild(p.clip);
        this.pics.set(key, p);
      }
      if (p.url !== url) { p.url = url; p.img.classList.remove('here'); root.retryImage(p.img, url); }
      const R = d.R;
      set(p.clip, 'left', R.x * X + 'px'); set(p.clip, 'top', R.y * Y + 'px'); set(p.clip, 'width', R.w * X + 'px'); set(p.clip, 'height', R.h * Y + 'px');
      return p;
    }
    // The game's map, turned around the player. b: { cx, cy, k units per meter, x, z, turn degrees }.
    map(d, b, X, Y) {
      const at = d.live.frame.map, p = this.pic(d, 'map', '/map?t=' + encodeURIComponent(d.live.frame.mapName || ''), X, Y), R = d.R;
      const known = !!(at && at.valid !== false && at.w);
      set(p.clip, 'display', known ? 'block' : 'none');
      if (!known) return 'map';
      const w = at.w * b.k, h = at.h * b.k;
      set(p.img, 'width', w.toFixed(1) + 'px'); set(p.img, 'height', h.toFixed(1) + 'px');
      set(p.img, 'transform', `translate(${((b.cx - R.x) * X).toFixed(1)}px,${((b.cy - R.y) * Y).toFixed(1)}px) scale(${X.toFixed(4)},${Y.toFixed(4)}) rotate(${b.turn.toFixed(1)}deg) translate(${(-(b.x + at.w / 2) * b.k).toFixed(1)}px,${(-(at.h / 2 - b.z) * b.k).toFixed(1)}px)`);
      return 'map';
    }
    // A picture that fits a box (`fit`, turned by 90 degrees when asked) or fills one (x, y, w, h).
    art(d, a, X, Y) {
      const p = this.pic(d, a.key, a.url, X, Y), n = this.sizes.get(a.url), R = d.R;
      let w = (a.w || 0) * X, h = (a.h || 0) * Y, cx = ((a.x || 0) - R.x) * X + w / 2, cy = ((a.y || 0) - R.y) * Y + h / 2;
      if (a.fit) {
        const W = a.fit.w * X, H = a.fit.h * Y, k = n ? a.turn ? Math.min(W / n.h, H / n.w) : Math.min(W / n.w, H / n.h) : 0;
        w = n ? n.w * k : 0; h = n ? n.h * k : 0; cx = (a.fit.x - R.x) * X + W / 2; cy = (a.fit.y - R.y) * Y + H / 2;
      }
      set(p.img, 'width', w.toFixed(1) + 'px'); set(p.img, 'height', h.toFixed(1) + 'px');
      set(p.img, 'transform', `translate(${(cx - w / 2).toFixed(1)}px,${(cy - h / 2).toFixed(1)}px)${a.turn ? ` translate(${(w / 2).toFixed(1)}px,${(h / 2).toFixed(1)}px) rotate(90deg) translate(${(-w / 2).toFixed(1)}px,${(-h / 2).toFixed(1)}px)` : ''}`);
      return a.key;
    }
  }
  // Styles are written only when they change: this runs with every drawing.
  function set(el, name, v) { if (el.style[name] !== v) el.style[name] = v; }

  const api = { URLS, DRAWN, FEEDS, Frames, message };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarFrames = api;
})(typeof self !== 'undefined' ? self : this);
