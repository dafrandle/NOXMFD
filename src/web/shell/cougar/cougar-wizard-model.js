// The Cougar binding wizard's steps (docs/cougar-mfd.md, OSB binding): which frame input it asks for
// next, and its undo / redo. Pure: no DOM, no plugin, so cougar-wizard-model.test.js pins it in Node.
// cougar-wizard.js drives it from the plugin's capture results and sends the commands it implies.
//
// The wizard walks the frame's inputs once, clockwise and then the four rockers (orderFor, with the names
// of the plugin's CougarBindStore.Inputs). Each step is bound (a press arrived), or
// skipped: always allowed on a face key, and on a rocker half only if it is already bound (rockers are
// required, so one can be kept but not left empty). BACK undoes the last step and returns to it; REDO
// re-applies it. An undone bind reports the button it had before, a redone one the button it got, so
// the caller can set it back directly.
(function (root) {
  // `fit` is how many buttons the frame has on each side, and whether it has rockers (cougar-dash.js FIT).
  function orderFor(fit) {
    const row = function (side, n) { return Array.from({ length: n }, function (_, i) { return side + (i + 1); }); };
    return row('T', fit.t).concat(row('R', fit.r), row('B', fit.b).reverse(), row('L', fit.l).reverse(),
      fit.rk ? ['tl-', 'tl+', 'tr-', 'tr+', 'bl-', 'bl+', 'br-', 'br+'] : []);
  }
  function isRocker(input) { return /^(tl|tr|bl|br)[-+]$/.test(String(input)); }

  function createModel() {
    let order = [], index = 0, history = [], redoStack = [];
    return {
      // Starts over at the first input of an order.
      start: function (list) { order = list; index = 0; history = []; redoStack = []; },
      // The input to bind now, or null once every input has been visited.
      current: function () { return index < order.length ? order[index] : null; },
      step: function () { return index; },
      steps: function () { return order.length; },
      // May the current input be left as it is? `binds` maps input -> button for this profile.
      canSkip: function (binds) {
        const cur = this.current();
        if (cur === null) return false;
        return !isRocker(cur) || (binds && binds[cur] != null);
      },
      // The current input was just bound: `prev` is its button before (null = none), `next` now.
      bound: function (prev, next) {
        const cur = this.current();
        if (cur === null) return;
        history.push({ input: cur, prev: prev == null ? null : prev, next: next, skipped: false });
        redoStack = [];
        index++;
      },
      skip: function (binds) {
        if (!this.canSkip(binds)) return false;
        history.push({ input: this.current(), skipped: true });
        redoStack = [];
        index++;
        return true;
      },
      canBack: function () { return history.length > 0; },
      canRedo: function () { return redoStack.length > 0; },
      // Undoes the last step and makes its input current again. Returns the step ({ input, prev,
      // next, skipped }) so the caller can restore `prev` for a bind; null if there is none.
      back: function () {
        const e = history.pop();
        if (!e) return null;
        redoStack.push(e);
        index = order.indexOf(e.input);
        return e;
      },
      // Re-applies the last undone step and moves past it. Returns it (restore `next` for a bind).
      redo: function () {
        const e = redoStack.pop();
        if (!e) return null;
        history.push(e);
        index = order.indexOf(e.input) + 1;
        return e;
      },
    };
  }

  const api = { orderFor: orderFor, isRocker: isRocker, createModel: createModel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarWizardModel = api;
})(typeof self !== 'undefined' ? self : this);
