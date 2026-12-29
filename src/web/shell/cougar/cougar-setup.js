// The COUGAR layout's settings dialogues (docs/cougar-mfd.md, Dialogues): HUD, keybinds, layouts and this
// MFD's own profile, general settings, themes, the MAP and TGP settings, and extensions. The format and
// the shared parts are in cougar-dialogues.js.
//
// What only a browser can do (typing, files, the profile) goes through m.live.host, which is cougar.js.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const C = node ? require('./cougar-dialogues.js') : root.CougarDialogues;
  const KG = node ? require('../../pages/keybinds/keybinds-groups.js') : root.KeybindsGroups;
  const KM = node ? require('../../pages/keybinds/keybinds-keymap.js') : root.KeybindsKeymap;
  const UT = node ? require('../../pages/ui/ui-tokens.js') : root.UiTokens;
  const { P, INIT, NEEDS, top, upper, count, ten, choices, onOff, step, cycle, picked, reading, nameLevel, rename, presets } = C;

  // ── HUD ─────────────────────────────────────────────────────────────────────────────────
  const CATEGORY = ['FRIENDLY', 'ENEMY', 'AIRCRAFT', 'MISSILES', 'VEHICLES', 'BUILDINGS', 'SHIPS'];
  const CLUTTER = [['weapon', 'WEAPONS'], ['minimap', 'MINIMAP'], ['boxes', 'FLIGHT'], ['feed', 'FEED']];
  NEEDS.hud = ['hud', 'hudPresets'];
  P.hud = (s, m) => {
    const h = m.live.list('hud'), l = top(s), send = (cmd, args) => m.live.send(cmd, args);
    if (!h) return reading('HUD');
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (l && l.id === 'pre') return presets(s, m, 'HUD', 'hudPresets', 'preset');
    // The press shows at once; the game's answer replaces the whole list.
    const show = (x, group, i) => ({ t: x.n.replace('_', ' '), on: x.on, s: x.on ? 'shown' : 'hidden', go: () => { x.on = !x.on; send('hud.set', { group, index: i, on: x.on }); } });
    if (l && l.id === 'mode') { const all = h.modes.map((t, i) => ({ t, cur: h.mode === i, go: () => { h.mode = i; send('hud.mode', { index: i }); } })); return { title: 'HUD MODE', L: all.slice(0, 3), R: all.slice(3) }; }
    if (l && l.id === 'dec') { const all = CLUTTER.map(([id, t]) => ({ t, on: !h.declutter[id], s: h.declutter[id] ? 'hidden' : 'shown', go: () => { h.declutter[id] = !h.declutter[id]; send('declutter.set', { group: id, on: h.declutter[id] }); } })); return { title: 'DECLUTTER', L: all.slice(0, 2), R: all.slice(2) }; }
    if (l && l.id === 'cat') { const all = CATEGORY.map((t, i) => ({ t, on: h.categories[i], s: h.categories[i] ? 'full' : 'minimized', go: () => { h.categories[i] = !h.categories[i]; send('hud.set', { group: 'category', index: i, on: h.categories[i] }); } })); return { title: 'CATEGORIES', L: all.slice(0, 2), R: all.slice(2) }; }
    if (l && l.id === 'typ') return Object.assign({ title: l.p ? 'BUILDING TYPES' : 'VEHICLE TYPES', tr: { c: 'TYPES', a: '◀', b: '▶', f: () => { l.p = 1 - l.p; } } }, ten((l.p ? h.buildings : h.vehicles).map((x, i) => show(x, l.p ? 'building' : 'vehicle', i))));
    const lev = (id, t, sub) => ({ t, s: sub, fold: true, go: () => m.open('hud', { id, p: 0 }) }), pre = m.live.list('hudPresets'), hidden = CLUTTER.filter(([id]) => h.declutter[id]).length, small = h.categories.filter(x => !x).length;
    return {
      title: 'HUD', info: upper(h.preset && h.preset.name),
      L: [lev('mode', 'MODE', h.modes[h.mode]), lev('dec', 'DECLUTTER', hidden + ' hidden'), lev('cat', 'CATEGORIES', small + ' minimized'), lev('typ', 'TYPES', 'vehicles, buildings'), lev('pre', 'PRESETS', 'save, rename')],
      R: (pre ? pre.presets : []).map(p => ({ t: p.hasData ? upper(p.name) || 'PRESET ' + p.index : 'EMPTY', s: 'preset ' + p.index, cur: p.hasData && p.index === pre.current, dis: p.hasData ? '' : 'THIS ONE IS EMPTY. SAVE IT UNDER PRESETS.',
        go: () => { m.live.edit('hudPresets', 'preset.load', { index: p.index }); m.say((upper(p.name) || 'PRESET ' + p.index) + ' LOADED'); } })),
    };
  };

  // ── Keybinds ────────────────────────────────────────────────────────────────────────────
  const FIND = '__search__';   // the capture that only reports what was pressed (Keybinds.SearchProbeId)
  const LAYERS_MAX = 8;
  NEEDS.key = ['keys'];
  P.key = (s, m) => {
    const cfg = m.live.list('keys'), H = m.live.host, l = top(s);
    if (!cfg) return reading('KEYBINDS');
    const own = H.ownLayer(cfg), layer = own || cfg.layers.find(x => x.id === cfg.layer) || cfg.layers[0], binds = KG.layerView(cfg.binds, own), cols = KG.columns(binds, cfg.devices, cfg.newDevices || []);
    const edit = (cmd, args) => m.live.edit('keys', cmd, Object.assign({ layer: own ? own.id : '' }, args)), kindOf = b => b.axis ? 'axis' : 'joy';
    const src = (b, c) => c === 'key' ? (b.key ? KM.displayName(b.key) : '') : (x => x ? KG.sourceText(x) : '')(KG.sourceOn(b, c.n));
    const every = b => [b.key ? KM.displayName(b.key) : '', ...(b.joy || b.axis || []).map(KG.sourceText)].filter(Boolean).join('  ');
    const stop = () => { H.captureKey(null); if (cfg.capturing) m.live.send('keybind.cancel-joy'); };

    // A button or key that something else also uses. The game waits for the answer.
    if (cfg.conflict) {
      const c = cfg.conflict, end = group => () => { cfg.conflict = null; edit('keybind.resolve', { group }); };
      return { title: 'ALREADY IN USE', k: 'clash', mid: [{ t: c.kind === 'key' ? KM.displayName(c.key) : c.button, z: 'big' }, { t: 'also controls' }, ...c.with.slice(0, 3).map(t => ({ t: upper(t), z: 'mid' }))],
        R: [{ t: 'KEEP BOTH', go: end('keep') }, { t: 'REPLACE', s: 'unbind the other', go: end('replace') }], back: end('cancel') };
    }
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (l && l.id === 'cap') {
      const b = binds.find(x => x.id === l.b), c = l.c === 'key' ? 'key' : cols.find(x => x.id === l.c);
      if (!b || !c || (l.armed && cfg.capturing !== l.b)) { s.lv.pop(); return P.key(s, m); }   // bound, or the controller is gone
      if (cfg.capturing === l.b) l.armed = true;
      const now = src(b, c), kind = kindOf(b), x = c === 'key' ? null : KG.sourceOn(b, c.n), done = () => { stop(); s.lv.pop(); };
      return { title: c === 'key' ? 'PRESS A KEY' : kind === 'axis' ? 'MOVE AN AXIS' : 'PRESS A BUTTON', k: 'cap', mid: [{ t: c === 'key' ? 'On the keyboard, for' : `On ${upper(c.name)}, for` }, { t: upper(b.label), z: 'mid' }, { t: l.wait || (now ? 'now ' + now : 'not bound yet') }],
        R: [now ? { t: 'UNBIND', s: now, go: () => { done(); if (c === 'key') edit('keybind.set-key', { bind: b.id, key: '' }); else edit('keybind.clear-' + kind, { bind: b.id, group: c.id }); } } : null,
          kind === 'axis' && x ? { t: 'INVERT', on: !!x.inv, go: () => edit('keybind.set-axis-invert', { bind: b.id, group: c.id, on: !x.inv }) } : null], back: done };
    }
    if (l && l.id === 'find') {
      const p = cfg.lastPress || {}, show = (t, ids) => { stop(); s.lv.pop(); m.open('key', { id: 'sec', t, only: ids }); };
      l.seq ??= p.seq;
      if (p.seq !== l.seq) { show(p.label, p.binds); return P.key(s, m); }
      l.found = show;
      return { title: 'FIND BY PRESSING IT', k: 'find', mid: [{ t: 'Press a key or a controller button' }, { t: 'TO SEE WHAT IT DOES', z: 'mid' }], back: () => { stop(); s.lv.pop(); } };
    }
    if (l && l.id === 'lay') {
      const all = cfg.layers, i = picked(s, all.length), a = all[i], used = n => all.some(x => x !== a && upper(x.name) === upper(n));
      return {
        title: 'LAYERS', info: own ? 'THIS BROWSER SENDS ITS OWN' : '', lines: all.map(x => ({ t: upper(x.name), d: count(Object.keys(x.keys || {}).length, 'key') + ', ' + count(Object.keys(x.joy || {}).length, 'button function'), lamp: x.id === layer.id })),
        acts: [{ t: 'USE', go: () => { if (own) H.pickLayer(a.id); else edit('inputlayer.select', { group: a.id }); } }, { t: 'COPY', dis: all.length >= LAYERS_MAX ? LAYERS_MAX + ' LAYERS IS THE LIMIT' : '', go: () => rename(m, 'NAME THE COPY', a.name + ' 2', v => { edit('inputlayer.create', { group: H.newId('l'), wname: v, text: a.id }); m.say(v + ' CREATED'); }) },
          { t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS LAYER', a.name, v => { if (used(v)) m.say('ANOTHER LAYER HAS THIS NAME'); else edit('inputlayer.rename', { group: a.id, wname: v }); }) },
          { t: 'EXPORT', s: 'to a file', go: () => H.openFile('/keybinds-export?layer=' + encodeURIComponent(a.id), `noxmfd-input-layer-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`) }, { t: 'DELETE', hold: true, dis: all.length < 2 ? 'THE LAST LAYER STAYS' : '', go: () => edit('inputlayer.delete', { group: a.id }) }],
      };
    }
    if (l && l.id === 'dev') {
      const all = cfg.devices, i = picked(s, all.length), d = all[i], bound = x => { const n = all.indexOf(x) + 1; return binds.filter(b => KG.sourceOn(b, n)).length; };
      return {
        title: 'CONTROLLERS', empty: 'NO CONTROLLERS', msg: d && d.asks ? 'IS THIS THE CONTROLLER THAT WAS JUST CONNECTED?' : '',
        lines: all.map(x => ({ t: upper(x.name), d: `${x.on ? 'connected' : 'unplugged'}, ${bound(x)} bound`, lamp: !!x.on, r: x.hidden ? 'HIDDEN' : '' })),
        acts: !d ? [] : d.asks ? [{ t: 'YES', s: 'keep its binds', go: () => edit('inputdevice.assign', { group: d.id, text: d.asks.key, on: false }) }, { t: 'NO', go: () => edit('inputdevice.release', { group: d.id }) }]
          : [{ t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS CONTROLLER', d.name, v => edit('inputdevice.rename', { group: d.id, wname: v })) }, all.length > 1 && d.key ? { t: 'COPY FROM', s: 'another', fold: true, go: () => m.open('key', { id: 'from', d: d.id }) } : null,
            { t: d.hidden ? 'SHOW' : 'HIDE', go: () => edit('inputdevice.hide', { group: d.id, on: !d.hidden }) }, { t: 'UNBIND ALL', hold: true, s: 'in this layer', go: () => edit('inputdevice.reset', { group: d.id, layer: layer.id, on: false }) }],
      };
    }
    if (l && l.id === 'from') {
      const to = cfg.devices.find(x => x.id === l.d), all = cfg.devices.filter(x => x.id !== l.d), a = all[picked(s, all.length)];
      return { title: 'BINDS FOR ' + upper(to && to.name), lines: all.map(x => ({ t: upper(x.name), lamp: !!x.on })), msg: 'WHAT IS ALREADY BOUND STAYS', acts: a && to ? [{ t: 'COPY', s: 'its binds', go: () => { edit('inputdevice.assign', { group: a.id, text: to.key, on: true }); s.lv.pop(); m.say('BINDS COPIED'); } }] : [] };
    }
    if (l && l.id === 'sec') {
      const group = KG.build(binds, {}).find(g => g.id === l.g), fns = l.only ? binds.filter(b => l.only.includes(b.id)) : group ? group.secs.flatMap(x => x.rows) : [], b = fns[picked(s, fns.length)];
      return {
        title: l.t, info: `${fns.filter(KG.isBound).length} OF ${fns.length} BOUND`, empty: 'NOTHING USES IT', lines: fns.map(f => ({ t: upper(f.label), r: every(f) || '—', rc: every(f) ? 'a' : 'n' })),
        acts: !b ? [] : [b.key === undefined ? null : { t: 'KEYBOARD', s: src(b, 'key') || '—', fold: true, go: () => {
          const lev = { id: 'cap', b: b.id, c: 'key' };
          m.open('key', lev);
          H.captureKey(x => {
            if (x && 'pending' in x) { lev.wait = x.pending; return; }
            if (top(s) !== lev) return;
            if (x && !x.key) { lev.wait = 'THIS KEY CAN\'T BE USED'; return false; }   // keep listening
            s.lv.pop();
            if (x) edit('keybind.set-key', { bind: b.id, key: x.key, on: true });
          });
        } }, ...(b.joy || b.axis ? cols.filter(c => c.n).map(c => ({ t: upper(c.name), k: c.n > 0 ? 'J' + c.n : 'NEW', s: src(b, c) || '—', dis: c.on ? '' : upper(c.name) + ' IS UNPLUGGED', go: () => {
          m.open('key', { id: 'cap', b: b.id, c: c.id });
          edit('keybind.arm-' + kindOf(b), { bind: b.id, group: c.id, on: true });
        } })) : [])],
      };
    }
    const sec = g => ({ t: g.t.split(' ')[0] === 'DISPLAY' ? 'DISPLAYS' : g.t, s: `${g.bound} of ${g.all} bound`, fold: true, go: () => m.open('key', { id: 'sec', t: g.t, g: g.id }) }), groups = KG.build(binds, {}).map(sec);
    const tools = [{ t: 'FIND', s: 'by pressing it', fold: true, go: () => {
      m.open('key', { id: 'find' });
      const lev = top(s);
      edit('keybind.arm-joy', { bind: FIND });
      H.captureKey(x => { if (x && x.key && top(s) === lev && lev.found) lev.found(KM.displayName(x.key), binds.filter(KG.usesKey(x.key)).map(b => b.id)); });
    } }, { t: 'LAYERS', s: upper(layer && layer.name), fold: true, go: () => m.open('key', { id: 'lay' }) }, { t: 'CONTROLLERS', s: count(cfg.devices.length, 'known', 'known'), c: cfg.devices.some(d => d.asks) ? 'a' : undefined, fold: true, go: () => m.open('key', { id: 'dev' }) }];
    return { title: 'KEYBINDS', info: 'LAYER ' + upper(layer && layer.name), msg: cfg.bgInput ? '' : 'CONTROLLERS WORK ONLY WHILE THE GAME HAS FOCUS', L: groups.slice(0, 5), R: [...groups.slice(5), ...tools] };
  };

  // What a function is bound to, and a button that opens its binds, for LAYOUTS and MODES.
  const boundTo = (m, id) => {
    const cfg = m.live.list('keys'), b = cfg && KG.layerView(cfg.binds, m.live.host.ownLayer(cfg)).find(x => x.id === id);
    return b ? [b.key ? KM.displayName(b.key) : '', ...(b.joy || []).map(KG.sourceText)].filter(Boolean).join('  ') : '';
  };
  const keyAct = (m, t, id, dis) => ({ t: 'KEY', s: dis ? '' : boundTo(m, id) || '—', fold: true, dis, go: () => m.d.openWin('key', { id: 'sec', t: 'KEY FOR ' + t, only: [id] }) });

  // ── Layouts and this MFD ────────────────────────────────────────────────────────────────
  const SIDE = { t: 'TOP', l: 'LEFT', r: 'RIGHT', b: 'BOTTOM' };
  const SLOTS = 5;   // how many layouts can have a key
  NEEDS.lyt = ['layouts', 'keys', 'soi'];
  P.lyt = (s, m) => {
    const l = top(s), H = m.live.host, all = m.live.list('layouts');
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (l && l.id === 'mfd') {
      const f = H.fit(), fr = H.frame(), kinds = [['brightness', 'BRIGHTNESS'], ['contrast', 'CONTRAST']];
      const rows = [
        { t: 'PROFILE', r: H.profile(), rc: 'a', d: 'Which screen this is. Each has its own views, frame and brightness.', open: () => m.open('lyt', { id: 'pro' }) },
        { t: 'FRAME', r: fr.text, rc: fr.ok ? 'g' : 'a', d: fr.more, acts: [{ t: 'SET UP', s: 'every step', go: () => { m.d.win = null; H.setUp(); } }, { t: 'LABELS', s: 'line them up', go: () => { m.d.win = null; H.lineUp(); } }, { t: 'BIND', s: 'each button', dis: fr.ready ? '' : 'THE GAME IS NOT CONNECTED', go: () => { m.d.win = null; H.bind(); } }, { t: 'PAIR', s: 'another frame', dis: fr.ready ? '' : 'THE GAME IS NOT CONNECTED', go: () => { m.d.win = null; H.pair(); } }] },
        ...['t', 'l', 'r', 'b'].map(sd => ({ t: 'BUTTONS, ' + SIDE[sd], r: f[sd], rc: 'a', d: 'How many the frame has on this side.', tr: step('BUTTONS', f[sd], T.MIN_KEYS, T.MAX_KEYS, 1, n => H.setFit(sd, n)) })),
        { t: 'ROCKERS', r: f.rk ? 'YES' : 'NO', rc: 'a', d: 'The four double buttons in the corners.', acts: choices(f.rk, [[true, 'YES'], [false, 'NO']], v => H.setFit('rk', v)) },
        ...kinds.map(([id, t]) => ({ t, r: H.display(id) + '%', rc: 'a', d: 'Of this screen only.', tr: { c: t, a: '−', b: '+', f: k => H.stepDisplay(id, k) } })),
        { t: 'FULL SCREEN', d: 'Hides the browser around this page.', acts: [{ t: 'CHANGE', go: () => { if (!H.fullscreen()) m.say('CLICK IT WITH THE MOUSE, OR PRESS F11'); } }] },
      ], r = rows[picked(s, rows.length)];
      return { title: 'THIS MFD', info: H.profile(), lines: rows, acts: r.acts || [], tr: r.tr };
    }
    if (l && l.id === 'pro') {
      const list = H.profiles(), p = list[picked(s, list.length)], here = p === H.profile();
      return { title: 'PROFILES', lines: list.map(t => ({ t, lamp: t === H.profile() })), acts: p ? [{ t: 'USE', dis: here ? 'IT IS IN USE' : '', go: () => H.useProfile(p) }, { t: 'DELETE', hold: true, dis: here ? 'IT IS IN USE' : '', go: () => H.deleteProfile(p) }] : [],
        cmds: [{ t: 'NEW', fold: true, go: () => rename(m, 'NAME THE NEW PROFILE', '', v => H.useProfile(v)) }] };
    }
    if (l && l.id === 'sty') {
      const i = picked(s, 3), id = [null, 'classic', 'f35'][i];
      return { title: 'DISPLAY STYLE', msg: i ? 'THE FRAME\'S BUTTONS DON\'T WORK THERE' : '', lines: [{ t: 'COUGAR', d: 'For a screen behind a frame. In use now.', lamp: true }, { t: 'CLASSIC', d: 'Needs a mouse or a touchscreen.', lamp: false }, { t: 'F-35', d: 'Needs a mouse or a touchscreen.', lamp: false }], acts: id ? [{ t: 'SWITCH', hold: true, go: () => H.setStyle(id) }] : [] };
    }
    if (!all) return reading('LAYOUTS');
    const mine = all.layouts.filter(x => x.shell === 'cougar'), slot = n => 'layout-preset-' + (n + 1);
    // Opened with the SAVE LAYOUT or LOAD LAYOUT key: the row to start on.
    if (s.want) { s.sel.lv0 = s.want === 'save' ? mine.length : 0; s.want = null; }
    const i = picked(s, mine.length + 4), a = mine[i];
    const off = (m.live.list('soi') || {}).excluded, parts = m.d.shell.split ? ['TOP', 'BOTTOM'] : ['FULL VIEW'], inSoi = n => !off.includes(n);
    const turn = n => { const on = !inSoi(n); if (on) off.splice(off.indexOf(n), 1); else off.push(n); H.include(n, on); };
    const about = x => { try { const d = JSON.parse(x.data), n = (d.views || []).length; return d.pages.slice(0, d.splitMode ? 2 : 1).map(id => m.d.shell.nameOf(id)).join(' over ') + (n ? ', ' + count(n, 'saved view') : ''); } catch (e) { return ''; } };
    return {
      title: 'LAYOUTS', info: H.profile(),
      lines: [...mine.map((x, n) => ({ t: upper(x.name), d: about(x), r: n < SLOTS ? boundTo(m, slot(n)) : '', rc: 'a' })), { t: 'NEW LAYOUT', d: 'Saves what this MFD shows now, and its PIN views, under a name.' },
        { t: 'SOI', r: off ? parts.filter((_, n) => inSoi(n)).join(', ') || 'OFF' : '', rc: 'a', d: 'Where the SOI keys can go in this window. Saved with a layout.' }, { t: 'THIS MFD', d: 'profile, frame, buttons, brightness', open: () => m.open('lyt', { id: 'mfd' }) }, { t: 'DISPLAY STYLE', d: 'COUGAR', open: () => m.open('lyt', { id: 'sty' }) }],
      acts: a ? [{ t: 'LOAD', go: () => H.layout('load', a) }, { t: 'SAVE OVER', hold: true, go: () => { H.layout('update', a); m.say(upper(a.name) + ' UPDATED'); } }, { t: 'RENAME', fold: true, go: () => rename(m, 'NAME THIS LAYOUT', a.name, v => H.layout('rename', a, v)) }, keyAct(m, upper(a.name), slot(i), i < SLOTS ? '' : `ONLY THE FIRST ${SLOTS} LAYOUTS CAN HAVE A KEY`), { t: 'DELETE', hold: true, go: () => H.layout('remove', a) }]
        : i === mine.length ? [{ t: 'SAVE', fold: true, go: () => rename(m, 'NAME THIS LAYOUT', 'LAYOUT ' + (mine.length + 1), v => { H.layout('save', null, v); m.say(v + ' SAVED'); }) }]
        : i === mine.length + 1 && off ? parts.map((t, n) => ({ t, on: inSoi(n), s: inSoi(n) ? 'included' : 'left out', go: () => turn(n) })) : [],
    };
  };

  // ── Master modes ────────────────────────────────────────────────────────────────────────
  // One press sets up every screen, the filters and the combat mode (docs/master-mode.md). A mode names a
  // layout for each screen, and here that can be chosen for the COUGAR windows: the connected ones, and the
  // profiles of this browser.
  const COMBAT = [['', 'AS IS'], ['all', 'ALL'], ['aa', 'A/A'], ['ag', 'A/G']];
  NEEDS.modes = ['layouts', 'keys', 'hudPresets', 'tgtPresets'];
  P.modes = (s, m) => {
    const l = top(s), H = m.live.host, st = m.live.get('master-mode-push').data, lib = m.live.list('layouts');
    if (l && l.id === 'name') return nameLevel(s, m, l);
    if (!st || !(st.modes || []).length || !lib) return reading('MASTER MODES');
    const me = H.screenName(), lay = id => { const x = lib.layouts.find(y => y.id === id); return x ? upper(x.name) : 'DELETED'; }, wrong = id => !!id && !lib.layouts.some(y => y.id === id && y.shell === 'cougar'), word = v => COMBAT.find(x => x[0] === v)[1];
    // Shows at once. The game's answer replaces it.
    const save = (n, x) => { st.modes[n] = x; m.live.send('master-mode.save', { index: n + 1, wname: x.name, text: JSON.stringify({ screens: x.screens, hud: x.hud, tgt: x.tgt, combat: x.combat }) }); };
    const named = (n, title, was, go) => rename(m, title, was, v => { const name = H.cleanName(v, 24); if (name) go(name); else m.say('THE NAME IS EMPTY'); });
    if (l && l.id === 'edit') {
      const x = st.modes[l.n];
      if (!x || !x.name) { s.lv.pop(); return P.modes(s, m); }   // cleared on another screen
      const set = change => save(l.n, Object.assign({}, x, change)), value = (now, list, go) => ({ acts: choices(now, list, go), tr: cycle('VALUE', now, list.map(v => v[0]), go) });
      const mine = [['', 'AS IS'], ...lib.layouts.filter(y => y.shell === 'cougar').map(y => [y.id, upper(y.name)])], screens = (m.live.get('screens-push').data || {}).screens || [], on = screens.map(y => y.name);
      const own = [...new Set([me, ...H.profiles().map(H.screenName), ...screens.filter(y => y.view === 'cougar').map(y => y.name)])], others = [...new Set([...Object.keys(x.screens), ...on])].filter(n => !own.includes(n));
      const pick = n => { const now = x.screens[n] || ''; return value(now, mine, id => { const to = Object.assign({}, x.screens); if (id) to[n] = id; else delete to[n]; set({ screens: to }); }); };
      const where = n => n === me ? 'this screen' : on.includes(n) ? 'connected' : 'not connected', shows = n => ({ r: x.screens[n] ? lay(x.screens[n]) : 'AS IS', rc: x.screens[n] ? 'a' : 'n' });
      const slots = list => { const d = m.live.list(list); return [[0, 'AS IS'], ...((d && d.presets) || []).filter(p => p.hasData).map(p => [p.index, upper(p.name) || 'PRESET ' + p.index])]; };
      const preset = (t, k, list) => { const all = slots(list), v = all.find(p => p[0] === x[k]); return { t, r: v ? v[1] : 'PRESET ' + x[k] + ', EMPTY', rc: x[k] ? 'a' : 'n', ...value(x[k], all, n => set({ [k]: n })) }; };
      const rows = [
        ...own.map(n => ({ t: n, ...shows(n), d: wrong(x.screens[n]) ? 'This layout can\'t be loaded here: it was deleted, or saved in CLASSIC or the F-35.' : `The layout for ${where(n)}. AS IS leaves it alone.`, dc: wrong(x.screens[n]) ? 'a' : 'n', ...pick(n) })),
        preset('HUD FILTERS', 'hud', 'hudPresets'), preset('TARGET FILTERS', 'tgt', 'tgtPresets'),
        { t: 'COMBAT MODE', r: word(x.combat), rc: x.combat ? 'a' : 'n', ...value(x.combat, COMBAT, v => set({ combat: v })) },
        ...others.map(n => ({ t: n, ...shows(n), dim: true, d: `Another screen, ${where(n)}. The LYT page of CLASSIC or the F-35 sets its layout.` })),
      ], r = rows[picked(s, rows.length)];
      return { title: x.name, info: 'THIS SCREEN IS ' + me, lines: rows, acts: r.acts || [], tr: r.tr };
    }
    const about = x => [x.screens[me] ? lay(x.screens[me]) : '', count(Object.keys(x.screens).length, 'screen'), x.hud ? 'HUD ' + x.hud : '', x.tgt ? 'targets ' + x.tgt : '', x.combat ? word(x.combat) : ''].filter(Boolean).join(', ');
    const n = picked(s, st.modes.length), x = st.modes[n], edit = () => m.open('modes', { id: 'edit', n });
    return {
      title: 'MASTER MODES', info: 'THIS SCREEN IS ' + me,
      lines: st.modes.map((y, i) => ({ t: y.name || 'EMPTY', d: y.name ? about(y) : 'mode ' + (i + 1), r: boundTo(m, 'master-mode-' + (i + 1)), rc: 'a', lamp: st.active === i + 1, dim: !y.name })),
      acts: x.name ? [{ t: 'APPLY', go: () => { m.live.send('master-mode.load', { index: n + 1 }); m.say(x.name + ' APPLIED'); } }, { t: 'CHANGE', fold: true, go: edit },
        { t: 'RENAME', fold: true, go: () => named(n, 'NAME THIS MODE', x.name, name => save(n, Object.assign({}, x, { name }))) }, keyAct(m, x.name, 'master-mode-' + (n + 1)), { t: 'CLEAR', hold: true, go: () => { m.live.send('master-mode.clear', { index: n + 1 }); m.say(x.name + ' CLEARED'); } }]
        : [{ t: 'CREATE', fold: true, go: () => named(n, 'NAME THE NEW MODE', 'MODE' + (n + 1), name => { save(n, { name, screens: {}, hud: 0, tgt: 0, combat: '' }); edit(); }) }],
    };
  };

  // ── Settings ────────────────────────────────────────────────────────────────────────────
  NEEDS.set = ['keys'];
  P.set = (s, m) => {
    const cfg = m.live.list('keys'), H = m.live.host;
    if (!cfg) return reading('SETTINGS');
    const one = (key, cmd, t, sub) => ({ t, s: sub, on: !!cfg[key], go: () => { cfg[key] = !cfg[key]; m.live.send('keybind.set-' + cmd, { on: cfg[key] }); } });
    return {
      title: 'SETTINGS',
      L: [one('bgInput', 'bg-input', 'UNFOCUSED INPUT', 'controllers work while the browser has focus'), { t: 'REMOTE KEYS', s: 'this browser sends its keys to the game', on: H.remote(), go: () => { H.setRemote(!H.remote()); if (H.remote() && H.sameComputer()) m.say('ON THE GAME PC, KEYS MAY COUNT TWICE'); } },
        one('hudFiltersOnCombatMode', 'hud-filters-on-combat-mode', 'HUD BY MODE', 'A/A and A/G load a HUD preset'), one('battleDamage', 'battle-damage', 'BATTLE DAMAGE', 'pages fail with their system')],
      R: [one('radarOnOnStart', 'radar-on-start', 'RADAR', 'on when you spawn'), one('engineOnOnStart', 'engine-on-start', 'ENGINE', 'on when you spawn'), one('masterArmsOnOnStart', 'master-arms-on-start', 'MASTER ARM', 'on when you spawn'), one('powerOnOnStart', 'power-on-start', 'POWER', 'on when you spawn')],
    };
  };

  // A list of settings and one button for each value. `reset` puts them all back, and `also` what the
  // game doesn't keep.
  const settings = (title, rows, reset, also) => (s, m) => {
    const cfg = m.live.list('rates');
    if (!cfg) return reading(title);
    const all = rows(cfg, (group, args) => { m.live.edit('rates', 'rates.set', Object.assign({ group }, args)); }, m), i = picked(s, all.length + 1);
    return { title, lines: [...all, { t: 'DEFAULTS', d: 'Put these settings back to normal.' }], acts: all[i] ? all[i].acts : [{ t: 'RESET', hold: true, go: () => { Object.keys(reset).forEach(g => m.live.send('rates.set', Object.assign({ group: g }, reset[g]))); if (also) also(m); m.live.later(() => m.live.load('rates'), 300); m.say('DEFAULTS RESTORED'); } }], tr: all[i] && all[i].tr };
  };
  const word = on => ({ r: on ? 'ON' : 'OFF', rc: on ? 'g' : 'n' }), toggle = on => ({ on, wname: on ? 'on' : 'off' });
  NEEDS.mapcfg = NEEDS.tgpcfg = ['rates'];
  P.mapcfg = settings('MAP SETTINGS', (c, set) => [
    { t: 'TELEMETRY RATE', r: c.fastHz + ' HZ', rc: 'a', d: 'How often your own aircraft, weapons, and warnings update. Higher rates use more of the processor.', acts: choices(c.fastHz, [5, 10, 15, 20, 30], hz => { c.fastHz = hz; set('fast', { hz }); }) },
    { t: 'CONTACT RATE', r: c.contactHz + ' HZ', rc: 'a', d: 'How often contacts update on MAP, FCR, HSD, and TAC.', acts: choices(c.contactHz, [1, 2, 4, 6, 10], hz => { c.contactHz = hz; set('contact', { hz }); }) },
    { t: 'CALLSIGN COLORS', ...word(c.mapCallsignColors !== false), d: 'Color pilots who share your callsign or flight.', acts: onOff(c.mapCallsignColors !== false, on => { c.mapCallsignColors = on; set('mapCallsignColors', toggle(on)); }) },
    { t: 'PLAYER NAMES', ...word(!!c.mapShowPlayerNames), d: 'Label every aircraft flown by a player.', acts: onOff(!!c.mapShowPlayerNames, on => { c.mapShowPlayerNames = on; set('mapShowPlayerNames', toggle(on)); }) },
    { t: 'CONTACT OPACITY', r: (c.mapContactOpacity || 100) + '%', rc: 'a', d: 'How solid the contacts on MAP are.', acts: choices(c.mapContactOpacity || 100, [50, 60, 70, 80, 90, 100].map(v => [v, v + '%']), v => { c.mapContactOpacity = v; set('mapContactOpacity', { index: v }); }) },
    { t: 'FILTERED CONTACTS', r: upper(c.mapFilteredContacts || 'game'), rc: 'a', d: 'How MAP draws what the target filters leave out. GAME looks like the map in the game.', acts: choices(c.mapFilteredContacts || 'game', ['dark', 'game', 'bright'].map(v => [v, upper(v)]), v => { c.mapFilteredContacts = v; set('mapFilteredContacts', { wname: v }); }) },
    { t: 'BLEND OVERLAPS', ...word(!!c.mapBlendOverlaps), d: 'Contacts on top of each other add up to a brighter one.', acts: onOff(!!c.mapBlendOverlaps, on => { c.mapBlendOverlaps = on; set('mapBlendOverlaps', toggle(on)); }) },
  ], { fast: { hz: 10 }, contact: { hz: 4 }, mapCallsignColors: toggle(true), mapShowPlayerNames: toggle(false), mapContactOpacity: { index: 100 }, mapFilteredContacts: { wname: 'game' }, mapBlendOverlaps: toggle(false) });
  const LEVEL = { native: 'LOW', low: 'LOW', mid: 'MID', high: 'HIGH' };
  const TGP_LOOK = [['tgpBrightness', 'BRIGHTNESS'], ['tgpContrast', 'CONTRAST']];
  const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
  P.tgpcfg = settings('TGP SETTINGS', (c, set, m) => [
    ...TGP_LOOK.map(([id, t]) => ({ t, r: signed(m.live.host.display(id) - 100), rc: 'a', d: 'Of the camera picture on this screen, on top of the screen\'s own.', tr: { c: t, a: '−', b: '+', f: k => m.live.host.stepDisplay(id, k) } })),
    { t: 'VIEW', r: m.live.get('tgp').stv ? 'SINGLE' : 'WIDE', rc: 'a', d: 'WIDE takes in every locked target, SINGLE looks at one.', acts: choices(!!m.live.get('tgp').stv, [[false, 'WIDE'], [true, 'SINGLE']], on => m.live.send('tgp.view.set', { on })) },
    { t: 'REFRESH RATE', r: c.tgpHz + ' HZ', rc: 'a', d: c.tgpHz > 15 ? 'Above 15 Hz, many PCs drop frames.' : 'How often the camera picture updates.', dc: c.tgpHz > 15 ? 'a' : 'n', acts: choices(c.tgpHz, [5, 10, 15, 30, 60], hz => { c.tgpHz = hz; set('tgp', { hz }); }) },
    { t: 'RESOLUTION', r: LEVEL[c.tgpResolution], rc: 'a', d: 'LOW uses the game\'s own camera. MID and HIGH draw a second picture, which costs frame rate.', acts: choices(c.tgpResolution, [['native', 'LOW'], ['mid', 'MID'], ['high', 'HIGH']], v => { c.tgpResolution = v; set('tgpResolution', { wname: v }); }) },
    { t: 'QUALITY', r: LEVEL[c.tgpJpegQuality], rc: 'a', d: 'How hard the picture is compressed.', acts: choices(c.tgpJpegQuality, [['low', 'LOW'], ['mid', 'MID'], ['high', 'HIGH']], v => { c.tgpJpegQuality = v; set('tgpJpegQuality', { wname: v }); }) },
    { t: 'HIDE COCKPIT FEED', ...word(!!c.tgpSuppressNative), d: 'Show the camera only here, not in the cockpit.', acts: onOff(!!c.tgpSuppressNative, on => { c.tgpSuppressNative = on; set('tgpSuppressNative', toggle(on)); }) },
  ], { tgp: { hz: 15 }, tgpResolution: { wname: 'native' }, tgpJpegQuality: { wname: 'mid' }, tgpSuppressNative: toggle(false) }, m => m.live.host.resetDisplay(...TGP_LOOK.map(([id]) => id)));

  // ── Themes ──────────────────────────────────────────────────────────────────────────────
  // A color is changed by hue, saturation and lightness, because a frame has no color picker.
  function toHsl(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
    const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round(h * 60) % 360, Math.round(d ? 100 * d / (1 - Math.abs(2 * l - 1)) : 0), Math.round(l * 100)];
  }
  function toHex([h, s, l]) {
    const a = s / 100 * Math.min(l / 100, 1 - l / 100), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  }
  const SAMPLES = [['GREEN', '--no-green-rgb'], ['CYAN', '--no-ecam-cyan'], ['AMBER', '--no-amber-rgb'], ['RED', '--no-red-rgb'], ['VIOLET', '--no-purple-rgb']];
  const PALETTE = ['--no-green-rgb', '--no-white-rgb', '--no-red-rgb', '--no-amber-rgb', '--no-gray-rgb'];
  INIT.ui = { g: 0 };
  NEEDS.ui = ['themes'];
  P.ui = (s, m) => {
    const data = m.live.list('themes'), l = top(s), H = m.live.host, send = (cmd, args) => m.live.edit('themes', cmd, args);
    if (!data) return reading('THEMES');
    if (l && l.id === 'name') return nameLevel(s, m, l);
    const all = [{ id: 'default', name: 'DEFAULT', file: true, colors: {} }, ...data.themes.filter(t => t.id !== 'default')], fixed = t => !t || !!t.file, now = (t, token) => t.colors[token] || H.defaultColor(token);
    const use = all.find(t => t.id === data.active) || all[0];
    if (l && l.id === 'col') {
      const i = picked(s, 4), [name, max, by] = [['HUE', 350, 10], ['SATURATION', 100, 5], ['LIGHTNESS', 100, 5], []][i], c = l.c, hex = toHex(c);
      return {
        title: l.t, msg: i < 3 ? 'USE − AND + TO CHANGE THE ' + name : '', lines: [{ t: 'HUE', r: c[0] + '°', rc: 'a' }, { t: 'SATURATION', r: c[1] + '%', rc: 'a' }, { t: 'LIGHTNESS', r: c[2] + '%', rc: 'a' }, { t: 'PREVIEW', sw: hex, r: hex.toUpperCase(), colors: [hex, hex, hex] }],
        acts: SAMPLES.map(([t, token]) => { const sw = H.defaultColor(token); return { t, sw, go: () => { l.c = toHsl(sw); } }; }), tr: i < 3 ? step(name, c[i], 0, max, by, v => { c[i] = v; }) : null, cmds: [{ t: 'SAVE', go: () => { send('theme.set-color', { group: l.token, text: hex }); s.lv.pop(); m.say(l.t + ' SAVED'); } }],
      };
    }
    if (l && l.id === 'edit') {
      const g = UT.GROUPS[s.g], rows = g.tokens, i = picked(s, rows.length), [token, label, , options] = rows[i], words = options && options.map(o => o.split('=')[0]), reset = use.colors[token] ? { t: 'RESET', go: () => send('theme.reset-color', { group: token }) } : null;
      return {
        title: upper(use.name), info: g.title, lines: rows.map(([tk, t, , opts]) => { const own = use.colors[tk]; return { t, sw: opts ? undefined : now(use, tk), r: opts ? upper(own || opts[0].split('=')[0]) : own ? 'CHANGED' : '', rc: 'a' }; }),
        acts: words ? [...choices(use.colors[token] || words[0], words.map(w => [w, upper(w)]), v => send('theme.set-color', { group: token, text: v }))] : [{ t: 'CHANGE', fold: true, go: () => m.open('ui', { id: 'col', token, t: label, c: toHsl(now(use, token)) }) }, reset],
        tr: words ? null : cycle('GROUP', s.g, UT.GROUPS.map((_, n) => n), v => { s.g = v; }), cmds: words ? [{ t: 'NEXT GROUP', k: 'GROUP', go: () => { s.g = (s.g + 1) % UT.GROUPS.length; } }] : [],
      };
    }
    const i = picked(s, all.length), t = all[i], ro = fixed(t) ? 'THIS THEME CAN\'T BE CHANGED. DUPLICATE IT FIRST.' : '';
    // The game always changes the theme in use, so editing another one uses it first.
    const after = go => (t.id === data.active ? Promise.resolve() : m.live.send('theme.select', { bind: t.id })).then(go);
    return {
      title: 'THEMES', info: 'USING ' + upper(use.name), lines: all.map(x => ({ t: upper(x.name), lamp: x.id === use.id, d: x.file && x.id !== 'default' ? 'from a file' : undefined, colors: PALETTE.map(k => now(x, k)) })),
      acts: [{ t: 'USE', go: () => send('theme.select', { bind: t.id }) }, { t: 'EDIT', fold: true, dis: ro, go: () => { after(() => m.live.load('themes')); m.open('ui', { id: 'edit' }); } }, { t: 'DUPLICATE', fold: true, go: () => rename(m, 'NAME THE COPY', t.name + ' 2', v => { send('theme.create', { wname: v, bind: t.id }); m.say(v + ' CREATED'); }) },
        { t: 'RENAME', fold: true, dis: ro, go: () => rename(m, 'NAME THIS THEME', t.name, v => send('theme.rename', { bind: t.id, wname: v })) }, t.code ? { t: 'EXPORT', s: 'to a file', go: () => H.saveFile(`${t.name}.txt`, t.code) } : null, { t: 'DELETE', hold: true, dis: ro, go: () => send('theme.delete', { bind: t.id }) }],
    };
  };

  // ── Extensions ──────────────────────────────────────────────────────────────────────────
  P.ext = (s, m) => {
    const all = m.live.host.extensions(), x = all[picked(s, all.length)];
    return { title: 'EXTRAS', info: count(all.length, 'PAGE', 'PAGES'), empty: 'NO EXTENSION ADDS A PAGE', lines: all.map(e => ({ t: upper(e.name) })), acts: x ? [{ t: 'OPEN', go: () => { const d = m.d; d.win = null; d.shell.open(d, x.id); } }] : [] };
  };

  Object.assign(C, { toHsl, toHex });
  if (node) module.exports = C;
})(typeof self !== 'undefined' ? self : this);
