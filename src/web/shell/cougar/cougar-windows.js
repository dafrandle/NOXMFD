// Dialogues on the COUGAR glass (docs/cougar-mfd.md, Dialogues), as windows over whatever page is open.
// A window takes every button on the frame until it's closed, and stops short of the edges, so the page
// beneath stays visible. cougar-dialogues.js says what each dialogue does, without naming a button. This
// file fits that to the frame. Adds its methods to the toolkit's Dash (cougar-dash.js).
//
// A dialogue returns { title, info, msg } and either
//   lines   rows to pick from: { t, d explanation, r value, rc, c, lamp, sw, dim, open, colors, tint }
//           with acts (buttons for the picked row), tl/tr (steppers) and start (the first pick), or
//   L, R    buttons, with mid (lines of text in the middle: { t, z: 'big' | 'mid' | 'small' }),
// and in both cases cmds (buttons for the whole dialogue), k (what the pick is remembered under), back
// (what BACK does instead of closing a level).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./cougar-draw.js') : root.CougarDraw;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const { CH, tt, box, line, wideOf, fitSize, wrapAt } = D, { Dash, G } = T;
  const PAD = 52;     // how much of the page shows around a window
  const HOLD = 800;   // ms, for anything that's hard to undo

  // One open dialogue: its levels, and the picked row and scroll position of each.
  class Win {
    constructor(part, page, level) {
      this.d = part;
      this.page = page;
      this.opened = new Set();
      this.st(page).lv = level ? [level] : [];
      this.base = level ? 1 : 0;
    }
    get shared() { return this.d.shared; }
    get live() { return this.d.live; }
    st(id) {
      const S = this.d.shell.kept, first = this.d.shell.dialogues.INIT[id] || {};
      return S[id] || (S[id] = Object.assign({ lv: [], sel: {}, top: {} }, JSON.parse(JSON.stringify(first))));
    }
    get s() { return this.st(this.page); }
    open(id, level) { this.st(id).lv.push(level); }
    say(t) { this.d.say(t); }
    get done() { return this.s.lv.length < this.base; }
    get deep() { return this.s.lv.length > this.base; }
    // True when the window itself should close.
    back(v) {
      if (v.back) v.back(); else if (this.deep) this.s.lv.pop(); else return true;
      return this.done;
    }
    view() { return this.d.shell.dialogues.P[this.page](this.s, this); }
  }

  const real = l => (l || []).filter(Boolean), blank = () => ({ t: '', off: true });
  // A button for a control. A hold fills it, and a short press only says that it needs a hold.
  const button = (it, d) => !it ? blank() : Object.assign({}, it, it.hold && it.dis ? { hold: undefined, s: 'hold' }
    : it.hold ? { c: 'r', s: 'hold', ms: HOLD, hold: it.go, go: () => d.say('HOLD THE BUTTON TO ' + (it.verb || it.t)) } : {});
  const turn = c => c ? [-1, 1].map(k => ({ t: k < 0 ? c.a : c.b, s: c.c.toLowerCase(), go: () => c.f(k) })) : [];

  Object.assign(Dash.prototype, {
    openWin(page, level) { (this.win || (this.win = [])).push(new Win(this, page, level)); this.shell.opened(page); },
    // A group without room for its buttons opens as a short window along the edge that has MENU.
    openQuick(id) { (this.win || (this.win = [])).push({ quick: id }); },
    closeWin() { this.win.pop(); if (!this.win.length) this.win = null; },

    fitWin() {
      const w = this.win[this.win.length - 1], slots = this.slots(), home = this.home;
      this.inset = PAD;
      this.failed = false;
      if (w.quick) return this.fitQuick(w, slots, home);
      const v = w.view(), s = w.s, key = v.k || 'lv' + s.lv.length;
      const close = { t: w.deep || this.win.filter(x => !x.menu).length > 1 ? 'BACK' : 'CLOSE', kind: 'menu', go: () => { if (w.back(v)) this.closeWin(); } };
      const cmds = real(v.cmds).map(x => button(x, this)), tries = [], SP = tiers => ({ spread: true, tiers });
      if (v.lines) {
        const N = v.lines.length, sel = s.sel[key] = Math.max(0, Math.min(s.sel[key] ?? v.start ?? 0, N - 1)), row = v.lines[sel];
        const move = k => { s.sel[key] = Math.max(0, Math.min(N - 1, sel + k)); };
        const arrows = [{ t: '▲', go: () => move(-1) }, { t: '▼', go: () => move(1) }];
        const acts = v.acts || [], value = v.tr || v.tl || null, steps = turn(value);
        // A value with a list of choices takes − and +, or a button for each choice if there's room.
        const either = steps.length && acts.length && acts.every(a => a && a.cur !== undefined);
        for (const direct of [true, false]) for (const gaps of [true, false]) for (const big of either ? [true, false] : [true]) {
          const list = (gaps ? acts : real(acts)).map(x => button(x, this)), n = slots.l.length, g = [];
          const sl = direct ? { t: slots.t, r: slots.r, b: slots.b } : slots;
          if (!direct && row && row.open) list.unshift({ t: 'OPEN', fold: 1, go: row.open });
          if (!direct || N > n) g.push(G('move', '', 'b', [arrows]));
          if (either) g.push(big ? G('acts', '', 'r', [list], SP(['r', 'b', 't', 'l'])) : G('value', '', 'r', [steps]));
          else {
            if (list.length) g.push(G('acts', '', 'r', [list], SP(['r', 'b', 't', 'l'])));
            if (steps.length) g.push(G('value', '', 'b', [steps]));
          }
          if (cmds.length) g.push(G('cmds', '', 'tb', [cmds], SP(['t', 'b', 'r', 'l'])));
          tries.push({ g, sl, rows: { v, N, sel, key, direct, n } });
        }
        this.Wk = { tl: { c: 'MOVE', a: '▲', b: '▼', f: move }, tr: value };
      } else {
        const top = [...cmds, ...real([v.tl, v.tr]).flatMap(turn)], g = [];
        for (const [id, l, tiers] of [['left', v.L, ['l', 'b', 't', 'r']], ['right', v.R || v.acts, ['r', 'b', 't', 'l']]])
          if (real(l).length) g.push(G(id, '', id[0], [real(l).map(x => button(x, this))], SP(tiers)));
        if (top.length) g.push(G('cmds', '', 'tb', [top], SP(['t', 'b', 'r', 'l'])));
        tries.push({ g, sl: slots, grid: true });
        this.Wk = { tl: v.tl, tr: v.tr };
      }
      let got, use;
      for (use of tries) {
        const pick = Object.fromEntries(use.g.map(g => [g.id, 0]));
        got = this.tryPlace(use.g, pick, use.sl);
        if (got) { this.pick = pick; break; }
      }
      if (!got) { this.failed = true; use = Object.assign({}, tries[tries.length - 1], { g: [], sl: slots }); got = this.tryPlace([], {}, slots); this.pick = {}; }
      this.groups = use.g;
      const on = this.seat(got, use.sl, close, !use.grid);
      this.rows = use.rows || null;
      this.v = v;
      if (use.rows && use.rows.direct && !this.failed) {
        const { N, n, sel } = use.rows, first = this.scroll(s, key, sel, N, n);
        on.l = slots.l.map((p, i) => {
          const a = first + i, row = v.lines[a], k = 'l' + p.i;
          const it = row ? { t: row.t, row: i, go: () => { s.sel[key] = a; if (row.open) row.open(); } } : blank();
          this.K[k] = it;
          return { it, k, at: p.at };
        });
      }
      return on;
    },
    // Keeps the picked row in view.
    scroll(s, key, sel, N, n) {
      let top = Math.max(0, Math.min(s.top[key] || 0, N - n));
      if (sel < top) top = sel;
      if (sel >= top + n) top = sel - n + 1;
      return s.top[key] = top;
    },
    fitQuick(w, slots, home) {
      const g = this.def.groups(this.s, this).find(x => x.id === w.quick) || { name: '', forms: [[]] };
      const items = g.forms[g.forms.length - 1].map(x => Object.assign({}, x, { k: undefined, card: undefined }));
      const near = sd => home === 't' ? slots[sd] : [...slots[sd]].reverse(), close = { t: 'CLOSE', kind: 'menu', go: () => this.closeWin() };
      const spots = slots[home].map(p => [home, p]);
      near('l').forEach((p, i) => { spots.push(['l', p]); if (near('r')[i]) spots.push(['r', near('r')[i]]); });
      const K = {}, on = { t: [], b: [], l: [], r: [] };
      [close, ...items].slice(0, spots.length).forEach((it, i) => { const [sd, p] = spots[i], k = sd + p.i; K[k] = it; on[sd].push({ it, k, at: p.at }); });
      for (const sd of 'lr') on[sd].sort((a, b) => a.at - b.at);
      const far = [...on.l, ...on.r].map(p => home === 't' ? p.at : this.H - p.at);
      this.quick = { name: g.name, deep: Math.max(158, ...far.map(y => y + 44), far.length && 164 + 62 * Math.max(on.l.length, on.r.length)) };
      Object.assign(this, { K, on, pick: {}, groups: [], rows: null, v: null, Wk: {} });
      return on;
    },

    // ── Drawing ───────────────────────────────────────────────────────────────────────────
    drawWin() {
      const on = this.fitWin(), quick = this.win[this.win.length - 1].quick && this.quick, { home, W: wide, H: tall } = this, x0 = PAD, x1 = wide - PAD, W = x1 - x0;
      const y0 = quick && home === 'b' ? tall - quick.deep - 8 : PAD, y1 = quick && home === 't' ? quick.deep + 8 : tall - PAD;
      const shown = sd => (on[sd] || []).filter(p => !p.it.off && p.it.row === undefined);
      this.band = { t: shown('t').length ? 64 : 8, b: shown('b').length ? 64 : 8 };
      const width = sd => !shown(sd).length ? 0 : 34 + Math.max(...shown(sd).map(({ it }) =>
        Math.max(Math.min(400, wideOf(it.t, 27) + (it.fold ? 15 : 0)) + (it.sw ? 34 : 0), it.s ? Math.min(420, wideOf(it.s, 19)) : 0)));
      this.col = { l: width('l'), r: width('r') };
      let g = box(x0, y0, W, y1 - y0, 'win');
      // Lines from the buttons that work to the window. The other buttons do nothing.
      for (const sd of 'tb') shown(sd).forEach(p => { g += line(p.at, sd === 't' ? 0 : tall, p.at, sd === 't' ? (quick && home === 'b' ? 0 : PAD) : tall - PAD, 'tie2', 3); });
      const v = this.v, title = quick ? quick.name : v.title, info = quick ? '' : v.info || '', ty = quick && home === 'b' ? y0 + 34 : y0 + this.band.t + 28;
      g += box(x0 + 2, ty - 27, W - 4, 38, 'wtitle') + tt(x0 + 18, ty, title, 'a', 'start', fitSize(title, W - 40, 28)) +
        (info ? tt(x1 - 18, ty, info, 'n', 'end', fitSize(info, W - 60 - wideOf(title, 28), 22)) : '');
      const top = ty + 16, foot = quick ? 0 : 40, bot = y1 - this.band.b - foot;
      this.edge = [top, quick ? y1 : bot + foot];
      this.high = {};
      for (const sd of 'lr') if (on[sd]) this.settle(on[sd], sd);
      const R = this.R = { x: x0 + this.col.l + 8, y: top, w: W - this.col.l - this.col.r - 16, h: bot - top };
      this.help = '';
      if (this.rows) g += this.drawRows(on, R);
      else if (v && v.mid) g += this.drawMid(R, v.mid);
      // The bottom line: a message, or the explanation of the picked row when the rows are too low for it.
      if (!quick) {
        const t = v.msg || this.help;
        if (t) g += tt(wide / 2, y1 - this.band.b - 13, t, v.msg ? 'a' : 'n', 'middle', fitSize(t, W - 40, 20));
      }
      if (this.msg) {
        const z = fitSize(this.msg, W - 40, 24), y = quick ? (home === 't' ? y1 + 14 : y0 - 52) : y1 - this.band.b - 39, w = quick ? wideOf(this.msg, z) + 32 : W - 4;
        g += box(wide / 2 - w / 2, y, w, 38, 'f-a') + tt(wide / 2, y + 27, this.msg, 'k', 'middle', z);
      }
      for (const sd in on) shown(sd).forEach(p => { g += this.label(p, sd, false); });
      this.Rk = {};
      if (this.fitN.rk) for (const c in this.Wk) if (this.Wk[c]) this.Rk[c] = this.Wk[c];
      return `<g class="window">${g}${this.rockers(this.Rk, 'w')}</g>`;
    },
    drawRows(on, R) {
      const { v, N, sel, key, direct, n } = this.rows, s = this.win[this.win.length - 1].s, hasD = v.lines.some(l => l.d || l.colors), low = hasD ? 66 : 46;
      if (!N) return tt(R.x + R.w / 2, R.y + R.h / 2, v.empty || 'NOTHING HERE', 'n', 'middle', fitSize(v.empty, R.w - 20, 24));
      const rowH = Math.max(46, Math.min(hasD ? 84 : 58, Math.max(R.h / N, 46)));
      const fit = direct ? n : Math.max(1, Math.min(N, Math.floor(R.h / rowH))), h = direct ? R.h / n : Math.min(R.h / fit, hasD ? 96 : 66), H = Math.min(h - 4, 112);
      // Each row is level with its button where it can be. The title and the bottom line push the outer
      // rows inward.
      const mid = direct ? on.l.map(p => p.at) : [];
      mid.forEach((y, i) => { mid[i] = Math.max(y, i ? mid[i - 1] + H + 4 : R.y + H / 2); });
      for (let i = mid.length - 1; i >= 0; i--) mid[i] = Math.min(mid[i], i < mid.length - 1 ? mid[i + 1] - H - 4 : R.y + R.h - H / 2);
      const top = this.scroll(s, key, sel, N, fit), bar = N > fit ? 14 : 0, x = R.x, w = R.w - bar, showD = H + 4 >= low;
      this.help = !showD && v.lines[sel].d ? v.lines[sel].d : '';
      let g = '';
      for (let i = 0; i < fit && top + i < N; i++) {
        const l = v.lines[top + i], y = direct ? mid[i] - H / 2 : R.y + i * h, lead = l.sw || l.lamp !== undefined ? 38 : 0, X = x + 16 + lead;
        const r = l.r === undefined ? '' : String(l.r), rz = fitSize(r, w * 0.5, 23), rw = r ? wideOf(r, rz) + 20 : 0;
        const name = l.t + (l.open ? ' ▸' : ''), z = fitSize(name, w - 32 - lead - rw, 27);
        const rows = showD && l.d ? wrapAt(l.d, 18, w - 32 - lead) : [], show = rows.slice(0, Math.max(1, Math.floor((H - 38) / 21)));
        if (rows.length > show.length) show[show.length - 1] = show[show.length - 1].slice(0, -1) + '…';
        const by = y + (H - (27 + show.length * 21 + (l.colors && showD ? 22 : 0))) / 2 + 22;
        let q = top + i === sel ? box(x, y, w, H, 'pickrow') + box(x, y, 6, H, 'f-w') : '';
        if (l.lamp !== undefined) q += `<circle cx="${x + 28}" cy="${y + H / 2}" r="9" class="${l.lamp ? 'f-g' : 's-n'}" stroke-width="2"/>`;
        if (l.sw) q += `<rect x="${x + 15}" y="${y + H / 2 - 13}" width="26" height="26" fill="${D.esc(l.sw)}" class="swatch"/>`;
        q += tt(X, by, name, l.dim ? 'd' : l.c || 'w', 'start', z) + (r ? tt(x + w - 14, by, r, l.rc || 'n', 'end', rz) : '');
        show.forEach((t, k) => { q += tt(X, by + 23 + k * 21, t, l.dc || 'n', 'start', 18); });
        if (l.colors && showD) l.colors.forEach((c, k) => { q += `<rect x="${X + k * 44}" y="${by + 9}" width="38" height="12" fill="${D.esc(c)}"/>`; });
        const p = direct && on.l[i];
        g += p ? `<g data-k="${p.k}">${box(0, y, x + w, H, 'blank')}${q}<path d="M0 ${p.at}L${x} ${(y + H / 2).toFixed(1)}" class="tie2" stroke-width="3"/></g>`
          : `<g data-row="${top + i}">${box(x, y, w, H, 'blank')}${q}</g>`;
      }
      if (bar) g += box(x + w + 6, R.y, 5, R.h, 'dimbar') + box(x + w + 6, R.y + R.h * top / N, 5, R.h * fit / N, 'f-g');
      return g;
    },
    // Typing and waiting screens: a few lines in the middle.
    drawMid(R, mid) {
      const SIZE = { big: 52, mid: 34, small: 24 }, cx = R.x + R.w / 2;
      const lines = mid.map(l => { const t = l.t || ' '; return { t, big: l.z === 'big', c: l.c || (l.z === 'big' ? 'w' : l.z === 'mid' ? 'a' : 'n'), z: fitSize(t, R.w - 30, SIZE[l.z || 'small']) }; });
      let y = R.y + (R.h - lines.reduce((n, l) => n + l.z * 1.5, 0)) / 2, g = '';
      lines.forEach(l => {
        y += l.z * 1.5;
        const w = Math.max(200, wideOf(l.t, l.z) + 30);
        g += tt(cx, y - l.z * 0.4, l.t, l.c, 'middle', l.z) + (l.big ? line(cx - w / 2, y - l.z * 0.12, cx + w / 2, y - l.z * 0.12, 's-g', 2) : '');
      });
      return g;
    },
  });

  const api = { Win, PAD };
  if (node) module.exports = api; else root.CougarWindows = api;
})(typeof self !== 'undefined' ? self : this);
