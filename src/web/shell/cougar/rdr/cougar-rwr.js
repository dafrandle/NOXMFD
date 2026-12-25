// The COUGAR layout's RWR page (cougar-rwr.html): reports each emitter's place on the scope, with the
// geometry of rwr.js (center 500,500 and radius 460 in its viewBox).
CougarScopeLink.init({
  draw: 'renderRwr',
  svg: document.querySelector('.rwr-scope'),
  items: function () {
    return (rwrItems || []).filter(function (c) { return c.id; }).map(function (c) {
      const a = c.az * Math.PI / 180, d = Math.max(0, Math.min(1, c.d));
      return { id: c.id, x: 500 + Math.sin(a) * d * 460, y: 500 - Math.cos(a) * d * 460, t: rwrShort(c.n), on: c.tg, c: ['n', 'y', 'r'][c.tr] || 'n' };
    });
  },
});
