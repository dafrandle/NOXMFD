// The COUGAR layout's FCR page (cougar-rdr.html): CougarScope over pages/rdr/rdr.js. The crop is the
// B-scope frame (60..460 x 70..510 in rdr.js's geometry) with the ownship caret under it.
CougarScope.init({
  panel: document.querySelector('.rdr-panel'),
  svg: document.querySelector('.rdr-scope'),
  stockVB: { x: 0, y: 0, w: 520, h: 600 },
  crop: function () { return { x: 50, y: 62, w: 420, h: 478 }; },
  left: [
    { ids: ['rdr-mode'], cls: 'big' },
    { ids: ['rdr-range'] },
    { ids: ['rdr-azl', 'rdr-azr'], join: ' / ', cls: 'dim' },
  ],
  right: [
    { ids: ['rdr-lk'] },
    { ids: ['rdr-r1'], cls: 'lock' },
    { ids: ['rdr-r2'], cls: 'lock', split: true },
  ],
});

// Colors as rdr.js draws them: own radar red, a contact from another source purple, the focused lock
// amber.
CougarScopeLink.init({
  draw: 'renderContacts',
  svg: document.querySelector('.rdr-scope'),
  items: function () {
    return plotted.map(function (p) {
      const c = (state.items || []).find(function (i) { return i.id === p.id; }) || {};
      return { id: p.id, x: p.x, y: p.y, t: short(c.n), on: c.tg, c: c.tg && c.id === state.focusedTargetId ? 'a' : c.radar ? 'r' : 'p' };
    });
  },
  more: function () {
    const unit = state.metric ? 1000 : 1852, name = state.metric ? ' KM' : ' NM';
    return { ranges: RANGE_STEPS.map(function (k) { return Math.round(state.range * k / unit); }), unit: name, range: rangeIdx, ready: !!state.present };
  },
  setRange: function (i) { setRangeIdx(i); },
});
