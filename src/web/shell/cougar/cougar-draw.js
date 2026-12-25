// Drawing helpers for the COUGAR glass (docs/cougar-mfd.md, The glass). Everything on the glass is SVG
// text built as a string, in units of a thousandth of the window's shorter side (cougar-dash.js glassOf). Pure, so
// cougar-screen.test.js can lay pages out in Node.
//
// Every helper that takes text escapes it: names come from other players and from mods.
(function (root) {
  const CH = 0.55;   // width of one letter of the font, as a share of its size

  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n1 = v => +(+v).toFixed(1);

  // Text, a box and a line. `c` is a color class: w white, g green, a amber, r red, y yellow, h orange,
  // n gray, d dim, l link, c cyan, f friendly, p purple, m magenta, k black (cougar.css).
  const tt = (x, y, t, c = 'w', a = 'middle', z = 26) =>
    `<text x="${n1(x)}" y="${n1(y)}" class="${c}" text-anchor="${a}" font-size="${n1(z)}">${esc(t)}</text>`;
  const box = (x, y, w, h, c = 'track', more = '') =>
    `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(Math.max(0, h))}" class="${c}" ${more}/>`;
  const line = (x, y, u, v, c = 's-n', w = 2, more = '') =>
    `<path d="M${n1(x)} ${n1(y)}L${n1(u)} ${n1(v)}" class="${c}" stroke-width="${w}" ${more}/>`;

  // A point at bearing `deg` (0 = up, clockwise) and distance r.
  const pol = (cx, cy, r, deg) => [n1(cx + r * Math.sin(deg * Math.PI / 180)), n1(cy - r * Math.cos(deg * Math.PI / 180))];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  const wideOf = (t, z) => String(t ?? '').length * z * CH;
  // The size at which `t` fits a width, at most `z`.
  const fitSize = (t, w, z) => Math.min(z, w / Math.max(1, String(t ?? '').length) / CH);

  // Stacked text, one letter above the next: how tall it is, and the text itself centered on a point.
  const glyphs = t => Array.from(String(t));
  const stepOf = (g, z) => z * (g === ' ' ? 0.4 : 0.88);
  const tallH = (t, z) => glyphs(t).reduce((h, g) => h + stepOf(g, z), 0);
  // Numbers, and short labels such as A/A or R+, read better flat.
  const flat = t => glyphs(t).length < 4 && !/^[A-Z]+$/.test(t);
  function upright(x, y, t, c, z) {
    let v = y - tallH(t, z) / 2;
    const gs = glyphs(t);
    const ys = gs.map(g => { const h = stepOf(g, z); v += h; return (v - h / 2 + z * 0.32).toFixed(1); });
    return `<text x="${gs.map(() => x).join(' ')}" y="${ys.join(' ')}" class="${c}" text-anchor="middle" font-size="${z}">${esc(t)}</text>`;
  }

  // Text broken into lines that fit a width.
  function wrapAt(t, z, w) {
    const out = [''];
    String(t ?? '').split(/\s+/).forEach(word => {
      const last = out[out.length - 1], next = last ? last + ' ' + word : word;
      if (wideOf(next, z) > w && last) out.push(word); else out[out.length - 1] = next;
    });
    return out;
  }

  const api = { CH, esc, tt, box, line, pol, lim, wideOf, fitSize, glyphs, tallH, flat, upright, wrapAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarDraw = api;
})(typeof self !== 'undefined' ? self : this);
