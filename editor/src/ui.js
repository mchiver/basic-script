/* Small pieces of interface: elements, a quick-pick box, menus and message lines. Electron has no prompt(), so this is it. */

export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    Object.keys(props).forEach((key) => {
      const value = props[key];
      if (value === undefined || value === null || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, value);
    });
  }
  children.flat().forEach((child) => { if (child !== null && child !== undefined && child !== false) node.append(child); });
  return node;
}

/** The box, the menu and the message line, drawn into mount. */
export function createPopups(mount) {
  /**
   * A box with a line to type in and a list under it, over the window. Resolves with the item chosen, or null.
   *   items       [{ label, detail, hint, value }]; given a function, it is called with the text and returns them
   *   placeholder the greyed text
   *   free        true: Enter with no item chosen gives { value: text, free: true } (a name to type)
   *   initial     text that is there at first
   */
  function quickPick({ items, placeholder, free, initial, title }) {
    return new Promise((resolve) => {
      const input = el('input', { type: 'text', placeholder: placeholder || '', spellcheck: 'false', 'aria-label': title || placeholder || 'Choose' });
      const list = el('div', { class: 'qp-list', role: 'listbox' });
      const box = el('div', { class: 'qp-box' }, title ? el('div', { class: 'qp-title', text: title }) : null, input, list);
      const veil = el('div', { class: 'qp-veil' }, box);
      const before = mount.getRootNode().activeElement;
      let shown = [];
      let at = 0;

      const finish = (value) => {
        veil.remove();
        if (before && before.focus) before.focus();
        resolve(value);
      };
      const filter = (text) => {
        const all = typeof items === 'function' ? items(text) : items;
        if (typeof items === 'function') return all;
        const words = text.toLowerCase().split(/\s+/).filter(Boolean);
        return all.filter((i) => words.every((w) => (i.label + ' ' + (i.detail || '')).toLowerCase().includes(w)));
      };
      const draw = () => {
        shown = filter(input.value).slice(0, 200);
        if (at >= shown.length) at = Math.max(0, shown.length - 1);
        list.replaceChildren(...shown.map((item, i) => el('div', {
          class: 'qp-item' + (i === at ? ' on' : ''), role: 'option', onMousedown: (e) => { e.preventDefault(); finish(item); }
        }, el('span', { class: 'qp-label', text: item.label }), item.detail ? el('span', { class: 'qp-detail', text: item.detail }) : null, item.hint ? el('kbd', { text: item.hint }) : null)));
        const on = list.children[at];
        if (on) on.scrollIntoView({ block: 'nearest' });
      };
      input.addEventListener('input', () => { at = 0; draw(); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') { event.preventDefault(); finish(null); }
        else if (event.key === 'ArrowDown') { event.preventDefault(); at = Math.min(shown.length - 1, at + 1); draw(); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); at = Math.max(0, at - 1); draw(); }
        else if (event.key === 'Enter') {
          event.preventDefault();
          if (free && (!shown.length || free === 'always')) finish({ value: input.value.trim(), free: true });
          else if (shown[at]) finish(shown[at]);
        }
      });
      input.addEventListener('blur', () => setTimeout(() => { if (veil.isConnected) finish(null); }, 0));
      mount.append(veil);
      input.value = initial || '';
      draw();
      input.focus();
      input.select();
    });
  }

  /** A menu at a point: items [{ label, run }], null for a line between. */
  function contextMenu(x, y, items) {
    mount.querySelectorAll('.ctx-menu').forEach((n) => n.remove());
    const menu = el('div', { class: 'ctx-menu', role: 'menu' }, items.map((item) => item
      ? el('div', { class: 'ctx-item', role: 'menuitem', onClick: () => { menu.remove(); item.run(); } }, item.label)
      : el('div', { class: 'ctx-sep' })));
    mount.append(menu);
    const box = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, window.innerWidth - box.width - 4) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - box.height - 4) + 'px';
    const close = (event) => {
      // From outside a shadow root the target is its host: the path says where the event really was.
      if (event && event.composedPath().includes(menu)) return;
      menu.remove();
      window.removeEventListener('mousedown', close, true);
      window.removeEventListener('blur', close);
    };
    setTimeout(() => { window.addEventListener('mousedown', close, true); window.addEventListener('blur', close); }, 0);
  }

  /** A short word at the bottom, which goes by itself. */
  let toastTimer = null;
  function toast(text) {
    let node = mount.querySelector('.toast');
    if (!node) node = mount.appendChild(el('div', { class: 'toast', role: 'status' }));
    node.textContent = text;
    node.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('on'), 2500);
  }

  /** A question with buttons, for where there is no native one. Resolves with the number of the button. */
  function ask({ message, detail, buttons, cancel }) {
    return new Promise((resolve) => {
      const before = mount.getRootNode().activeElement;
      const finish = (answer) => {
        veil.remove();
        if (before && before.focus) before.focus();
        resolve(answer);
      };
      const choices = buttons.map((label, i) => el('button', { class: i === 0 ? 'primary' : '', onClick: () => finish(i), text: label }));
      const veil = el('div', { class: 'qp-veil' },
        el('div', { class: 'dialog ask', role: 'alertdialog', 'aria-label': message, onKeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(cancel); } } },
          el('div', { class: 'dialog-body' }, el('p', { text: message }), detail ? el('p', { class: 'dim', text: detail }) : null),
          el('div', { class: 'dialog-buttons' }, choices)));
      mount.append(veil);
      choices[0].focus();
    });
  }

  return { quickPick, contextMenu, toast, ask };
}
