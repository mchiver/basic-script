/*
 * The two lists above the text: the objects of a file on the left, the events and procedures of
 * one on the right. They follow the cursor. In a closed list the arrow keys only look through it;
 * Enter, or the mouse, chooses. (From WebStarter's Pages.Code.)
 */
import { el } from './ui.js';
import { fileFacet } from './editor.js';

const B = globalThis.BasicScript;

export class Lists {
  constructor(element, kit, getView) {
    this.kit = kit;
    this.getView = getView;
    this.element = element;
    this.objects = [];
    this.looked = '';                  // the object chosen on the left, until the cursor moves
    this.line = 0;
    this.shown = '';
    this.byKey = false;
    this.left = el('select', { 'aria-label': 'Object' });
    this.right = el('select', { 'aria-label': 'Event or procedure' });
    element.append(this.left, this.right);
    this.left.addEventListener('change', () => {
      const state = this.getView().state;
      this.line = state.doc.lineAt(state.selection.main.head).number;
      this.looked = this.left.value;
      this.draw();
    });
    this.right.addEventListener('keydown', (event) => {
      this.byKey = event.key !== 'Enter' && event.key !== 'Tab';
      if (event.key === 'Enter') this.choose();
    });
    this.right.addEventListener('pointerdown', () => { this.byKey = false; });
    this.right.addEventListener('change', () => { if (!this.byKey) this.choose(); });
  }

  choose() {
    const object = this.objects[Number(this.left.value)];
    const item = object && object.items[Number(this.right.value)];
    if (!item || this.right.value === '') return;
    this.looked = '';
    this.kit.goToItem(this.getView(), object, item);
  }

  draw() {
    const view = this.getView();
    const state = view.state;
    const basic = this.kit.isBasic(state);
    this.element.hidden = !basic;
    if (!basic) return;
    const file = state.facet(fileFacet);
    const knows = this.kit.knowing(state);
    const objects = this.objects = knows.objects(file);
    const line = state.doc.lineAt(state.selection.main.head).number;
    if (line !== this.line) this.looked = '';
    this.line = line;

    // Where the cursor is: the procedure around it, and the object it belongs to.
    let block = knows.outline(file).blockAt(line, true);
    let around = null;
    let type = null;
    for (; block; block = block.parent) {
      if (!around && B.outline.isProcedure(block)) around = block;
      if (!type && block.kind === 'class') type = block;
    }
    let at = -1;
    let chosen = '';
    objects.forEach((object, i) => {
      object.items.forEach((item, j) => {
        if (!around || item.line !== around.line) return;
        at = i;
        chosen = String(j);
      });
    });
    if (at < 0) at = Math.max(0, objects.findIndex((o) => (type ? o.name === type.name && o.block === type.name : !o.name)));
    if (this.looked !== '' && objects[Number(this.looked)] && Number(this.looked) !== at) {
      at = Number(this.looked);
      chosen = '';
    }
    const object = objects[at] || { items: [] };
    const picture = JSON.stringify([objects.map((o) => o.label), at, object.items.map((i) => [i.name, !!i.line]), state.readOnly]);
    if (picture !== this.shown) {
      this.shown = picture;
      this.left.replaceChildren(...objects.map((o, i) => new Option(o.label, String(i))));
      const written = el('optgroup', { label: 'Written' });
      const missing = el('optgroup', { label: 'Events not written yet' });
      object.items.forEach((item, i) => { (item.line ? written : missing).appendChild(new Option(item.name, String(i))); });
      const none = new Option('', '');
      none.hidden = true;
      this.right.replaceChildren(none, ...[written, state.readOnly ? el('optgroup') : missing].filter((g) => g.children.length));
    }
    this.left.value = String(at);
    this.right.value = chosen;
  }
}
