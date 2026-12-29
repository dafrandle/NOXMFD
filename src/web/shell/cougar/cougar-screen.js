// The COUGAR screen (docs/cougar-mfd.md, Pages, split and PIN): the one or two parts of the glass, which
// page each shows, and which part a button belongs to. It gives the toolkit (cougar-dash.js) what a part
// needs to know about the rest of the screen. No DOM: cougar.js passes presses in, and puts svg() on the
// glass.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const V = node ? require('./cougar-views.js') : root.CougarViews;
  if (node) { require('./cougar-menu.js'); require('./cougar-windows.js'); }
  const { Dash, SEAM, keyAt, keysOf, pitchOf, glassOf } = T, { tt, box } = node ? require('./cougar-draw.js') : root.CougarDraw;
  const TWICE = 320;        // ms within which a second press of PIN saves the view
  const CLEAR_HOLD = 800;
  const SAY = 2600;         // ms a message stays

  class Screen {
    // o: { fit, live, pages, dialogues, name(id), status(id), connection(), changed(), arranged(),
    //      opened(dialogue), post(page, message), displayRockers(Rk), later(fn, ms) }
    constructor(o) {
      Object.assign(this, { fit: o.fit, live: o.live, pages: o.pages, dialogues: o.dialogues, on: o });
      this.glass = glassOf(1, 1);   // its size in units, which resize() keeps up to date
      this.states = {};      // what each page remembers while another one is open
      this.kept = {};        // the same for the dialogues
      this.shared = {};
      this.views = new V.Views(id => !!this.pages[id]);
      this.parts = [];
      this.build([]);
    }

    // The window's size, in pixels.
    resize(w, h) { this.glass = glassOf(w, h); }

    // ── What a part asks for ──────────────────────────────────────────────────────────────
    get split() { return this.views.split; }
    nameOf(id) { return this.on.name(id); }
    isDialogue(id) { return !this.pages[id] && !!this.dialogues.P[id]; }
    status(id) { return this.on.status(id); }
    connection() { return this.on.connection(); }
    savedViews() { return { list: this.views.pins, here: this.views.pinAt() }; }
    displayRockers(Rk) { this.on.displayRockers(Rk); }
    opened(id) { this.on.opened(id); }
    // An action for the page inside a part.
    post(d, msg) { this.on.post(d.page, msg); }
    say(d, t) {
      d.msg = t;
      const mine = d.msgId = (d.msgId || 0) + 1;
      this.on.later(() => { if (d.msgId === mine) { d.msg = ''; this.on.changed(); } }, SAY);
    }
    // The button that splits the screen, or gives this part all of it.
    splitItem(d) { return { t: this.split ? 'FULL' : 'SPLIT', go: () => this.toggle(d) }; }
    // One button for the saved views, with a dot for each beside it.
    pinItem() {
      const v = this.views, at = v.pinAt();
      return { t: 'PIN', orbs: { n: v.pins.length, at, prev: at < 0 || v.hasPrev() }, ms: CLEAR_HOLD,
        go: () => this.pinPress(), hold: () => this.tell(v.clear()) };
    }

    // ── The parts ─────────────────────────────────────────────────────────────────────────
    // The open menu of each part stays open when the other part changes.
    get menus() { return this.split || this.parts.length > 1 ? [0, 1].map(i => this.parts[i] && this.parts[i].menu ? this.parts[i].win : null) : [this.parts[0] && this.parts[0].menu ? this.parts[0].win : null, null]; }
    build(menus) {
      const v = this.views, old = this.parts;
      this.parts = v.show.map((page, i) => {
        const size = v.split ? (i ? 40 : 60) : 100;
        const same = old.find(d => d.page === page && d.size === size);
        const d = same || new Dash(this, page, size);
        d.win = menus[i] || null;
        if (!same && d.def.opened) d.def.opened(d);
        return d;
      });
      this.on.arranged();
    }
    index(d) { return Math.max(0, this.parts.indexOf(d)); }
    open(d, id) {
      if (this.isDialogue(id)) { d.openWin(id); return; }
      if (!this.pages[id]) { d.say(this.nameOf(id) + ' IS NOT AVAILABLE'); return; }
      const i = this.index(d), menus = this.menus;
      menus[i] = null;
      this.views.open(i, id);
      this.build(menus);
    }
    // The page this part showed before. Doing it again returns, so it goes back and forth between two pages.
    back(d) {
      const page = this.views.before(this.index(d));
      if (page && this.pages[page]) this.open(d, page); else this.say(d, 'NO PREVIOUS PAGE YET');
    }
    toggle(d) {
      const i = this.index(d), menu = d.menu ? d.win : null, wasSplit = this.split;
      this.views.toggle(i);
      // The part keeps its menu, on whichever side of the split it is now.
      const j = wasSplit ? 0 : this.views.at;
      this.build([0, 1].map(k => k === j ? menu : null));
    }
    swap(d) {
      const menus = this.menus;
      menus[this.index(d)] = null;
      this.views.swap();
      this.build(menus);
    }
    apply(state) { this.stopWait(); this.views.apply(state); this.build([]); }

    // ── PIN ───────────────────────────────────────────────────────────────────────────────
    tell(t) {
      if (t) this.say(this.parts[0], t); else this.build([]);
      this.on.arranged();
    }
    stopWait() { if (this.wait) this.wait.off = true; this.wait = null; }
    // One press moves to the next view, and two save this one. Only a view that isn't saved has to wait
    // for a second press.
    pinPress() {
      if (this.wait) { this.stopWait(); return this.tell(this.views.save()); }
      if (this.views.pinAt() >= 0) return this.tell(this.views.next());
      const wait = this.wait = { off: false };
      this.on.later(() => {
        if (wait.off) return;
        this.wait = null;
        if (this.parts.some(d => d.modal)) return;
        this.tell(this.views.next());
        this.on.changed();
      }, TWICE);
    }

    // ── Buttons ───────────────────────────────────────────────────────────────────────────
    // A window takes the whole frame. Otherwise a split shares it out: the top row and the upper side
    // buttons belong to the upper part.
    owner(k) {
      const w = this.parts.find(d => d.modal);
      if (w || this.parts.length < 2) return w || this.parts[0];
      if ('tb'.includes(k[0])) return this.parts[k[0] === 't' ? 0 : 1];
      return this.parts[keyAt(+k.slice(1), this.fit[k[0]]) < SEAM ? 0 : 1];
    }
    // What a button does now, or null.
    item(k) {
      const d = this.owner(k);
      if (/[-+]$/.test(k)) return d.Rk[k.slice(0, 2)] ? { rocker: true, repeat: d.Rk[k.slice(0, 2)].repeat } : null;
      const it = d.K[k];
      return it && !it.off ? it : null;
    }
    press(k) { this.owner(k).press(k); }
    // Before a press from the frame, whose player can't see that a contact has just changed buttons.
    recall(k) { this.owner(k).recall(k); }
    now() { return Date.now(); }
    hold(k) {
      const d = this.owner(k), it = d.K[k];
      if (it && it.hold) { it.hold(); d.tidy(); }
    }
    // Opens a dialogue from a key instead of a button: over what is open, or on the part with the game's
    // focus. One that is open already goes back to its first level. Returns what it remembers.
    bring(id, part) {
      const d = this.parts.find(x => x.modal) || this.parts[part] || this.parts[0], i = d.win ? d.win.findIndex(w => w.page === id) : -1;
      if (i < 0) d.openWin(id); else { d.win.length = i + 1; d.win[i].s.lv.length = d.win[i].base; }
      return d.win[d.win.length - 1].s;
    }
    // A press on a row of a window, which only the mouse can do when the rows have no buttons.
    row(i) {
      const d = this.parts.find(x => x.modal), r = d && d.rows;
      if (!r) return;
      d.win[d.win.length - 1].s.sel[r.key] = i;
      if (r.v.lines[i] && r.v.lines[i].open) r.v.lines[i].open();
      d.tidy();
    }
    // The buttons that do something, in order: what the game's own cursor steps through (SOI).
    keys(d) {
      const order = { t: 0, l: 1, r: 2, b: 3 };
      return Object.keys(d.K).filter(k => !d.K[k].off).sort((a, b) => order[a[0]] - order[b[0]] || +a.slice(1) - +b.slice(1));
    }

    // ── Drawing ───────────────────────────────────────────────────────────────────────────
    // mark: { key, focus }: the button to point at (the game's cursor, or the wizard), and the part that
    // has the game's focus.
    svg(mark = {}) {
      const modal = this.parts.find(d => d.modal);
      if (modal && !this.dialogueReady(modal)) modal.win = null;
      this.parts.forEach(d => { d.draw(); });
      const w = this.parts.find(d => d.modal), { W, H } = this.glass, seam = H * SEAM;
      let g = this.parts.map(d => d.pic).join('');
      if (this.split) g += `<path d="M0 ${seam}H${W}" class="s-n" stroke-width="3"/>`;
      if (w) g = `<g class="under">${g.replace(/ data-k="[^"]*"/g, '')}</g><rect width="${W}" height="${H}" class="shade${w.win[w.win.length - 1].quick ? ' quick' : ''}"/>${w.layer}`;
      if (mark.focus && this.split) g += `<rect x="2" y="${mark.focus === this.parts[1] ? seam + 2 : 2}" width="${W - 4}" height="${mark.focus === this.parts[1] ? H - seam - 4 : seam - 4}" class="soi-ring"/>`;
      if (mark.key) g += `<rect ${this.keyBox(mark.key)} class="soi-cursor"/>`;
      return g;
    }
    // The frame's buttons by name, where their labels go, while it's being set up (cougar-wizard.js).
    // mark: { key, side }: the button that is asked for, or the side whose labels are being moved.
    sheet({ key, side } = {}) {
      const { W, H } = this.glass, { fit } = this;
      let g = `<rect width="${W}" height="${H}" class="sheet"/>`;
      for (const sd of 'tblr') {
        const tb = sd === 't' || sd === 'b', p = pitchOf(fit, sd, this.glass);
        g += `<g data-side="${sd}">` + keysOf(fit, sd, this.glass).map(({ i, at }) => {
          const c = sd + i === key ? 'a' : key || (side && side !== sd) ? 'n' : 'w', far = sd === 't' || sd === 'l' ? 0 : tb ? H : W, to = far ? far - 26 : 26;
          return box(tb ? at - p / 2 : far && W - 80, tb ? far && H - 70 : at - p / 2, tb ? p : 80, tb ? 70 : p, 'blank') +
            `<path d="${tb ? `M${at} ${far}V${to}` : `M${far} ${at}H${to}`}" class="s-${c}" stroke-width="4"/>` +
            (tb ? tt(at, far ? H - 36 : 54, sd.toUpperCase() + (i + 1), c) : tt(far ? W - 36 : 36, at + 9, sd.toUpperCase() + (i + 1), c, far ? 'end' : 'start'));
        }).join('') + '</g>';
      }
      if (fit.rk) for (const c of ['tl', 'tr', 'bl', 'br']) for (const h of '-+')
        g += tt((c[1] === 'l' ? 24 : W - 70) + (h === '+' ? 46 : 0), c[0] === 't' ? 28 : H - 12, h === '-' ? '−' : '+', c + h === key ? 'a' : key || side ? 'n' : 'w', 'middle', 28);
      return g + (key ? `<rect ${this.keyBox(key)} class="soi-cursor"/>` : '');
    }
    // Where a button is on the glass, as a rectangle's attributes.
    keyBox(k) {
      const box = (x, y, w, h) => `x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"`;
      const rk = /^([tb])([lr])([-+])$/.exec(k), { W, H } = this.glass;
      if (rk) return box((rk[2] === 'l' ? 2 : W - 92) + (rk[3] === '+' ? 45 : 0), rk[1] === 't' ? 2 : H - 42, 45, 40);
      const p = pitchOf(this.fit, k[0], this.glass) - 10, a = keysOf(this.fit, k[0], this.glass)[+k.slice(1)].at - p / 2;
      return k[0] === 't' ? box(a, 2, p, 66) : k[0] === 'b' ? box(a, H - 68, p, 66) : k[0] === 'l' ? box(2, a, 66, p) : box(W - 68, a, 66, p);
    }
    // A dialogue that is gone (an extension that was removed) closes instead of failing.
    dialogueReady(d) { return d.win.every(w => w.quick || w.menu || this.dialogues.P[w.page]); }
  }

  const api = { Screen, TWICE };
  if (node) module.exports = api; else root.CougarScreen = api;
})(typeof self !== 'undefined' ? self : this);
