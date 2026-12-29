// MENU on the COUGAR glass (docs/cougar-mfd.md, The menu): every page and dialogue, on the buttons of
// the part it was opened from. Groups become one button each on a small frame, or in a split. Each part
// of a split has its own menu. Adds its methods to the toolkit's Dash (cougar-dash.js).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./cougar-draw.js') : root.CougarDraw;
  const T = node ? require('./cougar-dash.js') : root.CougarDash;
  const { tt, box, line, wideOf, fitSize } = D, { Dash, G, PINS } = T;

  // id: [name, sides it prefers, its pages and dialogues]
  const GROUPS = {
    sens:  ['SENSORS', 'lbtr', ['rdr', 'hsd', 'rwr', 'tgp']],
    tac:   ['TARGETS', 'rtlb', ['tgt', 'wpn']],
    nav:   ['NAVIGATION', 'tblr', ['map', 'rtd', 'spd']],
    flt:   ['FLIGHT', 'bltr', ['adi', 'hsi', 'avn', 'fuel', 'afm']],
    miss:  ['MISSION', 'lbtr', ['akf', 'obj', 'mis', 'pal', 'bdf']],
    sq:    ['SQUAD', 'lbtr', ['inbox', 'sqd', 'td', 'stat', 'ext']],
    setup: ['SETUP', 'btlr', ['hud', 'key', 'lyt', 'modes', 'set']],
    look:  ['DISPLAY', 'tblr', ['ui', 'mapcfg', 'tgpcfg']],
    plan:  ['PLANNING', 'rtlb', ['wpt', 'sel', 'doc']],
    tools: ['TOOLS', 'rltb', []],
    more:  ['MORE', 'rltb', []],
  };
  const SHORT = { mapcfg: 'MCFG', tgpcfg: 'TCFG' };

  Object.assign(Dash.prototype, {
    openMenu() { this.win = [{ menu: true, path: [] }]; },
    pickPage(id) {
      // A dialogue opens over the menu, so that closing it leads back here and not to another page.
      if (this.shell.isDialogue(id)) { this.openWin(id); return; }
      this.win = null;
      if (id !== this.page) this.shell.open(this, id);
    },
    fitMenu(w) {
      const slots = this.slots(), sh = this.shell, sub = w.path[w.path.length - 1];
      // Under each name, what the page would say first. A group's button repeats the most urgent line of
      // what's inside it.
      const status = id => sh.status(id) || [];
      const at = id => ({ t: sh.nameOf(id), k: SHORT[id], page: id, s: status(id)[0], sc: status(id)[1] || 'n', cur: id === this.page || undefined, go: () => this.pickPage(id) });
      const fold = id => ({ t: GROUPS[id][0], fold: 1, s: status(id)[0], sc: status(id)[1] || 'n', go: () => { w.path.push(id); } });
      const g = id => G(id, GROUPS[id][0], GROUPS[id][1], [[fold(id)], GROUPS[id][2].map(at)]);
      const one = id => G(id, '', GROUPS[id][1], [[fold(id)]]);
      const all = id => G(id, GROUPS[id][0], GROUPS[id][1], [GROUPS[id][2].map(at)]);
      const opt = (id, ids, name = '') => G('o' + id, name, GROUPS[id] ? GROUPS[id][1] : 'rltb', [[], ids.map(at)]);
      const swap = sh.split ? [G('swap', '', 'rtlb', [[], [{ t: 'FLIP', s: 'top, bottom', go: () => sh.swap(this) }]])] : [];
      const big = ['sens', 'tac', 'nav', 'flt', 'miss'];
      const direct = [opt('doc', ['doc']), opt('inbox', ['inbox']), ...swap, opt('plan', ['wpt', 'sel'], 'PLANNING'), opt('sq', ['sqd', 'td', 'stat', 'ext'], 'SQUAD'),
        opt('setup', GROUPS.setup[2], 'SETUP'), opt('look', GROUPS.look[2], 'DISPLAY')];
      const tries = sub === 'tools' ? [[...['sq', 'setup', 'look', 'plan'].map(g), ...swap]]
        : sub === 'more' ? [[g('miss'), one('tools'), ...direct.slice(0, 2), ...swap]]
        : sub ? [[G(sub, '', GROUPS[sub][1], [GROUPS[sub][2].map(at)], { spread: true, tiers: [...GROUPS[sub][1]] })]]
        : [[...big, 'sq', 'setup', 'look', 'plan'].map(all).concat(swap), [...big.map(g), one('tools'), ...direct], [...big.slice(0, 4).map(g), one('more')]];
      let got, groups, pick;
      for (groups of tries) {
        pick = Object.fromEntries(groups.map(x => [x.id, 0]));
        got = this.place(groups, pick, slots);
        if (got) break;
      }
      this.failed = !got;
      if (!got) got = this.tryPlace([], {}, slots);
      else for (const x of groups) for (let to = 1; to < x.forms.length; to++) {
        pick[x.id] = to;
        const next = this.place(groups, pick, slots);
        if (!next) { pick[x.id] = to - 1; break; }
        got = next;
      }
      for (const sd in got) got[sd].forEach(x => x.items.forEach(it => { it.g = it.fold ? '' : x.g.name; }));
      const on = this.seat(got, slots, w === this.root && !sub ? { t: '', off: true } : { t: 'BACK', s: 'to ' + (sub ? 'menu' : sh.nameOf(this.page)), kind: 'menu', go: () => { if (sub) w.path.pop(); else this.win = null; } });
      this.seatFixed(on);
      Object.assign(this, { groups, pick, rows: null, v: null });
      return on;
    },
    drawMenu(w) {
      const on = this.fitMenu(w), { size, shell: sh, W: wide, H: tall, seamY } = this, y0 = size === 40 ? seamY : 0, y1 = size === 60 ? seamY : tall;
      this.inset = 0; this.Rk = {}; this.edge = [y0 + 6, y1 - 4]; this.high = {}; this.stacked = {};
      let g = box(0, y0, wide, y1 - y0, 'menuback');
      const reach = { l: 0, r: 0 };
      for (const sd of 'lr') this.settle(on[sd], sd);
      // A line beside each group, with its name.
      for (const sd in on) {
        const runs = [], step = this.pitch(sd) * 1.2;
        on[sd].forEach((p, i) => {
          const q = on[sd][i - 1];
          if (p.it.g && q && q.it.g === p.it.g && p.at - q.at < step) runs[runs.length - 1].push(p); else runs.push([p]);
        });
        const side = 'lr'.includes(sd);
        const far = side && 44 + Math.max(110, ...on[sd].map(({ it }) => Math.max(wideOf(it.t, 27) + (it.fold ? 15 : 0), it.s ? wideOf(it.s, 19) : 0)));
        if (side && on[sd].length) reach[sd] = far;
        runs.filter(r => r.length > 1).forEach(r => {
          const name = r[0].it.g, last = r[r.length - 1];
          if (side) {
            const x = sd === 'l' ? far : wide - far, a = r[0].y - 22, b = last.y + 26;
            reach[sd] = Math.max(reach[sd], far + 20 + wideOf(name, 20));
            g += line(x, a, x, b, 's-n', 2) + tt(sd === 'l' ? x + 12 : x - 12, (a + b) / 2 + 7, name, 'n', sd === 'l' ? 'start' : 'end', 20);
          } else {
            const y = sd === 't' ? 84 : tall - 84, a = r[0].at - 32, b = last.at + 32;
            g += line(a, y, b, y, 's-n', 2) + tt((a + b) / 2, sd === 't' ? 110 : tall - 98, name, 'n', 'middle', 20);
          }
        });
      }
      // In the middle: the saved views, and the connection.
      const a = y0 + (size === 40 ? 20 : 130), b = y1 - (size === 60 ? 20 : 130), { list, here } = sh.savedViews(), n = list.length;
      const room = wide - reach.l - reach.r, W = Math.min(110, (room - 40) / PINS - 14), H = 40 + (n ? W + 58 : 0) + 62, mid = (wide + reach.l - reach.r) / 2;
      const sub = w.path[w.path.length - 1];
      let y = (a + b) / 2 - H / 2 + 26;
      g += tt(mid, y, sub ? GROUPS[sub][0] : 'PICK A PAGE', 'w', 'middle', 32);
      y += 26;
      if (n) {
        list.forEach((v, i) => {
          const x = mid - (n * (W + 14) - 14) / 2 + i * (W + 14), c = i === here ? 'a' : 'n', h = v.split ? W * 0.6 : W;
          const t = (id, yy) => tt(x + W / 2, yy + 7, sh.nameOf(id), c, 'middle', fitSize(sh.nameOf(id), W - 8, 22));
          g += box(x, y, W, W, 's-' + c, `stroke-width="${i === here ? 4 : 2}"`) +
            (v.split ? line(x, y + h, x + W, y + h, 's-' + c, 2) + t(v.show[0], y + h / 2) + t(v.show[1], y + W * 0.8) : t(v.show[0], y + W / 2));
        });
        y += W + 26;
        g += tt(mid, y, 'SAVED VIEWS', 'n', 'middle', 19);
        y += 32;
      } else y += 6;
      const [link, ok, more] = sh.connection();
      g += tt(mid, y + 6, link, ok ? 'g' : 'a', 'middle', 19) + tt(mid, y + 32, more, 'n', 'middle', fitSize(more, room - 30, 19));
      for (const sd in on) on[sd].forEach(p => { if (!p.it.off) g += this.label(p, sd, false); });
      return `<g class="menu">${g}${this.message(Math.min(b - 6, y + 48))}</g>`;
    },
  });

  const api = { GROUPS };
  if (node) module.exports = api; else root.CougarMenu = api;
})(typeof self !== 'undefined' ? self : this);
