// The first screen of the COUGAR layout, when the URL names no profile (docs/cougar-mfd.md, Profiles): it
// asks which MFD the window is. No frame is bound to a window without a profile, so this one is worked
// with the mouse.
(function (root) {
  // o: { open(name), remove(name), names() }
  function show(o) {
    const list = document.getElementById('picker-list'), name = document.getElementById('picker-name');
    const button = (text, cls, go) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = text;
      b.addEventListener('click', go);
      return b;
    };
    function row(n) {
      const li = document.createElement('li');
      const normal = () => {
        const del = button('×', 'profile-del', sure);
        del.setAttribute('aria-label', 'Delete ' + n);
        li.replaceChildren(button(n, 'picker-profile', () => o.open(n)), del);
      };
      const sure = () => {
        const q = document.createElement('span');
        q.className = 'profile-confirm'; q.textContent = 'DELETE ' + n + '?';
        li.replaceChildren(q, button('YES', 'profile-yes', () => { o.remove(n); render(); }), button('NO', 'profile-no', normal));
      };
      normal();
      return li;
    }
    function render() { list.replaceChildren(...o.names().map(row)); }
    render();
    document.getElementById('picker-new').addEventListener('submit', e => { e.preventDefault(); o.open(name.value); });
    document.getElementById('picker').hidden = false;
    name.focus();
  }
  root.CougarPicker = { show };
})(self);
