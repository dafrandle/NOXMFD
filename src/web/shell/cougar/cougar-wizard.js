// Setting up the frame behind the COUGAR glass (docs/cougar-mfd.md, Setting up a frame). A panel in the
// middle of the glass, over a drawing of the frame's buttons (cougar-screen.js sheet):
//   count   how many buttons each side has, and whether there are rockers
//   align   moves the labels until they line up with the buttons
//   bind    asks for each button in turn. Steps, skip rules and undo/redo are CougarWizardModel's. The
//           plugin does the capture (cougar.arm) and reports each result in its "cougar" state
//           (live.capture: result, seq, the input it was "done" for, a conflict's owner)
// A new profile goes through all three. LAYOUTS > THIS MFD opens them later, and has a fourth, `pair`: one
// press on whichever frame should drive this profile now.
//
// opts: { profile, glass, fit() -> the frame, min, max buttons a side, setFit(side, value),
//         shift(side, { at, gap }) changes a side's labels by that much, or puts them back without one,
//         finished() after a setup, send(cmd, args), onChange() }
(function (root) {
  const M = root.CougarWizardModel;
  const SIDES = [['t', 'TOP'], ['l', 'LEFT'], ['r', 'RIGHT'], ['b', 'BOTTOM']];
  const NUDGE = 0.0025, STRETCH = 0.01;       // one press of a label button, as a share of the side and of the distance
  const REPEAT = { first: 350, every: 50 };   // ms, while it's held

  function create(opts) {
    const model = M.createModel();
    let mode = null;          // null | 'count' | 'align' | 'bind' | 'pair'
    let flow = false;         // the whole setup, not one step of it
    let side = 't';           // the side whose labels move
    let armed = false;        // the plugin is waiting for a button
    let state = null;         // the plugin's last "cougar" state
    let lastSeq = -1;         // the capture result seq already handled
    let armedPrev = null;     // the current input's button when it was armed (for undo)
    let note = '';            // conflict / wrong-frame message for the current step

    const panel = document.createElement('div');
    panel.className = 'wizard';
    panel.hidden = true;
    opts.glass.appendChild(panel);

    function me() {
      const list = state && Array.isArray(state.profiles) ? state.profiles : [];
      return list.find(p => p && p.name === opts.profile) || null;
    }
    const binds = () => (me() || {}).binds || {};
    const capture = () => (state && state.live && state.live.capture) || {};
    const seqNow = () => typeof capture().seq === 'number' ? capture().seq : -1;

    // ── Moving between steps ──────────────────────────────────────────────────────────────
    function go(next) {
      if (armed) { opts.send('cougar.cancel', {}); armed = false; }
      mode = next; note = '';
      if (mode === 'bind' && state) beginBind();
      render();
      opts.onChange();
    }
    function close() {
      const whole = flow;
      flow = false;
      go(null);
      if (whole) opts.finished();
    }
    function start(first, whole) { flow = !!whole; go(first); }

    function beginBind() {
      lastSeq = seqNow();
      model.start(M.orderFor(opts.fit()));
      arm();
    }
    function arm() {
      const cur = model.current();
      note = '';
      armedPrev = binds()[cur] != null ? binds()[cur] : null;
      armed = true;
      opts.send('cougar.arm', { wname: opts.profile, bind: cur });
    }
    function next() {
      if (model.current() === null) { close(); return; }
      arm();
      render();
      opts.onChange();
    }
    function back() {
      const e = model.back();
      if (!e) { go('align'); return; }
      if (!e.skipped) opts.send('cougar.set', { wname: opts.profile, bind: e.input, index: e.prev == null ? -1 : e.prev });
      next();
    }
    function redo() {
      const e = model.redo();
      if (e && !e.skipped) opts.send('cougar.set', { wname: opts.profile, bind: e.input, index: e.next });
      next();
    }
    function skip() { if (model.skip(binds())) next(); }

    // ── The panel ─────────────────────────────────────────────────────────────────────────
    const el = (cls, ...kids) => { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; };
    // o: { off, cls, on (chosen), repeat (goes on while it's held), id (when the text isn't unique) }
    function button(label, onClick, o = {}) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wizard-btn' + (o.cls ? ' ' + o.cls : '');
      b.textContent = label;
      b.dataset.id = o.id || label;
      b.disabled = !!o.off;
      if (o.on !== undefined) b.setAttribute('aria-pressed', String(!!o.on));
      if (o.name) b.setAttribute('aria-label', o.name);
      // Every press draws the panel again, so a held button can't rely on its own element staying.
      if (o.repeat) b.addEventListener('pointerdown', e => { if (!e.button) hold(onClick); });
      b.addEventListener('click', e => { if (!o.repeat || !e.detail) onClick(); });   // detail 0: from the keyboard
      return b;
    }
    let timer = null;
    const release = () => { clearTimeout(timer); timer = null; };
    function hold(f) {
      const again = () => { f(); timer = setTimeout(again, REPEAT.every); };
      release();
      f();
      timer = setTimeout(again, REPEAT.first);
    }
    ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, release));

    const STEPS = ['count', 'align', 'bind'];
    const DRAW = {
      count() {
        const fit = opts.fit(), set = (sd, v) => { opts.setFit(sd, v); render(); };
        const grid = el('wizard-grid');
        SIDES.forEach(([sd, t]) => grid.append(el('wizard-name', t), button('−', () => set(sd, fit[sd] - 1), { off: fit[sd] <= opts.min, id: sd + '-', name: 'Fewer, ' + t }),
          el('wizard-num', String(fit[sd])), button('+', () => set(sd, fit[sd] + 1), { off: fit[sd] >= opts.max, id: sd + '+', name: 'More, ' + t })));
        return { msg: 'How many buttons does the frame have?', sub: 'Count each side. Rockers are the double buttons in the corners.',
          body: [grid, el('wizard-row', el('wizard-name', 'ROCKERS'), button('YES', () => set('rk', true), { on: fit.rk }), button('NO', () => set('rk', false), { on: !fit.rk }))],
          row: [button('CANCEL', close), button('NEXT', () => go('align'), { cls: 'wizard-done' })] };
      },
      align() {
        const flat = side === 't' || side === 'b', by = (at, gap) => () => { opts.shift(side, { at, gap }); };
        return { msg: 'Line the labels up with the buttons', sub: 'Pick a side, then move its labels. Holding a button keeps moving them.',
          body: [el('wizard-row', ...SIDES.map(([sd, t]) => button(t, () => pickSide(sd), { on: side === sd }))),
            el('wizard-row', button(flat ? '◀ LEFT' : '▲ UP', by(-NUDGE, 0), { repeat: true, id: 'less' }), button(flat ? 'RIGHT ▶' : '▼ DOWN', by(NUDGE, 0), { repeat: true, id: 'more' }),
              button('CLOSER', by(0, -STRETCH), { repeat: true }), button('APART', by(0, STRETCH), { repeat: true }), button('RESET', () => opts.shift(side, null)))],
          row: flow ? [button('BACK', () => go('count')), button('NEXT', () => go('bind'), { cls: 'wizard-done' })] : [button('DONE', close, { cls: 'wizard-done' })] };
      },
      bind() {
        if (!armed) return { msg: 'Waiting for the game', sub: 'Binding the buttons needs the game to be running. This goes on by itself when it connects.',
          row: [...(flow ? [button('BACK', () => go('align'))] : []), button('FINISH LATER', close, { cls: 'wizard-done' })] };
        const cur = model.current(), b = binds(), has = b[cur] != null;
        return { count: `BUTTON ${model.step() + 1} OF ${model.steps()}`, msg: 'Press the frame button for ' + describe(cur),
          sub: has ? 'Now: button ' + b[cur] + '. Press it again, or another.' : 'Not bound yet.',
          row: [button('BACK', back, { off: !model.canBack() && !flow }), button('REDO', redo, { off: !model.canRedo() }),
            button(has ? 'KEEP' : M.isRocker(cur) ? 'REQUIRED' : 'SKIP', skip, { off: !model.canSkip(b), id: 'skip' }), button('DONE', close, { cls: 'wizard-done' })] };
      },
      pair: () => ({ msg: 'Press any button on the frame for ' + opts.profile, sub: 'Its bound buttons stay as they are.', row: [button('CANCEL', close)] }),
    };
    function render() {
      const had = panel.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      panel.textContent = '';
      panel.hidden = !mode;
      if (!mode) return;
      const v = DRAW[mode]();
      const what = flow ? `SET UP ${opts.profile}, STEP ${STEPS.indexOf(mode) + 1} OF ${STEPS.length}` : { align: 'LABELS', bind: 'BIND FRAME', pair: 'PAIR FRAME' }[mode] + ', ' + opts.profile;
      panel.append(el('wizard-title', what + (v.count ? '. ' + v.count : '')), el('wizard-msg', v.msg), el('wizard-sub', v.sub), ...(v.body || []));
      if (note) panel.append(el('wizard-note', note));
      if (note && capture().result === 'conflict') panel.append(button('BIND ANYWAY', () => opts.send('cougar.force', {}), { cls: 'wizard-force' }));
      if ((mode === 'bind' || mode === 'pair') && state && state.live && state.live.bgInput === false)
        panel.append(el('wizard-hint', 'In flight, the frame works only while the game window has focus. UNFOCUSED INPUT, in SETTINGS, lifts that.'));
      panel.append(el('wizard-row', ...v.row));
      const same = had && Array.from(panel.querySelectorAll('button')).find(b => b.dataset.id === had);
      if (same) same.focus();
    }
    function pickSide(sd) { if (mode !== 'align') return; side = sd; render(); opts.onChange(); }

    function describe(input) {
      const r = /^(tl|tr|bl|br)([-+])$/.exec(input || '');
      if (!r) return input;
      const corner = { tl: 'top-left', tr: 'top-right', bl: 'bottom-left', br: 'bottom-right' }[r[1]];
      return 'the ' + corner + ' rocker, ' + (r[2] === '-' ? 'left (−) half' : 'right (+) half');
    }

    // ── From the plugin ───────────────────────────────────────────────────────────────────
    function onState(data) {
      state = data;
      const cap = capture();
      if (mode === 'bind' && !armed) beginBind();
      else if (armed && typeof cap.seq === 'number' && cap.seq !== lastSeq) {
        const fresh = lastSeq >= 0, done = cap.done || {};
        lastSeq = cap.seq;
        if (fresh && mode === 'pair' && cap.result === 'paired' && done.profile === opts.profile) { close(); return; }
        if (fresh && mode === 'bind') {
          if (cap.result === 'bound' && done.profile === opts.profile && done.input === model.current()) {
            model.bound(armedPrev, binds()[model.current()]);
            next();
            return;
          }
          if (cap.result === 'conflict' && cap.owner) note = 'That button is already ' + cap.owner.profile + ' ' + describe(cap.owner.input) + '. Press another, or bind it here anyway.';
          else if (cap.result === 'other-device') note = 'That button is on another frame. Press one on the frame for ' + opts.profile + ', or pair another in LAYOUTS, THIS MFD.';
        }
      }
      if (mode) render();
    }

    return {
      active: () => mode !== null,
      // What the glass shows meanwhile: the frame's buttons, with the side being moved or the button that
      // is asked for. Pairing leaves the page as it is.
      sheet() {
        if (!mode || mode === 'pair') return null;
        const m = mode === 'bind' && armed ? /^([TBLR])(\d+)$/.exec(model.current() || '') : null;
        return { side: mode === 'align' ? side : null, key: m ? m[1].toLowerCase() + (m[2] - 1) : mode === 'bind' && armed ? model.current() : null };
      },
      pickSide,
      state(data) { onState(data); opts.onChange(); },
      latest: () => state,
      me,
      startSetup: () => start('count', true),
      startAlign: () => start('align'),
      startBind() { if (state) start('bind'); },
      startPair() {
        if (!state) return;
        lastSeq = seqNow();
        start('pair');
        armed = true;
        opts.send('cougar.arm', { wname: opts.profile, bind: 'pair' });
      },
    };
  }

  root.CougarWizardUi = { create };
})(typeof self !== 'undefined' ? self : this);
