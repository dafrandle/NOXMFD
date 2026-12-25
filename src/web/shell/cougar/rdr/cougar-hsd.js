// The COUGAR layout's HSD page (cougar-hsd.html): CougarScope over pages/hsd/hsd.js. The crop follows
// hsd.js's mode: CEN centres the rings (radius 220 about 300,300), DEP puts ownship low (500) under
// rings that run the viewBox's full width.
// Two closer ranges than hsd.js has. Its functions read the lists by index, so the new steps go in front,
// and the index moves up with them. What it saves and tells the game stays in its own steps: the HSD in the
// game's cockpit and the other layouts' HSD show their closest range while this one is closer still.
(function () {
  const MORE = { cen: [2, 5], dep: [3, 7.5] }, N = MORE.cen.length, KEY = 'noxmfd.cougar.hsd.closer';
  CEN_RANGE_NM.unshift.apply(CEN_RANGE_NM, MORE.cen);
  DEP_RANGE_NM.unshift.apply(DEP_RANGE_NM, MORE.dep);
  rangeIdx += N;
  // How many steps closer than hsd.js's closest one.
  let closer = 0;
  try { closer = Math.max(0, Math.min(N, +sessionStorage.getItem(KEY) || 0)); } catch (_) {}
  if (rangeIdx === N) rangeIdx -= closer;
  const stock = saveRange;
  saveRange = function () {
    const at = rangeIdx;
    try { sessionStorage.setItem(KEY, String(Math.max(0, N - at))); } catch (_) {}
    rangeIdx = Math.max(0, at - N);
    try { stock(); } finally { rangeIdx = at; }
  };
  render();
})();

CougarScope.init({
  panel: document.querySelector('.hsd-panel'),
  svg: document.querySelector('.hsd-scope'),
  stockVB: { x: 0, y: 0, w: 600, h: 600 },
  crop: function () {
    return mode === 'dep' ? { x: 0, y: 70, w: 600, h: 530 } : { x: 70, y: 70, w: 460, h: 460 };
  },
  left: [
    { ids: ['hsd-range'], cls: 'big' },
    { ids: ['hsd-r1'], cls: 'lock' },
    { ids: ['hsd-r2'], cls: 'lock', split: true },
  ],
  right: [
    { ids: ['hsd-link'] },
    { ids: ['hsd-locks'] },
  ],
  // hsd.js's cursor clamp is its whole viewBox, so it follows the crop too.
  ownsScopeRect: true,
});

CougarScopeLink.init({
  draw: 'renderContacts',
  svg: document.querySelector('.hsd-scope'),
  items: function () {
    return plotted.map(function (p) {
      const c = (state.items || []).find(function (i) { return i.id === p.id; }) || {};
      return { id: p.id, x: p.x, y: p.y, t: String(c.n || '').toUpperCase(), on: c.tg, c: c.tg && c.id === state.focusedTargetId ? 'a' : c.rd ? 'r' : 'p' };
    });
  },
  more: function () {
    return { ranges: RANGE_NM.map(function (n) { return state.metric ? Math.round(n * 1.852) : n; }), unit: state.metric ? ' KM' : ' NM', range: rangeIdx, mode: mode === 'dep' ? 'DEP' : 'CEN', ready: true };
  },
  setRange: function (i) { setRangeIdx(i); },
});
