// What the COUGAR settings dialogues (cougar-setup.js) need a browser for: files, the keyboard, full
// screen, and the colors that themes start from.
(function (root) {
  // ── Files ───────────────────────────────────────────────────────────────────────────────
  function openFile(url, name) {
    const a = document.createElement('a');
    a.href = url; a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
    document.body.appendChild(a); a.click(); a.remove();
  }
  function saveFile(name, text) {
    if (text == null) return;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    openFile(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ── Keyboard ────────────────────────────────────────────────────────────────────────────
  // Typing goes to a hidden input. The shared key handlers (remote-keybinds.js, layout-keydown.js) leave
  // inputs alone, so a letter in a name doesn't also fire a keybind.
  //   typing()      whether a name is being typed now
  //   type(key)     takes one key of it
  function createKeyboard(input, o) {
    let capture = null;
    const wanted = () => !!capture || o.typing();
    function step(e) {
      if (capture) {
        e.preventDefault();
        const done = v => { const c = capture; capture = null; if (c(v) === false) capture = c; o.changed(); };
        if (e.type === 'keydown' && e.code === 'Escape') { done(null); return; }
        const s = root.KeybindsKeymap.captureStep(e);
        if (!s) return;
        if ('pending' in s) { capture(s); o.changed(); } else done(s);
      } else if (e.type === 'keydown' && !e.ctrlKey && !e.metaKey && o.typing() && o.type(e.key)) { e.preventDefault(); o.changed(); }
      input.value = '';
    }
    input.addEventListener('keydown', step);
    input.addEventListener('keyup', step);
    return {
      capture(cb) { capture = cb; this.sync(); },
      // Takes the focus while there's something to type, and gives it back after.
      sync() {
        if (wanted()) { if (document.activeElement !== input) input.focus({ preventScroll: true }); }
        else if (document.activeElement === input) input.blur();
      },
    };
  }

  // ── Full screen ─────────────────────────────────────────────────────────────────────────
  // A browser only allows this right after a click or a key, and a frame's button is neither.
  function fullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen(); return true; }
    if (!navigator.userActivation || !navigator.userActivation.isActive) return false;
    document.documentElement.requestFullscreen().catch(() => {});
    return true;
  }

  // ── Colors ──────────────────────────────────────────────────────────────────────────────
  // A token's value in colors.css, whatever theme is active, as #rrggbb.
  let rule;
  function findRule(sheets) {
    for (const sheet of sheets) {
      let rules;
      try { rules = sheet.cssRules; } catch (e) { continue; }   // another origin's sheet
      for (const r of rules) {
        const got = r.styleSheet ? findRule([r.styleSheet]) : r.selectorText === ':root' && /\/colors\.css$/.test(sheet.href || '') ? r.style : null;
        if (got) return got;
      }
    }
    return null;
  }
  const known = {};
  function defaultColor(token) {
    if (known[token]) return known[token];
    rule = rule || findRule(document.styleSheets);
    const raw = rule ? rule.getPropertyValue(token).trim() : '';
    const probe = document.createElement('span');
    probe.style.color = /^\d+\s*,/.test(raw) ? `rgb(${raw})` : raw || `var(${token})`;
    document.body.appendChild(probe);
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    g.fillStyle = getComputedStyle(probe).color;
    probe.remove();
    // Drawn and read back, because a computed color may be written in a form without numbers for red,
    // green and blue.
    g.fillRect(0, 0, 1, 1);
    return known[token] = '#' + [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
  }

  root.CougarHost = { openFile, saveFile, createKeyboard, fullscreen, defaultColor };
})(self);
