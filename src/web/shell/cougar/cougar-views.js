// What the COUGAR glass shows, and the views the player saved (docs/cougar-mfd.md, Pages, split and
// PIN): one page, or two with a split between them, the upper one 60% of the glass. Pure, so
// cougar-views.test.js covers it in Node.
//
// It saves in the shape the other layouts use ({splitMode, splitVariant, pages}), so the shared layout
// library and an older profile both read back.
(function (root) {
  const PINS = 3;

  class Views {
    // known(id): whether a page can be opened. `home` is shown where nothing was chosen
    // yet: in a new window, and in a part that was split off. It's the only page both parts can show.
    constructor(known, home) {
      this.known = known;
      this.home = home || 'main';
      this.set(null);
      this.pins = [];
      this.prev = null;
    }
    // `pages` always has two entries. In full view, `at` says which one shows, and the other one comes
    // back when the glass is split again.
    set(v) {
      const was = this.pages && [...this.pages], back = this.back || [null, null];
      this.pages = v ? [...v.pages] : [this.home, this.home];
      this.split = !!(v && v.split);
      this.at = v && v.at === 1 ? 1 : 0;
      this.back = back;
      if (was) was.forEach((p, i) => this.left(i, p));
    }
    // The page each slot showed before, for MENU held down. MAIN isn't one: it's only where pages are picked.
    left(slot, page) { if (page !== this.pages[slot] && page !== this.home) this.back[slot] = page; }
    before(i) { return this.back[this.split ? i : this.at]; }
    get show() { return this.split ? [...this.pages] : [this.pages[this.at]]; }

    // ── Changing it. `i` is the part, 0 the upper (or only) one ───────────────────────────
    open(i, page) {
      const slot = this.split ? i : this.at, was = [...this.pages];
      // Already in the other part: the two trade places.
      if (this.pages[1 - slot] === page && page !== this.home) this.pages[1 - slot] = this.pages[slot];
      this.pages[slot] = page;
      was.forEach((p, n) => this.left(n, p));
    }
    toggle(i) {
      if (this.split) this.at = i;
      this.split = !this.split;
    }
    swap() { this.pages.reverse(); this.back.reverse(); }

    // ── Saved views ───────────────────────────────────────────────────────────────────────
    view() { return { split: this.split, at: this.at, pages: [...this.pages], show: this.show }; }
    find(v) { return this.pins.findIndex(p => p.split === v.split && p.show.join() === v.show.join()); }
    pinAt() { return this.find(this.view()); }
    // The view that isn't saved, which PIN returns to after the last saved one.
    hasPrev() { return !!this.prev && this.find(this.prev) < 0; }
    // These return a message, or '' when the glass changed.
    next() {
      const i = this.pinAt(), n = this.pins.length;
      if (!n) return 'PRESS TWICE TO SAVE THIS VIEW';
      if (i < 0) { this.prev = this.view(); this.set(this.pins[0]); return ''; }
      if (i + 1 < n) { this.set(this.pins[i + 1]); return ''; }
      if (this.hasPrev()) { this.set(this.prev); return ''; }
      if (n > 1) { this.set(this.pins[0]); return ''; }
      return 'THERE IS NO OTHER VIEW YET';
    }
    save() {
      if (this.pinAt() >= 0) return 'THIS VIEW IS SAVED ALREADY';
      if (this.pins.length === PINS) return '3 VIEWS ARE SAVED. CLEAR ONE FIRST';
      this.pins.push(this.view());
      this.prev = null;
      return 'SAVED AS VIEW ' + this.pins.length;
    }
    clear() {
      const i = this.pinAt();
      if (i < 0) return 'THIS VIEW IS NOT SAVED';
      this.pins.splice(i, 1);
      return `VIEW ${i + 1} CLEARED`;
    }

    // ── Saving and loading ────────────────────────────────────────────────────────────────
    static pack(v) { return v.split ? { splitMode: true, splitVariant: 'tw', pages: [...v.show] } : { splitMode: false, pages: [...v.show] }; }
    capture() { return Object.assign(Views.pack(this.view()), { views: this.pins.map(Views.pack) }); }
    // null when nothing in it can be shown. An arrangement from before the 60/40 split keeps its larger
    // page on top ('bw' had it at the bottom). A page this layout doesn't have as a page (one that
    // is a window here) becomes MAIN.
    unpack(a) {
      if (!a || !Array.isArray(a.pages) || !a.pages.length) return null;
      let pages = a.pages.slice(0, 2).map(String);
      if (a.splitMode && a.splitVariant === 'bw') pages.reverse();
      if (!pages.some(p => this.known(p))) return null;
      pages = pages.map(p => this.known(p) ? p : this.home);
      if (!a.splitMode) return { split: false, at: 0, pages: [pages[0], this.home], show: [pages[0]] };
      if (pages.length < 2 || pages[0] === pages[1]) pages[1] = this.home;
      return { split: true, at: 0, pages, show: [...pages] };
    }
    apply(state) {
      this.set(this.unpack(state));
      this.back = [null, null];
      // Before there were three saved views there was one pin.
      const saved = state && Array.isArray(state.views) ? state.views : state && state.pinnedLayout ? [state.pinnedLayout] : [];
      this.pins = [];
      saved.map(a => this.unpack(a)).filter(Boolean).forEach(v => { if (this.pins.length < PINS && this.find(v) < 0) this.pins.push(v); });
      this.prev = null;
    }
  }

  const api = { Views, PINS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarViews = api;
})(typeof self !== 'undefined' ? self : this);
