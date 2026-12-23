// Self-check that a Cougar page running a stock page's script loads everything that script's own page
// loads for it. Run: `node cougar-page-scripts.test.js`.
//
// The Cougar pages carry their own markup, so a helper added to a stock page's HTML doesn't reach
// them by itself, and the stock script then fails on a missing global in the browser only.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const PAGES = path.join(__dirname, '..', '..', 'pages');
const scripts = (html) => [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);

let checked = 0;
for (const dir of fs.readdirSync(__dirname, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const file of fs.readdirSync(path.join(__dirname, dir.name)).filter((f) => f.endsWith('.html'))) {
    const mine = scripts(fs.readFileSync(path.join(__dirname, dir.name, file), 'utf8'));
    for (const src of mine) {
      const m = src.match(/^\/assets\/pages\/(\w+)\/\1\.js$/);
      if (!m) continue;
      const stock = scripts(fs.readFileSync(path.join(PAGES, m[1], m[1] + '.html'), 'utf8'));
      assert.ok(stock.includes(src), `pages/${m[1]}/${m[1]}.html no longer loads ${src}`);
      const missing = stock.slice(0, stock.indexOf(src)).filter((s) => !mine.slice(0, mine.indexOf(src)).includes(s));
      assert.deepStrictEqual(missing, [], `${dir.name}/${file} runs ${src} without ${missing.join(', ')}`);
      checked++;
    }
  }
}
assert.ok(checked >= 7, `only ${checked} Cougar pages found running a stock script`);
console.log(`cougar-page-scripts: all checks passed (${checked} pages)`);
