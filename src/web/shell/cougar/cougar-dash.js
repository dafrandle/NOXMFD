// The COUGAR layout's toolkit (docs/cougar-mfd.md, The toolkit): one page on the glass, at 100%, 60% or
// 40% of it. A page lists groups of functions, most important first, and never names a button. This file
// fits the groups to the buttons on the sides the page gets, whatever their number, draws the labels,
// and leaves the page the rectangle that is left (R).
//
// No DOM here: a part turns state into SVG text and a table of what each button does (K), and the shell
// (cougar.js) puts that on the glass and passes presses back. A button is named by its side and place,
// t0 l3 r1 b4, counted from the left or the top; a rocker half is tl- tl+ tr- and so on.
(function (root) {
  const D = typeof module !== 'undefined' && module.exports ? require('./cougar-draw.js') : root.CougarDraw;
  const { CH, tt, box, line, lim, tallH, flat, upright, glyphs, wideOf } = D;

  const SEAM = 0.6;                                   // where a split divides the glass, as a share of its height
  const SIDES = { 100: 'tblr', 60: 'tlr', 40: 'blr' };
  const PINS = 3;                                     // saved views (cougar-views.js)
  // A page whose contacts take the closest button (`nearest`) looks for closer ones this often (ms), and
  // moves a contact only if that shortens the lines by this much, so none of them flickers between two.
  const REDEAL = 1000, CLOSER = 60;
  // A press this soon (ms) after a move was meant for the contact that had the button.
  const LATE = 500;
  // A button's number is this much larger than the name beside it.
  const BIG = 1.25;
  const HOLD = 500;                                   // ms: a hold, unless the item says otherwise (ms)
  const FIT = { t: 5, l: 5, r: 5, b: 5, rk: true };   // the Cougar's and WinWing's frames
  const MIN_KEYS = 4, MAX_KEYS = 12;

  // The size of the glass in units. The shorter side is always 1000, and a unit is as wide as it is tall,
  // so circles are round in a window of any shape.
  const glassOf = (w, h) => { const u = Math.min(w, h) / 1000; return { W: +(w / u).toFixed(1), H: +(h / u).toFixed(1) }; };

  // Where button i of n sits along its side, as a share of the side. The rockers have the corners.
  const SPAN = 0.82;
  const keyAt = (i, n) => 0.5 + SPAN * ((i + 0.5) / n - 0.5);
  // The player can move a side's labels to line them up with the frame's buttons: `at` is how far along
  // the side, as a share of it, and `gap` stretches the distance between them.
  const STILL = { at: 0, gap: 1 };
  const shiftOf = (fit, sd) => (fit.shift && fit.shift[sd]) || STILL;
  const long = (sd, glass) => 'tb'.includes(sd) ? glass.W : glass.H;
  // A side's buttons: i, where the label goes (`at`), and where the button would be unmoved (`share`), which
  // decides what it's for. A moved label can't change the part of a split its button belongs to.
  function keysOf(fit, sd, glass) {
    const { at, gap } = shiftOf(fit, sd), n = fit[sd];
    return Array.from({ length: n }, (_, i) => { const share = keyAt(i, n); return { i, share, at: +(long(sd, glass) * (0.5 + at + (share - 0.5) * gap)).toFixed(1) }; });
  }
  const pitchOf = (fit, sd, glass) => long(sd, glass) * SPAN * shiftOf(fit, sd).gap / fit[sd];
  // Labels stay readable and on the glass, and those along the top and bottom clear of the rockers' names.
  function cleanShift(s, sd, n, rk) {
    const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d, edge = rk && 'tb'.includes(sd) ? 0.08 : 0.04;
    const gap = lim(num(s && s.gap, 1), Math.max(0.6, 0.055 * n / SPAN), 1.2), most = Math.max(0, 0.5 - edge - (0.5 - keyAt(0, n)) * gap);
    return { at: +lim(num(s && s.at, 0), -most, most).toFixed(4), gap: +gap.toFixed(4) };
  }

  // Button counts and label positions from a saved profile, made safe.
  function cleanFit(f) {
    const out = {};
    'tlrb'.split('').forEach(sd => {
      const n = Math.round(f && f[sd]);
      out[sd] = n >= MIN_KEYS && n <= MAX_KEYS ? n : FIT[sd];
    });
    out.rk = !(f && f.rk === false);
    out.shift = {};
    'tlrb'.split('').forEach(sd => { out.shift[sd] = cleanShift(f && f.shift && f.shift[sd], sd, out[sd], out.rk); });
    return out;
  }

  // A group of functions. `forms` runs from the fewest buttons to the most, and every form does the
  // whole job. `side` is the sides it prefers, in order. Options:
  //   fold    with no room, the group becomes one button that opens it as a short window
  //   opt     with no room, it's left out, because the same function is on another page
  //   greedy  grows before the others        late, end  grow after them, `end` last
  //   spread  its buttons may be on several sides, filled tier by tier (`tiers`)
  //   only    never leaves the sides it names
  const G = (id, name, side, forms, o = {}) => Object.assign({ id, name, side,
    forms: o.fold ? [[{ t: name, k: o.k, fold: id }], ...forms] : o.opt ? [[], ...forms] : forms }, o);

  class Dash {
    // shell: { fit, live, pages (id -> definition), names (id -> label), states, shared, ... } (cougar.js).
    constructor(shell, page, size) {
      this.shell = shell; this.page = page; this.size = size;
      this.def = shell.pages[page];
      this.s = shell.states[page] || (shell.states[page] = JSON.parse(JSON.stringify(this.def.init || {})));
      this.root = this.def.menu ? { menu: true, path: [] } : null;   // MAIN is the menu itself
      this.win = null; this.msg = ''; this.K = {}; this.Rk = {}; this.R = null;
    }
    get fitN() { return this.shell.fit; }
    get live() { return this.shell.live; }
    // The size of the whole glass, and how far down a split divides it.
    get W() { return this.shell.glass.W; }
    get H() { return this.shell.glass.H; }
    get seamY() { return this.H * SEAM; }
    pitch(sd) { return pitchOf(this.fitN, sd, this.shell.glass); }
    get shared() { return this.shell.shared; }
    // The side MENU is on.
    get home() { return this.size === 40 ? 'b' : 't'; }
    // What's open over the page: its menu, or a window that takes every button on the frame.
    get menu() { return this.win ? !!this.win[this.win.length - 1].menu : !!this.root; }
    get modal() { return !!this.win && !this.menu; }
    // A message on this part for a moment.
    say(t) { this.shell.say(this, t); }

    // The buttons this page gets. In a split, the seam shares out the ones on the left and right.
    slots() {
      const { size, modal, menu, fitN } = this, out = {};
      const row = sd => keysOf(fitN, sd, this.shell.glass);
      const above = sd => row(sd).filter(p => p.share < SEAM).pop();
      // One button on the right splits the screen, and one on the left is PIN. PIN is for the whole
      // display, so the lower page of a split doesn't have it. A window has neither.
      this.seam = modal ? null : size === 40 ? row('r').find(p => p.share >= SEAM) : above('r');
      this.pinSlot = modal || size === 40 ? null : above('l');
      for (const sd of modal ? 'tblr' : SIDES[size]) {
        const fixed = sd === 'r' ? this.seam : sd === 'l' ? this.pinSlot : null;
        out[sd] = row(sd)
          .filter(p => modal || 'tb'.includes(sd) || size === 100 || (size === 60 ? p.share < SEAM : p.share >= SEAM))
          .filter(p => !fixed || p.i !== fixed.i)
          .filter(p => modal || menu || !this.def.ok || this.def.ok(sd, p.share, size));
      }
      return out;
    }

    // ── Fitting ───────────────────────────────────────────────────────────────────────────
    // Groups are placed in order of importance. If that leaves one without room, the ones that need
    // buttons side by side go first.
    place(groups, pick, slots) {
      const n = g => g.spread ? 0 : g.forms[pick[g.id]].length;
      return this.tryPlace(groups, pick, slots) || this.tryPlace([...groups].sort((a, b) => n(b) - n(a)), pick, slots);
    }
    tryPlace(groups, pick, slots) {
      const home = this.home, free = {}, got = {};
      for (const sd in slots) { free[sd] = slots[sd].length; got[sd] = []; }
      free[home]--;   // MENU
      for (const g of groups) {
        const items = g.forms[pick[g.id]];
        if (!items.length) continue;
        if (g.spread) {
          let left = items.length;
          const take = {};
          for (const tier of g.tiers || ['lr', 't', 'b']) {
            const sides = [...tier].filter(x => free[x] > 0);
            let turn = 0, idle = 0;
            while (left && sides.length && idle < sides.length) {
              const x = sides[turn++ % sides.length];
              if ((take[x] || 0) < free[x]) { take[x] = (take[x] || 0) + 1; left--; idle = 0; } else idle++;
            }
          }
          if (left) return null;
          let at = 0;
          for (const x in take) { got[x].push({ g, items: items.slice(at, at += take[x]) }); free[x] -= take[x]; }
        } else {
          const sd = [...new Set([...g.side, ...(g.only ? '' : 'tblr')])].find(x => free[x] >= items.length);
          if (!sd) return null;
          got[sd].push({ g, items });
          free[sd] -= items.length;
        }
      }
      return got;
    }
    fit(again) {
      const slots = this.slots(), pick = {}, groups = this.def.groups(this.s, this);
      groups.forEach(g => { pick[g.id] = 0; });
      let got = this.place(groups, pick, slots);
      // On the smallest frames, groups become one button each until the page fits, least important first.
      for (const g of [...groups].reverse()) {
        if (got) break;
        if (g.fold || g.only || g.spread || g.opt || g.forms[0].length < 2) continue;
        g.forms = [[{ t: g.name, k: g.k, fold: g.id }], ...g.forms];
        g.fold = true;
        got = this.place(groups, pick, slots);
      }
      this.failed = !got;
      if (!got) got = this.place([], {}, slots);
      else {
        const grow = (g, to) => {
          const was = pick[g.id];
          pick[g.id] = to;
          const next = this.place(groups, pick, slots);
          if (next) { got = next; return true; }
          pick[g.id] = was;
          return false;
        };
        const climb = list => {
          for (let more = true; more;) {
            more = false;
            for (const g of list) for (let to = pick[g.id] + 1; to < g.forms.length; to++) if (grow(g, to)) { more = true; break; }
          }
        };
        groups.filter(g => g.fold).forEach(g => { for (let to = 1; to < g.forms.length && !pick[g.id]; to++) grow(g, to); });
        groups.filter(g => g.greedy).forEach(g => climb([g]));
        climb(groups.filter(g => !g.opt && !g.late));
        climb(groups.filter(g => g.opt && !g.end && !g.late));
        climb(groups.filter(g => g.late));
        climb(groups.filter(g => g.end));
      }
      const menu = { t: 'MENU', s: this.shell.nameOf(this.page), kind: 'menu', go: () => this.openMenu(), hold: () => this.shell.back(this) };
      const on = this.seat(got, slots, menu);
      this.seatFixed(on);
      this.pick = pick;
      this.groups = groups;
      // How many contacts fit is only known now, so a page that numbers its pages is laid out once more.
      const cap = groups.some(g => g.id === 'contacts') && pick.contacts + 1;
      if (cap && this.def.deal && this.capNow !== cap && !again) { this.capNow = cap; return this.fit(true); }
      return on;
    }
    // Gives each placed function its button. Spare buttons become gaps between groups. A side with
    // nothing else on it is centered, unless `still` is set: then groups start at the top, so they don't
    // move when the picked row changes.
    seat(got, slots, menu, still) {
      const home = this.home, K = {}, on = {};
      for (const sd in slots) {
        const sets = got[sd].sort((a, b) => !!a.g.end - !!b.g.end), n = slots[sd].length;
        const used = sets.reduce((k, x) => k + x.items.length, 0) + (sd === home ? 1 : 0);
        let spare = n - used, at = 0;
        on[sd] = [];
        const add = it => { const p = slots[sd][at++], k = sd + p.i; K[k] = it; on[sd].push({ it, k, at: p.at }); };
        if (sd === home) { add(menu); if (spare > 0 && sets.length) { at++; spare--; } }
        const gaps = Math.min(Math.max(0, sets.length - 1), Math.max(0, spare));
        if (sd !== home && !still) at += Math.floor((spare - gaps) / 2);
        sets.forEach((x, i) => { x.items.forEach(add); if (i < gaps) at++; });
      }
      this.K = K;
      this.on = on;
      return on;
    }
    // SPLIT and PIN, which keep their buttons on every page.
    seatFixed(on) {
      const fixed = [['r', this.seam, () => this.shell.splitItem(this)], ['l', this.pinSlot, () => this.shell.pinItem(this)]];
      for (const [sd, p, make] of fixed) {
        if (!p) continue;
        const k = sd + p.i, it = make();
        this.K[k] = it;
        on[sd].push({ it, k, at: p.at });
        on[sd].sort((a, b) => a.at - b.at);
      }
    }
    // How many buttons a group has, so the drawing can leave out what the labels already show.
    n(id) { const g = (this.groups || []).find(x => x.id === id); return g ? g.forms[this.pick[id]].length : 0; }

    // ── Pressing ──────────────────────────────────────────────────────────────────────────
    press(k) {
      if (/^[tb][lr][-+]$/.test(k)) { const r = this.Rk[k.slice(0, 2)]; if (r) r.f(k[2] === '-' ? -1 : 1); return; }
      const it = this.K[k];
      if (!it || it.off) return;
      if (it.dis) this.say(it.dis);
      else if (it.fold && !it.go) this.openQuick(it.fold);
      else if (it.link) this.shell.open(this, it.link);
      else if (it.go) it.go();
      this.tidy();
    }
    // Gives a button back to the contact that has just moved off it, for the press that is coming now.
    recall(k) {
      const was = !this.win && this.late && this.late[k];
      if (was && this.shell.now() < was.until) this.K[k] = was.it;
    }
    // A dialogue that finished its job closes by itself.
    tidy() { while (this.win && this.win[this.win.length - 1].done) this.closeWin(); }

    // ── Labels ────────────────────────────────────────────────────────────────────────────
    label(p, sd, over) {
      if (p.z && !p.flat) return this.tall(p, sd, over);
      const { it, at } = p, x0 = (p.z ? 14 : 24) + (it.orbs ? 16 : 0), tb = 'tb'.includes(sd);
      const { W, H } = this, pitch = this.pitch(sd), q = this.inset, room0 = q ? 420 : 400;
      if (it.card) {
        const cw = this.col[sd];
        const r = tb ? { x: at - pitch / 2 + 4, y: sd === 't' ? 6 : H - this.band[sd], w: pitch - 8, h: this.band[sd] - 12 }
          : { x: sd === 'l' ? 8 : W - 8 - cw, y: p.y - this.high[sd] / 2 + 4, w: cw, h: this.high[sd] - 8 };
        return `<g data-k="${p.k}">${box(r.x, r.y, r.w, r.h, 'blank')}${it.card(r, sd)}</g>`;
      }
      const max = tb ? pitch - 8 : 400;
      let t = p.name || it.t, z = p.z || 27;
      if (wideOf(t, z) + (it.on !== undefined ? 8 : 0) > max && it.k) t = it.k;
      if (it.fold) t += '▸';
      if (wideOf(t, z) > max) z = Math.max(18, max / String(t).length / CH);
      const w = wideOf(t, z);
      const c = it.dis ? 'd' : it.kind === 'menu' ? 'w' : it.on !== undefined ? (it.on ? 'g' : 'n') : it.cur ? 'a' : it.link ? 'l' : it.c || 'w';
      const sz = 19;
      let s = it.s !== undefined ? String(it.s) : '';
      if (s && wideOf(s, sz) > (tb ? max : room0)) s = '';
      const y = tb ? (sd === 't' ? 36 + q : H - 34 - q) : p.y, x = tb ? at : sd === 'l' ? x0 + q : W - x0 - q;
      const a = tb ? 'middle' : sd === 'l' ? 'start' : 'end';
      const ty = s ? y - 3 : y + 9, bw = Math.max(w, s ? wideOf(s, sz) : 0), bx = tb ? x - bw / 2 : sd === 'l' ? x : x - bw;
      const edge = tb ? x - w / 2 : sd === 'l' ? x : x - w;   // the left end of the word itself
      let g = over ? box(bx - 6, ty - z * 0.9 - 2, bw + 12, (s ? 48 : z + 8) + 2, 'plate') : '';
      if (it.kind === 'menu') g += box((tb ? edge : bx) - 7, ty - z * 0.82, w + 14, z + 4, 's-w', 'stroke-width="2"');
      if (it.cur) g += box(edge - 7, ty - z * 0.82, w + 14, z + 4, 's-a', 'stroke-width="2"');
      if (it.on !== undefined) g += box(edge, ty + 6, w, 5, it.on ? 'f-g' : 'dimbar');
      g += tt(x, ty, t, c, a, z);
      if (s) g += tt(x, ty + (it.on !== undefined ? 31 : 25), s, it.kind === 'menu' ? 'a' : it.sc || 'n', a, sz);
      // A short line ties a side label to its button.
      if (!tb) g += `<path d="M${sd === 'l' ? 0 : W} ${at}L${sd === 'l' ? (it.orbs ? 12 : x0 - 10 + q) : W + 10 - x0 - q} ${ty - 8}" class="${q ? 'tie2' : 'tie'}" ${q ? 'stroke-width="3"' : ''}/>`;
      if (it.orbs) g += this.orbs(it.orbs, 24, y, 15);
      if (it.sw) g += `<rect x="${tb ? x - 20 : sd === 'l' ? x + w + 8 : x - w - 34}" y="${tb ? ty + 7 : ty - 21}" width="${tb ? 40 : 26}" height="${tb ? 12 : 26}" fill="${D.esc(it.sw)}" class="swatch"/>`;
      if (it.hold) g = box(bx - 6, ty - z * 0.9 - 2, bw + 12, (s ? 48 : z + 8) + 2, 'fill', `style="--hold:${it.ms || HOLD}ms"`) + g;
      const bx0 = tb ? at - pitch / 2 : sd === 'l' ? 0 : W - q - Math.max(bw + 30, 60);
      return `<g data-k="${p.k}">${box(bx0, tb ? (sd === 't' ? 0 : H - 70 - q) : y - 30, tb ? pitch : q + Math.max(bw + 30, 60), tb ? 70 + q : 60, 'blank')}${g}</g>`;
    }
    // Words at the sides are stacked, one letter above the next, so they leave more width for the
    // picture. A side uses one text size. It falls back to flat labels when the buttons are too close
    // together for stacked words.
    stackSide(ps, sd) {
      const words = ps.filter(p => !p.it.off && !p.it.card && p.it.line === undefined), pitch = this.pitch(sd);
      const set = (z, short) => {
        words.forEach(p => {
          const { it } = p, name = it.k && short && tallH(it.t, z) > pitch - 24 ? it.k : it.t, sub = it.s === undefined ? '' : String(it.s);
          p.name = name; p.flat = flat(name); p.z = z; p.sz = 18;
          p.half = p.flat ? (sub ? 30 : 20)
            : (Math.max(it.orbs ? 66 : 0, tallH(name + (it.fold ? 'x' : ''), z), sub ? tallH(sub, p.sz) : 0) + 24) / 2;
        });
        ps.forEach(p => { if (p.half === undefined && !p.it.card) p.half = 15; });
        this.settle(ps, sd);
        const half = p => p.it.card ? this.high[sd] / 2 : p.half;
        return ps.every((p, i) => p.y - half(p) >= this.edge[0] - 1 && p.y + half(p) <= this.edge[1] + 1 &&
          (!i || p.y - ps[i - 1].y >= half(p) + half(ps[i - 1]) - 1) &&
          Math.abs(p.y - p.at) <= Math.max(16, Math.min(half(p) + 10, pitch * 0.4)));
      };
      if (!words.length) return false;
      for (const [from, to, short] of [[27, 22, false], [27, 18, true], [21, 18, false]])
        for (let z = from; z >= to; z--) if (set(z, short)) return true;
      this.unstack(ps);
      return null;
    }
    unstack(ps) { ps.forEach(p => { delete p.half; delete p.flat; delete p.z; delete p.name; }); }
    // The saved views as a column of dots. A saved one is solid, a free place is small, and the hollow
    // one at the bottom is the view that isn't saved. The one on the screen is green.
    orbs({ n, at, prev }, x, y, step) {
      let g = '';
      for (let i = 0; i < PINS; i++)
        g += `<circle cx="${x}" cy="${y + (i - 1.5) * step}" r="${i < n ? (i === at ? 6.5 : 5) : 2}" class="${i === at ? 'f-g' : i < n ? 'f-n' : 'dimbar'}"/>`;
      return g + `<circle cx="${x}" cy="${y + 1.5 * step}" r="5" class="${at < 0 ? 's-g' : prev ? 's-n' : 's-d'}" stroke-width="${at < 0 ? 4 : 2}"/>`;
    }
    tall(p, sd, over) {
      const { it, y, z, name, half } = p, l = sd === 'l', off = it.orbs ? 14 : 0, W = this.W, X = v => l ? v : W - v;
      const sub = it.s === undefined ? '' : String(it.s), wide = sub ? 58 : 38;
      const c = it.dis ? 'd' : it.on !== undefined ? (it.on ? 'g' : 'n') : it.cur ? 'a' : it.link ? 'l' : it.c || 'w';
      const word = name + (it.fold ? '▸' : ''), h = tallH(word, z), at = (a, b) => l ? a : W - a - b;
      let g = over ? box(at(9, wide - 8 + off), y - half + 6, wide - 8 + off, half * 2 - 12, 'plate') : '';
      if (it.cur) g += box(at(15, 22), y - h / 2 - 4, 22, h + 8, 's-a', 'stroke-width="2"');
      if (it.on !== undefined) g += box(at(10, 5), y - h / 2, 5, h, it.on ? 'f-g' : 'dimbar');
      if (it.hold) g = box(at(9, wide - 8 + off), y - half + 6, wide - 8 + off, half * 2 - 12, 'fill', `style="--hold:${it.ms || HOLD}ms"`) + g;
      if (it.orbs) g += this.orbs(it.orbs, 17, y, 19);
      g += upright(X(26 + off), y, word, c, z) + (sub ? upright(X(47), y, sub, it.sc || 'n', p.sz) : '');
      const to = Math.max(y - half + 8, Math.min(y + half - 8, p.at));
      return `<g data-k="${p.k}">${box(at(0, wide + 10 + off), y - half, wide + 10 + off, half * 2, 'blank')}${g}<path d="M${X(0)} ${p.at}L${X(8)} ${to.toFixed(1)}" class="tie"/></g>`;
    }
    // Keeps side labels inside the page and off each other. Near the seam, a label can sit a little away
    // from its button.
    settle(ps, sd) {
      const half = p => p.it.card ? this.high[sd] / 2 : p.half ?? (p.it.s || p.it.orbs ? 30 : 20);
      ps.forEach((p, i) => { p.y = Math.max(this.clamp(p.at, half(p)), i ? ps[i - 1].y + half(ps[i - 1]) + half(p) : 0); });
      for (let i = ps.length - 1; i >= 0; i--) {
        const n = ps[i + 1];
        ps[i].y = Math.min(this.clamp(ps[i].y, half(ps[i])), n ? n.y - half(n) - half(ps[i]) : 1e4);
      }
    }
    clamp(y, half) { const [a, b] = this.edge; return Math.max(a + half, Math.min(b - half, y)); }

    // ── Contacts ──────────────────────────────────────────────────────────────────────────
    // Joins each contact's button to its dot, and swaps pairs until the lines are short and don't cross.
    wire(on, R, dots) {
      const ps = Object.entries(on).flatMap(([sd, l]) => l.filter(p => p.it.line !== undefined || p.it.free).map(p => ({ p, sd,
        x: sd === 'l' ? R.x : sd === 'r' ? R.x + R.w : p.at, y: 'lr'.includes(sd) ? p.y : sd === 't' ? R.y : R.y + R.h })));
      const its = ps.map(q => q.p.it);
      const len = (q, it) => it.free ? 0 : Math.hypot(q.x - dots[it.line][0], q.y - dots[it.line][1]);
      // Passing over another contact counts as extra length, and crossing another line as a lot more.
      const over = (q, it) => {
        if (it.free) return 0;
        const [u, v] = dots[it.line], L = len(q, it) || 1;
        return its.filter(o => {
          if (o === it || o.free) return false;
          const [a, b] = dots[o.line], t = ((a - q.x) * (u - q.x) + (b - q.y) * (v - q.y)) / L / L;
          return t > 0 && t < 1 && Math.hypot(a - q.x - t * (u - q.x), b - q.y - t * (v - q.y)) < 22;
        }).length;
      };
      const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      const cross = (i, j) => {
        if (its[i].free || its[j].free) return false;
        const a = [ps[i].x, ps[i].y], b = dots[its[i].line], c = [ps[j].x, ps[j].y], d = dots[its[j].line];
        return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
      };
      const cost = () => ps.reduce((n, q, i) => n + len(q, its[i]) + 150 * over(q, its[i]) +
        ps.reduce((m, _, j) => m + (j > i && cross(i, j) ? 2000 : 0), 0), 0);
      // A contact keeps its button until what the page shows changes (`deal`), or, on a `nearest` page,
      // until another button is clearly closer.
      const fixed = ps.map(() => false);
      const sig = (this.def.deal ? this.def.deal(this.s, this) : '') + '|' + ps.map(q => q.p.k).join();
      const now = this.shell.now();
      if (!this.dealt || this.dealt.sig !== sig) { this.dealt = { sig, at: {}, t: now }; this.late = {}; }
      [...its].forEach(it => {
        const k = this.dealt.at[it.line];
        if (it.free || k === undefined) return;
        const j = ps.findIndex(q => q.p.k === k), at = its.indexOf(it);
        if (j >= 0) [its[at], its[j]] = [its[j], its[at]];
      });
      its.forEach((it, i) => { fixed[i] = !it.free && this.dealt.at[it.line] === ps[i].p.k; });
      // The shortest pairing has no crossings. After that, only swaps that avoid other contacts without
      // causing a crossing are kept.
      const improve = (score, least) => {
        let best = score();
        for (let more = true; more;) {
          more = false;
          for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
            if (fixed[i] || fixed[j] || (its[i].free && its[j].free)) continue;
            [its[i], its[j]] = [its[j], its[i]];
            const c = score();
            if (c < best - least) { best = c; more = true; } else [its[i], its[j]] = [its[j], its[i]];
          }
        }
      };
      if (fixed.some((f, i) => !f && !its[i].free)) { improve(() => ps.reduce((n, q, i) => n + len(q, its[i]), 0), 0.01); improve(cost, 0.01); }
      if (this.def.nearest && now - this.dealt.t >= REDEAL) {
        this.dealt.t = now;
        const had = [...its];
        fixed.fill(false);
        improve(cost, CLOSER);
        had.forEach((it, i) => { if (it !== its[i] && !it.free) this.late[ps[i].p.k] = { it, until: now + LATE }; });
      }
      this.dealt.at = Object.fromEntries(its.flatMap((it, i) => it.free ? [] : [[it.line, ps[i].p.k]]));
      this.wires = [];
      return ps.map((q, i) => {
        const it = its[i];
        q.p.it = it;
        this.K[q.p.k] = it;
        if (it.free) return '';
        const [ox, oy] = (this.def.shake && this.def.shake(this.s, it.line, dots[it.line], R, this)) || [0, 0];
        const u = dots[it.line][0] + ox, v = dots[it.line][1] + oy, L = Math.max(1, Math.hypot(q.x - u, q.y - v));
        const gap = it.gap || (it.cur ? 25 : 16), e = [u - (u - q.x) * gap / L, v - (v - q.y) * gap / L];
        const from = q.sd === 'l' ? [0, q.y] : q.sd === 'r' ? [this.W, q.y] : [q.x, q.sd === 't' ? 0 : this.H];
        this.wires.push([q.x, q.y, ...e]);
        if (it.off) return '';
        const pt = a => a.map(n => n.toFixed(1)).join(' ');
        return `<path d="M${pt(from)}L${pt([q.x, q.y])}L${pt(e)}" class="wire s-${it.cur ? it.lc || 'a' : it.c || 'n'}${it.cur ? ' on' : ''}${it.fx ? ' ' + it.fx.c : ''}" ${it.fx ? it.fx.more : ''}/>` +
          `<circle cx="${u.toFixed(1)}" cy="${v.toFixed(1)}" r="26" class="blank" data-k="${q.p.k}"/>`;
      }).join('');
    }
    // The numbers by button, for the ones with a line. A number belongs to the button, not to the contact:
    // it's always in the same place on the frame.
    numbers(on) {
      const ks = 'lrtb'.split('').flatMap(sd => (on[sd] || []).filter(p => p.it.line !== undefined || p.it.free).map(p => p.k));
      return Object.fromEntries(ks.map((k, i) => [k, i + 1]).filter(([k]) => this.K[k].line !== undefined && !this.K[k].off));
    }
    // A number in a box, so it can't be read as part of a name such as 256 Tunguska.
    // At the button and at the name it has the color of the contact.
    // x is the left edge of the box, and y the baseline of the number.
    badge(x, y, no, z, c) { const w = this.badgeW(no, z); return box(x, y - z * 0.84, w, z * 1.02, 'num s-' + c) + tt(x + w / 2, y, no, 'num ' + c, 'middle', z); }
    badgeW(no, z) { return wideOf(String(no), z) + 8; }
    // Puts each name beside its dot, in the spot that best avoids the lines, the other dots, and the
    // other names. o: { z text size, in rectangle, avoid rectangles, list [{ id, no, t, c, on, sub, ... }] }.
    names(o, dots) {
      if (!o || !o.list.length) return '';
      const { z, list, avoid = [] } = o, big = z * BIG, sz = z * 0.8, B = o.in, all = Object.values(o.dots || dots);
      const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
      // Each line as points along it, with the box around them: most names are nowhere near most lines, and
      // this runs for every spot of every name on every redraw.
      const segs = (this.wires || []).map(([x, y, u, v]) => ({ x0: Math.min(x, u), x1: Math.max(x, u), y0: Math.min(y, v), y1: Math.max(y, v), pts: Array.from({ length: 31 }, (_, i) => [x + (u - x) * i / 30, y + (v - y) * i / 30]) }));
      const DIRS = [[1, 0], [-1, 0], [1, -0.8], [1, 0.8], [-1, -0.8], [-1, 0.8], [0, -1], [0, 1]];
      // The number's box and the gap after it, and how much taller it makes the first line.
      const lead = n => n.no ? this.badgeW(n.no, big) + (n.t ? 6 : 0) : 0, more = n => n.no ? big * 1.02 - z : 0;
      const wide = n => lead(n) + (n.t || '').length * z * CH;
      const spots = list.map(n => {
        const [x, y] = dots[n.id], out = [];
        const own0 = dots[n.id];
        const w = Math.max(wide(n), (n.sub || '').length * sz * CH, n.under ? n.under.w(z) : 0) + 4;
        const h = z + more(n) + (n.sub ? sz + 2 : 0) + (n.under ? n.under.h(z) : 0);
        [n.gap || (n.on ? 27 : 17), 40, 62, 88, 120].forEach((g, ring) => DIRS.forEach(([a, b], i) => {
          const k = b && a ? 0.75 : 1;
          const q = [a ? x + a * g * k - (a < 0 ? w : 0) : x - w / 2, b ? (b < 0 ? y + b * g * k - h : y + b * g * k) : y - h / 2, w, h];
          // A name stays on its side of the dot while that still works.
          const kept = this.spot && this.spot[n.id] === ring * 8 + i ? 400 : 0;
          let c = i * 3 + ring * 45, close = false;
          if (q[0] < B.x || q[0] + w > B.x + B.w || q[1] < B.y || q[1] + h > B.y + B.h) c += 5000;
          // It must be nearer to its own dot than to any other, or it would seem to belong to that one.
          const near = d => { const dx = Math.max(q[0] - d[0], 0, d[0] - q[0] - w), dy = Math.max(q[1] - d[1], 0, d[1] - q[1] - h); return Math.sqrt(dx * dx + dy * dy); }, own = near(own0);
          all.forEach(d => {
            if (hit(q, [d[0] - 13, d[1] - 13, 26, 26])) c += 3000;
            if (d !== own0 && near(d) < own + 3) close = true;
          });
          if (close) c += 1200;
          avoid.forEach(r => { if (hit(q, r)) c += 700; });
          segs.forEach(p => { if (p.x1 > q[0] - 2 && p.x0 < q[0] + w + 2 && p.y1 > q[1] && p.y0 < q[1] + h && p.pts.some(([u, v]) => u > q[0] - 2 && u < q[0] + w + 2 && v > q[1] && v < q[1] + h)) c += 130; });
          out.push({ q, c, a, i: ring * 8 + i, k: c - kept });
        }));
        return out;
      });
      const pick = spots.map(l => l.reduce((m, s) => s.k < m.k ? s : m));
      for (let pass = 0; pass < 5; pass++) spots.forEach((l, i) => {
        const cost = s => s.k + pick.reduce((n, p, j) => n + (j !== i && hit(s.q, p.q) ? 3500 : 0), 0);
        pick[i] = l.reduce((m, s) => cost(s) < cost(m) ? s : m);
      });
      // A name that must stay (`keep`) may sit near another dot, and a threat's may even cover one, but
      // never another name.
      const wrong = pick.map((p, i) => p.c >= (list[i].keep > 1 ? 5000 : list[i].keep ? 2900 : 1200) || pick.some((s, j) => j !== i && hit(p.q, s.q)));
      if (wrong.some(Boolean)) {
        // Too crowded: symbols that say nothing is happening go first, then the second lines, then size.
        if (list.some(n => n.under && n.under.quiet)) return this.names(Object.assign({}, o, { list: list.map(n => n.under && n.under.quiet ? Object.assign({}, n, { under: null }) : n) }), dots);
        if (list.some(n => n.sub)) return this.names(Object.assign({}, o, { list: list.map(n => Object.assign({}, n, { sub: '' })) }), dots);
        if (z > 17) return this.names(Object.assign({}, o, { z: z - 2 }), dots);
        // Names that still don't fit are left out, and the ones with the highest `keep` stay the longest.
        const worst = list.map((n, i) => ({ n, w: wrong[i], k: n.keep || 0, c: pick[i].c })).sort((a, b) => b.w - a.w || a.k - b.k || b.c - a.c)[0].n;
        // The number of its button outlasts the name.
        if (worst.no && worst.t) return this.names(Object.assign({}, o, { list: list.map(n => n === worst ? Object.assign({}, n, { t: '', under: null, keep: 2 }) : n) }), dots);
        return this.names(Object.assign({}, o, { list: list.filter(n => n !== worst) }), dots);
      }
      this.spot = Object.fromEntries(pick.map((p, i) => [list[i].id, p.i]));
      return `<g class="names">${list.map((n, i) => {
        const { q, a } = pick[i], x = a > 0 ? q[0] : a < 0 ? q[0] + q[2] : q[0] + q[2] / 2, an = a > 0 ? 'start' : a < 0 ? 'end' : 'middle';
        const all = wide(n), l = a > 0 ? x : a < 0 ? x - all : x - all / 2, top = q[1] + more(n), Y = q[1] + more(n) / 2 + z * 0.82;
        const name = n.no ? this.badge(l, q[1] + big * 0.84, n.no, big, n.c || 'w') + (n.t ? tt(l + lead(n), Y, n.t, n.c, 'start', z) : '') : tt(x, Y, n.t, n.c, an, z);
        return (n.by ? `<g transform="translate(${n.by.map(v => v.toFixed(1)).join(' ')})">` : '') +
          (n.o < 1 ? `<g opacity="${n.o.toFixed(2)}">${name}</g>` : name) +
          (n.sub ? tt(x, top + z + 2 + sz * 0.82, n.sub, n.sc || 'n', an, sz) : '') +
          (n.under ? n.under.draw(a > 0 ? x : a < 0 ? x - n.under.w(z) : x - n.under.w(z) / 2, top + z, z) : '') + (n.by ? '</g>' : '');
      }).join('')}</g>`;
    }
    // The end of a line at the edge of the glass, which can also be pressed.
    stub(p, sd) {
      if (p.it.off) return '';
      const c = p.it.cur ? p.it.lc || 'a' : p.it.c || 'n', y = p.y, { W, H } = this;
      const [x0, y0, w, h, bx, by, bw, bh] = sd === 'l' ? [0, y - 13, 7, 26, 0, y - 30, 80, 60] : sd === 'r' ? [W - 7, y - 13, 7, 26, W - 80, y - 30, 80, 60]
        : sd === 't' ? [p.at - 13, 0, 26, 7, p.at - 30, 0, 60, 60] : [p.at - 13, H - 7, 26, 7, p.at - 30, H - 60, 60, 60];
      // The number sits clear of the line, which starts at the middle of the mark. It's above it, or below
      // it where the page has its title.
      const no = this.nums[p.k], z = 32, nw = no ? this.badgeW(no, z) : 0;
      const v = y < this.R.y + 66 ? y + 33 : y - 11, at = sd === 'l' ? [10, v] : sd === 'r' ? [W - 10 - nw, v] : [p.at + 8, sd === 't' ? 38 : H - 13];
      return `<g data-k="${p.k}">${box(bx, by, bw, bh, 'blank')}${box(x0, y0, w, h, 'f-' + c)}${no ? `<g class="names">${this.badge(...at, no, z, this.numColor[p.k] || 'w')}</g>` : ''}</g>`;
    }

    // ── Drawing ───────────────────────────────────────────────────────────────────────────
    draw() {
      const { win } = this, menu = win && win[0].menu ? win[0] : this.root, over = !!win && !this.menu;
      this.inset = 0; this.layer = ''; this.under = over;
      // Under a window is what it was opened from: the menu, or the page.
      if (menu) { this.win = [menu]; this.R = this.images = null; this.pic = this.drawMenu(menu); this.win = win; if (!over) return; }
      else { this.win = null; this.pic = this.picture(); }
      // The page keeps its place while a window is over it.
      if (win) { const { R } = this; this.win = win; this.layer = this.drawWin(); this.R = R; }
    }
    picture() {
      const on = this.fit(), { size, def, s, W, H, seamY } = this;
      const bare = p => p.it.off || (p.it.line !== undefined && !p.it.card);
      const bleed = def.bleed || (def.bleed100 && size === 100), top = size === 40 ? seamY : 0, bot = size === 60 ? seamY : H;
      const has = sd => !!on[sd] && on[sd].some(p => !bare(p)), cards = sd => !!on[sd] && on[sd].some(p => p.it.card);
      this.band = { t: has('t') ? (cards('t') ? 124 : 70) : 0, b: has('b') ? (cards('b') ? 124 : 70) : 0 };
      // Cards along the top or bottom reach into the corners, so labels at the sides stay clear of them.
      this.edge = [top + (cards('t') ? this.band.t : 0) + (size === 40 ? 6 : 0), size === 60 ? seamY - 4 : H - (cards('b') ? this.band.b : 0)];
      // The corners hold the rockers' names.
      if (this.fitN.rk) {
        if (size !== 40) this.edge[0] = Math.max(this.edge[0], 32);
        if (size !== 60) this.edge[1] = Math.min(this.edge[1], H - 32);
      }
      if (def.edge && size === 100) this.edge = def.edge.map(v => v * H);
      this.high = {}; this.stacked = {};
      for (const sd of 'lr') if (on[sd]) {
        this.high[sd] = Math.min(this.pitch(sd), 118, (this.edge[1] - this.edge[0]) / Math.max(1, on[sd].length));
        this.stacked[sd] = this.stackSide(on[sd], sd);
      }
      // Both sides look the same, so if one has no room for stacked words, neither uses them.
      const both = !Object.values(this.stacked).includes(null);
      for (const sd of 'lr') if (on[sd] && !(both && this.stacked[sd])) { this.stacked[sd] = false; this.unstack(on[sd]); this.settle(on[sd], sd); }
      const width = sd => {
        if (!has(sd)) return 0;
        if (cards(sd)) return on[sd].find(p => p.it.card).it.colW || 210;
        const shown = on[sd].filter(p => !bare(p));
        if (this.stacked[sd]) return Math.max(...shown.map(p => p.flat ? 14 + Math.max(glyphs(p.name).length * p.z, p.it.s ? glyphs(p.it.s).length * 19 : 0) * CH : p.it.s ? 58 : p.it.orbs ? 52 : 38));
        return Math.max(...shown.map(({ it }) => Math.max(wideOf(it.t, 27) + (it.fold ? 15 : 0), it.s ? wideOf(it.s, 19) : 0) + (it.orbs ? 16 : 0))) + 34;
      };
      this.col = { l: width('l'), r: width('r') };
      const m = 10;
      // A picture under the labels takes the page's whole share of the glass. One that has text of its
      // own along the bottom edge ('top') stops above the bottom labels.
      const R = this.R = bleed ? { x: 0, y: top, w: W, h: bot - top - (bleed === 'top' ? this.band.b : 0) }
        : { x: this.col.l + m, y: top + (this.band.t || m), w: W - this.col.l - this.col.r - 2 * m, h: bot - top - (this.band.t || m) - (this.band.b || m) };
      this.wires = [];
      const dots = def.dots ? def.dots(s, R, this) : null, wires = dots ? this.wire(on, R, dots) : '';
      const tags = dots && def.tags ? def.tags(s, R, this) : null;
      this.nums = def.numbered && tags ? this.numbers(on) : {};
      // The pictures under the drawing, which cougar-frames.js puts there.
      this.images = { map: def.backdrop ? def.backdrop(s, R, this) : null, art: def.art ? def.art(s, R, this) : [] };
      let g = (def.under ? def.under(s, R, this, { x: 0, y: top, w: W, h: bot - top }) : '') + wires;
      if (def.draw) g += `<svg x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" viewBox="${R.x} ${R.y} ${R.w} ${R.h}">${def.draw(s, R, this)}</svg>`;
      if (tags) {
        this.numColor = {};
        tags.list.forEach(n => { const k = this.dealt.at[n.id]; n.no = this.nums[k]; this.numColor[k] = n.c; });
        tags.list = tags.list.filter(n => n.no || n.t);
        g += this.names(tags, dots);
      }
      if (def.over) g += def.over(s, R, this);
      for (const sd in on) on[sd].forEach(p => { g += bare(p) ? this.stub(p, sd) : this.label(p, sd, bleed || def.plates); });
      // Rockers repeat functions that already have buttons, so a frame without them loses nothing.
      this.Rk = {};
      if (this.fitN.rk) {
        const list = (def.rk ? def.rk(s, this) : []).filter(Boolean), at = size === 100 ? ['tl', 'tr'] : size === 60 ? ['tl', 'tr'] : ['bl', 'br'];
        list.slice(0, 2).forEach((r, i) => { this.Rk[at[i]] = r; });
        if (size === 100) this.shell.displayRockers(this.Rk);
        g += this.rockers(this.Rk, 'n');
      }
      return g + this.message(R.y + 24);
    }
    // The rockers' names, in the corners. Each half can also be pressed there.
    rockers(Rk, c) {
      const { W, H } = this;
      return Object.entries(Rk).map(([at, r]) => {
        const l = at[1] === 'l', x = l ? 0 : W - 90, y = at[0] === 't' ? 0 : H - 32;
        return (c === 'w' ? box(l ? 0 : W - 80, 4, 80, 28, 'rkback') : '') + tt(l ? 8 : W - 8, at[0] === 't' ? 24 : H - 10, r.c, c, l ? 'start' : 'end', 18) +
          ['-', '+'].map((h, i) => `<g data-k="${at + h}">${box(x + i * 45, y, 45, 32, 'blank')}</g>`).join('');
      }).join('');
    }
    message(y) {
      if (!this.msg || this.under) return '';
      const z = D.fitSize(this.msg, this.W - 100, 24), w = wideOf(this.msg, z) + 40, x = this.W / 2;
      return box(x - w / 2, y, w, 40, 'f-a') + tt(x, y + 28, this.msg, 'k', 'middle', z);
    }
  }

  const api = { Dash, G, SEAM, SIDES, PINS, HOLD, FIT, MIN_KEYS, MAX_KEYS, keyAt, keysOf, pitchOf, glassOf, cleanFit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarDash = api;
})(typeof self !== 'undefined' ? self : this);
