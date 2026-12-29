// COUGAR layout (docs/cougar-mfd.md): a window that sits behind a physical MFD frame, with every label
// beside the button that presses it. The frame can have any number of buttons on each side.
//
// This file connects the parts. What the glass shows and what a button does is worked out without a
// browser: cougar-screen.js (pages, split, saved views), cougar-dash.js (fitting a page to the buttons),
// cougar-pages.js and cougar-dialogues.js (what each page and dialogue offers). Here are the glass itself,
// the presses from the frame, the mouse and the game's cursor, and the messages to and from the pages.
//
// Data path, as on the F-35: #map-tap has the only EventSource('/stream') and posts what it reads up here.
(function () {
  const $ = id => document.getElementById(id);
  const Profile = CougarProfile, T = CougarDash;
  const glass = $('glass'), stage = $('stage'), svg = $('lines'), mapTap = $('map-tap');
  const quiet = p => p.catch(() => {});
  const send = (cmd, args) => quiet(sendCommand(cmd, args));

  // ── Profile ─────────────────────────────────────────────────────────────────────────────
  const profile = Profile.name(new URLSearchParams(location.search).get('mfd'));
  const deleteProfile = n => { Profile.remove(localStorage, n); send('cougar.clear', { wname: n }); };
  function openProfile(raw) {
    const n = Profile.name(raw), url = new URL(location.href);
    if (!n) return;
    Profile.add(localStorage, n);
    url.searchParams.set('mfd', n);
    location.assign(url);
  }
  // The `layout` key is what CLASSIC and the F-35 read to send a fresh window to the right layout. This
  // window has its own URL and never reads it.
  const setStyle = name => { try { localStorage.setItem('layout', name); } catch (e) {} };
  document.querySelectorAll('.picker-link').forEach(a => a.addEventListener('click', () => setStyle(a.dataset.layout)));
  if (!profile) {
    mapTap.remove();   // no telemetry until the window knows which MFD it is
    glass.hidden = true;
    CougarPicker.show({ open: openProfile, remove: deleteProfile, names: () => Profile.list(localStorage) });
    return;
  }
  document.title = 'NO XMFD — ' + profile;
  Profile.add(localStorage, profile);
  const stored = Profile.load(localStorage, profile), saved = stored || {};
  // A new profile starts with the frame's setup. The mark stays until that ends, so a reload doesn't skip it.
  let settingUp = !stored || saved.setup === true;
  const fit = T.cleanFit(saved.fit), display = {};
  Object.keys(Profile.DISPLAY).forEach(k => { display[k] = Profile.stepDisplay(k, (saved.display || {})[k], 0); });

  let saveTimer = null;
  function save() {
    if (screen && ready) Profile.save(localStorage, profile, Object.assign(screen.views.capture(), { display, fit }, settingUp ? { setup: true } : {}));
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); }
  window.addEventListener('pagehide', save);

  // ── The game ────────────────────────────────────────────────────────────────────────────
  const live = new CougarLive.Live({
    send: sendCommand, later: (fn, ms) => setTimeout(fn, ms), changed,
    read(url) {
      if (url === '/soi-excluded') { if (!soi.cid) return Promise.reject(new Error('not connected')); url += '?cid=' + encodeURIComponent(soi.cid); }
      return fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    },
  });
  live.nav = WaypointsStore;
  live.sizeOf = url => frames.sizes.get(url) || null;
  // Helpers that only exist as modules.
  quiet(import('/assets/services/telemetry-source.js').then(m => { live.grid = m; changed(); }));
  quiet(import('/assets/pages/sqd/callsigns.js').then(m => { live.callsigns = m.SQUAD_CALLSIGNS; changed(); }));
  quiet(import('/assets/pages/stat/stat-rows.js').then(m => { live.stat = m; changed(); }));
  live.slices['wpt-routes'] = { mfd: true, type: 'wpt-routes', data: WaypointsStore.load() };

  // ── The screen ──────────────────────────────────────────────────────────────────────────
  let screen = null, ready = false;   // `ready` once the saved views are back, so an early save can't replace them
  const pages = Object.assign({}, CougarPages.PAGES);
  const extensions = () => (Array.isArray(live.list('ext')) ? live.list('ext') : []).map(e => ({ id: e.id, name: e.label || e.id }));
  const frames = new CougarFrames.Frames({
    frames: $('frames'), pictures: $('pictures'), slices: () => live.slices, picture: changed,
    size: () => [stage.clientWidth, stage.clientHeight],
    added: (page, f) => wireKeys(f),
    loaded(page) {
      if (page === 'tgp') applyDisplay();
      if (page === 'akf') frames.post('akf', { action: 'cougar-akf-view', view: screen.states.akf.view });
      if (cursorTarget && frames.window(page) === cursorTarget) frames.post(page, { action: 'cursor-focus', on: true });
    },
    // The page forgets its contacts and modes with its frame.
    removed(page) {
      delete live.scopes[page];
      if (page === 'map') live.map = {};
      if (screen.states[page]) screen.states[page].set = false;
    },
  });

  const LINK = { connected: ['CONNECTED TO THE GAME', true], waiting: ['CONNECTED. NO MISSION IS RUNNING', true], disconnected: ['NOT CONNECTED TO THE GAME', false] };
  screen = new CougarScreen.Screen({
    fit, live, pages, dialogues: CougarDialogues, changed, later: (fn, ms) => setTimeout(fn, ms),
    name: id => CougarPages.NAMES[id] || String((extensions().find(e => e.id === id) || { name: id }).name).toUpperCase(),
    status: id => CougarStatus.status(live, id),
    connection: () => [...(LINK[live.get('status').cls] || ['CONNECTING', false]), location.host],
    opened: id => live.load(...(CougarDialogues.NEEDS[id] || [])),
    post: (page, msg) => frames.post(page, msg),
    arranged,
    // In full view the lower rockers have the picture settings, where F-16 frames print them.
    displayRockers: Rk => [['bl', 'brightness', 'BRT'], ['br', 'contrast', 'CON']].forEach(([at, kind, t]) => { Rk[at] = { c: t + ' ' + percent(kind), f: k => stepDisplay(kind, k) }; }),
  });
  function arranged() {
    if (!screen) return;   // called once while it's being made
    frames.show(screen.views.show);
    if (soi.part >= screen.parts.length) soi.part = -1;
    reportPanes();
    saveSoon();
    changed();
  }

  // ── The glass ───────────────────────────────────────────────────────────────────────────
  const percent = kind => Math.round(display[kind] * 100) + '%';
  function applyDisplay() {
    ['brightness', 'contrast'].forEach(k => glass.style.setProperty('--' + k, String(display[k])));
    // Only the camera picture: the page's own text keeps its look.
    const w = frames.window('tgp'), img = w && w.document.getElementById('tgp-img');
    if (img) img.style.filter = display.tgpBrightness === 1 && display.tgpContrast === 1 ? '' : `brightness(${display.tgpBrightness}) contrast(${display.tgpContrast})`;
  }
  function stepDisplay(kind, dir) { display[kind] = Profile.stepDisplay(kind, display[kind], dir); applyDisplay(); saveSoon(); }
  function resetDisplay(...kinds) { kinds.forEach(k => { display[k] = Profile.DISPLAY[k].def; }); applyDisplay(); saveSoon(); }

  // The drawing takes the shape of the window, so nothing in it is distorted.
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    screen.resize(w, h);
    svg.setAttribute('viewBox', `0 0 ${screen.glass.W} ${screen.glass.H}`);
    changed();
  }

  let queued = false, drawn = '', failed = '';
  function changed() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }
  function draw() {
    // Rebuilding the labels would restart the fill that shows a hold's progress. It ends with a redraw.
    if (!screen || !ready || holding()) return;
    let g;
    try {
      const sheet = wizard.sheet();
      g = sheet ? screen.sheet(sheet) : screen.svg({ key: soi.key, focus: screen.parts[soi.part] });
      if (!sheet) frames.place(screen.parts, screen.glass);
    } catch (e) {
      // One page's mistake must not stop the others: MAIN takes its place, and leads to them.
      if (failed !== e.message) console.error('[cougar] drawing failed:', e);
      if (!failed) { failed = e.message; screen.apply({ pages: ['main'], views: screen.views.capture().views }); return; }
      g = `<text x="${screen.glass.W / 2}" y="${screen.glass.H / 2}" class="r" text-anchor="middle" font-size="30">DISPLAY ERROR. RELOAD THIS WINDOW</text>`;
    }
    if (g !== drawn) { svg.innerHTML = g; drawn = g; }
    keyboard.sync();
    syncCursor();
  }

  // ── Pressing ────────────────────────────────────────────────────────────────────────────
  // The frame, the mouse and the game's cursor all come through down() and up(). A button acts when it
  // goes down, because a physical one can't be slid off, unless holding it does something else. Then a
  // short press acts on release.
  const presses = {};
  const holding = () => Object.values(presses).some(p => p.waits);
  // `blind` is a press from the frame or the game's cursor, which aims at a button and not at what's drawn.
  function down(k, blind) {
    if (wizard.active() || presses[k]) return;
    if (queued) draw();   // the last press may have given this button another job
    if (blind) screen.recall(k);
    const it = screen.item(k);
    if (!it) return;
    const p = presses[k] = {};
    if (it.hold) {
      p.waits = true;
      const fill = svg.querySelector(`[data-k="${k}"] .fill`);
      if (fill) fill.classList.add('go');
      p.timer = setTimeout(() => { p.waits = false; screen.hold(k); changed(); }, it.ms || T.HOLD);
      return;
    }
    screen.press(k);
    if (it.repeat) {
      const again = () => {
        const now = screen.item(k);
        if (!now || !now.repeat) return;   // the button has another job by now
        screen.press(k); changed();
        p.timer = setTimeout(again, it.repeat.every);
      };
      p.timer = setTimeout(again, it.repeat.first);
    }
    changed();
  }
  function up(k) {
    const p = presses[k];
    if (!p) return;
    clearTimeout(p.timer);
    delete presses[k];
    if (p.waits) screen.press(k);
    changed();
  }
  const tap = k => { down(k, true); up(k); };

  let mouse = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button || mouse) return;
    const side = e.target.closest('[data-side]');
    if (side) { e.preventDefault(); wizard.pickSide(side.dataset.side); return; }
    const at = e.target.closest('[data-k],[data-row]');
    if (!at || wizard.active()) return;
    e.preventDefault();
    // The press may open a page under the pointer, and without this the release would go to that page.
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* no such pointer: a scripted press */ }
    if (at.dataset.k) down(mouse = at.dataset.k); else { screen.row(+at.dataset.row); changed(); }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(ev => window.addEventListener(ev, () => { if (mouse) { up(mouse); mouse = null; } }));

  // The plugin sends every bound button's press and release to every window. T1 is the first button on the
  // top, t0 here.
  function framePress(ev) {
    if (!ev || ev.profile !== profile) return;
    const m = /^([TBLR])(\d+)$/.exec(ev.input || ''), k = m ? m[1].toLowerCase() + (m[2] - 1) : String(ev.input || '');
    if (m && +m[2] > fit[k[0]]) return;
    if (ev.down) down(k, true); else up(k);
  }

  // ── The game's cursor (SOI). A surface is one part of the glass ─────────────────────────
  const soi = { cid: '', part: -1, key: null };
  let cursorTarget = null;
  const focused = () => screen.parts.find(d => d.modal) || screen.parts[soi.part];
  function reportPanes() { if (soi.cid) { send('soi.panes', { cid: soi.cid, n: screen.parts.length }); reportPage(); } }
  function reportPage() { const d = screen.parts[soi.part]; if (d && soi.cid) send('soi.page', { cid: soi.cid, n: soi.part, wname: d.page }); }
  function soiFocus(m) {
    const part = m.focused ? typeof m.pane === 'number' ? m.pane : 0 : -1;
    if (part !== soi.part) soi.key = null;
    soi.part = part;
    reportPage();
    changed();
  }
  function soiAct(act) {
    if (soi.part < 0 || !focused()) return;
    const keys = screen.keys(focused()), i = keys.indexOf(soi.key);
    if (act === 'select') {
      if (i < 0) return;
      const before = screen.views.show.join();
      tap(soi.key);
      if (screen.views.show.join() !== before) soi.key = null;
    } else if (keys.length) soi.key = act === 'up' ? keys[i < 0 ? keys.length - 1 : (i + keys.length - 1) % keys.length] : keys[(i + 1) % keys.length];
    changed();
  }
  // The cursor works inside the focused page, unless a menu or a window covers it.
  function syncCursor() {
    const d = screen.parts[soi.part], to = d && !d.menu && !screen.parts.some(x => x.modal) ? frames.cursor(d.page) : null;
    if (to === cursorTarget) return;
    const tell = (w, on) => { if (w) w.postMessage({ mfd: true, action: 'cursor-focus', on }, '*'); };
    tell(cursorTarget, false);
    tell(cursorTarget = to, true);
  }
  const toCursor = msg => { if (cursorTarget) cursorTarget.postMessage(Object.assign({ mfd: true }, msg), '*'); };

  // ── Saved layouts ───────────────────────────────────────────────────────────────────────
  function applyLayout(state) {
    screen.apply(state);
    (state && Array.isArray(state.soi) ? state.soi : []).forEach((on, n) => send('soi.include', { cid: soi.cid, n, on: on !== false }));
  }
  // What a layout holds: the arrangement, and which parts the SOI keys go to when that is known.
  function arrangement() {
    const list = live.list('soi');
    return Object.assign(screen.views.capture(), list ? { soi: screen.parts.map((_, n) => !list.excluded.includes(n)) } : {});
  }
  const { loadSlotAct, loadById } = LayoutKeydown.makeLayoutKeydownHandlers('cougar', arrangement, applyLayout);
  // The SAVE LAYOUT and LOAD LAYOUT keys open LAYOUTS here, because the popups the other layouts use need a
  // mouse. A key pressed inside a page's frame never reaches this window, so each frame gets the handler too.
  function layoutKey(e) {
    const t = e.target;
    if (e.metaKey || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))) return;
    const act = LayoutKeybinds.match(e), slot = /^slot-(\d)$/.exec(act || '');
    if (!act || wizard.active()) return;
    e.preventDefault();
    if (slot) { loadSlotAct('layout-preset-' + slot[1]); return; }
    if (e.repeat) return;
    screen.bring('lyt', soi.part).want = act;
    changed();
  }
  function wireKeys(frame) {
    const attach = () => { try { frame.contentWindow.addEventListener('keydown', layoutKey); } catch (e) { /* not ours to listen to */ } };
    frame.addEventListener('load', attach);
    attach();
  }

  // The active master mode's layout for this window. storage() because reading it throws when it's blocked.
  const storage = () => { try { return sessionStorage; } catch (e) { return null; } };
  const master = new CougarMaster.Master({ profile, store: storage(), send, load: loadById });

  // ── The frame ───────────────────────────────────────────────────────────────────────────
  const wizard = CougarWizardUi.create({
    profile, glass: stage, send, fit: () => fit, min: T.MIN_KEYS, max: T.MAX_KEYS, setFit, onChange: changed,
    shift(sd, by) {
      const now = fit.shift[sd];
      setFit('shift', Object.assign({}, fit.shift, { [sd]: by && { at: now.at + by.at, gap: now.gap + by.gap } }));
    },
    finished() { settingUp = false; saveSoon(); },
  });
  function setFit(k, v) { Object.assign(fit, T.cleanFit(Object.assign({}, fit, { [k]: v }))); soi.key = null; saveSoon(); changed(); }
  function frameState() {
    const st = wizard.latest(), me = wizard.me(), all = CougarWizardModel.orderFor(fit);
    if (!st) return { text: 'UNKNOWN', ok: false, more: 'The game isn\'t connected.', ready: false };
    if (!me || !me.device) return { text: 'NOT BOUND', ok: false, more: 'Bind it, and its buttons press the ones on this screen.', ready: true };
    const on = !!(st.live && st.live.connected && st.live.connected[profile]), n = all.filter(k => (me.binds || {})[k] != null).length;
    return { text: on ? 'CONNECTED' : 'NOT FOUND', ok: on, more: `${me.deviceName || 'Frame'}. ${n} of ${all.length} buttons bound.`, ready: true };
  }

  // ── For the settings dialogues ──────────────────────────────────────────────────────────
  const naming = () => { const d = screen.parts.find(x => x.modal), w = d && d.win[d.win.length - 1]; return w && !w.quick ? w.s : null; };
  const isNaming = s => !!s && (l => !!l && l.id === 'name')(s.lv[s.lv.length - 1]);
  const keyboard = CougarHost.createKeyboard($('typing'), {
    changed, typing: () => !!screen && isNaming(naming()),
    type: key => { const d = screen.parts.find(x => x.modal), used = CougarDialogues.type(naming(), key); d.tidy(); return used; },
  });
  const layoutDone = p => p.then(() => live.load('layouts'), LayoutStore.warn('the change'));
  live.host = {
    openFile: CougarHost.openFile, saveFile: CougarHost.saveFile, fullscreen: CougarHost.fullscreen, defaultColor: CougarHost.defaultColor, extensions,
    captureKey: cb => keyboard.capture(cb),
    newId: prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    ownLayer: cfg => RemoteKeybinds.ownLayer(cfg), pickLayer: id => RemoteKeybinds.setLayer(id),
    remote: () => RemoteKeybinds.isEnabled(), setRemote: on => RemoteKeybinds.setEnabled(on), sameComputer: () => RemoteKeybinds.state().samePc,
    fit: () => fit, setFit, setUp: () => wizard.startSetup(), lineUp: () => wizard.startAlign(),
    frame: frameState, bind: () => wizard.startBind(), pair: () => wizard.startPair(),
    screenName: n => CougarMaster.cleanName(n || profile), cleanName: CougarMaster.cleanName,
    profile: () => profile, profiles: () => Profile.list(localStorage), useProfile: openProfile, deleteProfile,
    display: kind => Math.round(display[kind] * 100), stepDisplay, resetDisplay,
    include: (n, on) => send('soi.include', { cid: soi.cid, n, on }),
    setStyle(name) { setStyle(name); location.href = name === 'f35' ? '/f35' : '/'; },
    layout(op, item, name) {
      if (op === 'load') { try { applyLayout(JSON.parse(item.data)); } catch (e) { LayoutStore.warn('loading ' + item.name)(e); } }
      else if (op === 'save') layoutDone(LayoutStore.save(name, 'cougar', arrangement()));
      else if (op === 'update') layoutDone(LayoutStore.update(item.id, item.name, arrangement()));
      else if (op === 'rename') layoutDone(LayoutStore.rename(item.id, name));
      else layoutDone(LayoutStore.remove(item.id));
    },
  };

  // ── Messages ────────────────────────────────────────────────────────────────────────────
  const banner = $('conn-lost-banner');
  const lost = ConnLostBanner.createController({ onShow: () => { banner.hidden = false; }, onHide: () => { banner.hidden = true; } });
  $('conn-lost-dismiss').addEventListener('click', lost.dismiss);

  // From a page on the glass.
  const FROM_PAGE = {
    follow: (page, m) => { if (page === 'map') live.map.follow = !!m.on; },
    grid: (page, m) => { if (page === 'map') live.map.grid = !!m.on; },
    slew: (page, m) => { if (page === 'map') live.map.slew = !!m.on; },
    'akf-compact': (page, m) => { if (page === 'akf') screen.states.akf.compact = !!m.on; },
    'rwr-list': (page, m) => { if (page === 'rwr') screen.states.rwr.list = !!m.on; },
    'cougar-scope': (page, m) => { live.scopes[page] = m; },
    'wpt-routes-request': page => frames.post(page, { type: 'wpt-routes', data: WaypointsStore.load() }),
  };
  // From the telemetry tap, apart from the telemetry itself.
  const FROM_TAP = {
    'soi-cid': m => { soi.cid = m.cid || ''; reportPanes(); master.connected(soi.cid); },
    'cougar-press': m => (Array.isArray(m.data) ? m.data : []).forEach(framePress),
    'cougar-state': m => wizard.state(m.data),
    soi: soiFocus,
    'soi-act': m => soiAct(m.act),
    cursor: m => toCursor({ action: 'cursor', x: m.x || 0, y: m.y || 0 }),
    'cursor-select': () => toCursor({ action: 'cursor-select' }),
    'cursor-held': m => toCursor({ action: 'cursor-held', held: !!m.held }),
    'map-act': m => { if (!loadSlotAct(m.act)) toCursor({ action: m.act }); },
  };
  window.addEventListener('message', e => {
    const m = e.data;
    if (!m || m.mfd !== true || typeof m.type !== 'string') return;
    if (e.source !== mapTap.contentWindow) {
      const page = frames.pageOf(e.source);
      if (page && FROM_PAGE[m.type]) { FROM_PAGE[m.type](page, m); changed(); }
      return;
    }
    if (FROM_TAP[m.type]) { FROM_TAP[m.type](m); return; }
    if (m.type === 'themes-push') ThemeLive.apply(window, m.data && m.data.css);
    if (m.type === 'status') lost.update(m.cls);
    if (m.type === 'master-mode-push') master.state(m.data);
    if (m.type === 'map-frame' && m.didEnd) live.tac.reset();
    live.take(m, performance.now() / 1000);
    frames.feed(m.type);
    changed();
  });
  mapTap.contentWindow.postMessage({ mfd: true, action: 'held-request' }, '*');

  window.addEventListener('wptroutes:changed', () => {
    live.slices['wpt-routes'] = { mfd: true, type: 'wpt-routes', data: WaypointsStore.load() };
    frames.feed('wpt-routes');
    changed();
  });
  window.addEventListener('keydown', layoutKey);
  wireKeys(mapTap);
  // A button that is down when the window goes away never sends its release.
  document.addEventListener('visibilitychange', () => { if (document.hidden) Object.keys(presses).forEach(k => { clearTimeout(presses[k].timer); delete presses[k]; }); else changed(); });

  // ── Start ───────────────────────────────────────────────────────────────────────────────
  applyDisplay();
  new ResizeObserver(resize).observe(glass);
  resize();
  document.fonts.ready.then(changed);
  // A saved view may hold an extension's page, which can only be opened once the game has listed it.
  live.load('ext').then(() => {
    extensions().forEach(e => { pages[e.id] = CougarPages.extension(); });
    ready = true;
    screen.apply(Array.isArray(saved.pages) ? saved : null);
    if (settingUp) wizard.startSetup();
    master.start();
  });
  // The dialogues and the menu's status lines show these before anyone opens them.
  live.load('squad', 'td', 'stat');
})();
