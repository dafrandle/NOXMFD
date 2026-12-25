// Tells the COUGAR shell where each contact is on a scope page (cougar-rdr.html, cougar-hsd.html,
// cougar-rwr.html), so it can join the contact to its button with a line and put the name beside it.
// The stock page scripts run unchanged. They're classic scripts, so a drawing function they call by name
// is a global: init replaces it with one that draws and then reports.
//
//   page -> shell   { type: 'cougar-scope', items: [{ id, t name, x, y, c color, on locked }], ...more() }
//                   x and y are shares of the page's width and height.
//   shell -> page   { action: 'cougar-range', index }   where the page has ranges
(function (root) {
  // cfg: { draw: the function's name, svg, items() -> [{ id, t, x, y (viewBox units), c, on }], more(),
  //        setRange(i) }
  function init(cfg) {
    const stock = root[cfg.draw];
    let sent = '';

    function report() {
      const m = cfg.svg.getScreenCTM(), W = root.innerWidth, H = root.innerHeight;
      if (!m || !W || !H) return;
      const items = cfg.items().map(function (i) {
        return { id: i.id, t: i.t, c: i.c, on: !!i.on, x: +((m.a * i.x + m.e) / W).toFixed(4), y: +((m.d * i.y + m.f) / H).toFixed(4) };
      // HSD's DEP reaches past the page's edges. A contact nobody can see there gets no button.
      }).filter(function (i) { return i.x >= 0 && i.x <= 1 && i.y >= 0 && i.y <= 1; });
      const msg = Object.assign({ mfd: true, type: 'cougar-scope', items: items }, cfg.more ? cfg.more() : {});
      const text = JSON.stringify(msg);
      if (text === sent) return;
      sent = text;
      if (root.parent !== root) root.parent.postMessage(msg, '*');
    }

    root[cfg.draw] = function () { stock.apply(this, arguments); report(); };
    root.addEventListener('message', function (e) {
      const m = e.data;
      if (!m || m.mfd !== true) return;
      if (m.action === 'cougar-range' && cfg.setRange) cfg.setRange(m.index);
      // A range, a mode or a resize moves contacts without new data.
      if (m.action) setTimeout(report, 0);
      if (m.action === 'cougar-scope-request') { sent = ''; report(); }
    });
    root.addEventListener('resize', function () { setTimeout(report, 0); });
    if (typeof ResizeObserver === 'function') new ResizeObserver(function () { setTimeout(report, 0); }).observe(cfg.svg);
    report();
  }

  root.CougarScopeLink = { init: init };
})(typeof self !== 'undefined' ? self : this);
