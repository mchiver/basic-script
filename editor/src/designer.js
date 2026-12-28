/*
 * The form designer: the Page or Control block of the file on screen, drawn beside its code, to be
 * laid out with the mouse and the keys; and its side view, with the toolbox, the controls as a
 * tree and the properties of what is selected.
 *
 *   const designer = createDesigner(app, { shown, showSide, persist }, { open });
 *   designer.element        the form, for the place beside the code
 *   designer.side           the side view: { element, refresh, focus }
 *   designer.refresh()      reads the text again and draws; designer.soon() does it after a pause in typing
 *   designer.moved()        the cursor moved: the form it is in is the one designed
 *
 * It keeps nothing of its own. What is on the form is read from the text (lang/design.js), and
 * whatever is done here is written into the text as one step of the editor's undo. The form is
 * drawn by the forms runtime, with controls made from the text and no program behind them.
 * A control type is known by what is declared of it, and by nothing else.
 */
import { EditorView } from '@codemirror/view';
import { undo, redo } from '@codemirror/commands';
import { el } from './ui.js';

const B = globalThis.BasicScript;

/** How far the mouse goes before a press becomes a drag. */
const DRAG_START = 4;
/** The words BasicScript's forms have for the place of a control in a holder that places its controls. */
const PLACE = { cell: 'cell', x: 'x', y: 'y', width: 'width', height: 'height' };
const NUMBER_TYPES = /^(byte|integer|long|single|double|currency)$/i;

const lower = (text) => String(text).toLowerCase();
const same = (a, b) => lower(a) === lower(b);

/** The name of a cell: column 0 and row 0 are "A1". */
function cellName(column, row) {
  let letters = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters + (row + 1);
}

/** Puts an element at a place of the pane. */
function putAt(node, rect) {
  node.style.left = rect.left + 'px';
  node.style.top = rect.top + 'px';
  node.style.width = Math.max(0, rect.width) + 'px';
  node.style.height = Math.max(0, rect.height) + 'px';
  return node;
}

export function createDesigner(app, hooks, options = {}) {
  const D = B.design;
  const { toast, quickPick } = app.popups;
  const project = () => app.program.project;

  let open = options.open !== false;   // whether the designer is shown where a file has a form
  const chosen = new Map();      // file -> the form of it that is designed
  let key = null;                // the file that is designed
  let form = null;               // the form as last read without a mistake (design.read)
  let entries = [];              // the form and its controls, in the order of the text; see build
  let drawn = null;              // { view, holder } while the form is drawn
  let selected = [];             // names of controls
  let clip = '';                 // what was copied
  let drag = null;               // while the mouse is down on the form
  let busy = false;              // while a type is dragged from the toolbox
  let timer = null;
  let seen = null;               // what the form was last drawn from; see snapshot
  let toolsShown = '';
  const fronts = new Map();      // name of a Tabs control -> the tab of it that is shown in front here; the text does not say it

  /* ---- what is on screen ---------------------------------------------------------------------------- */

  const chooser = el('select', { 'aria-label': 'Form', onChange: () => choose(chooser.value) });
  const said = el('span', { class: 'ds-said' });
  const place = el('div', { class: 'ds-place' });
  const pane = el('div', { class: 'ds-pane', tabindex: '0', 'aria-label': 'Form designer' });
  const stage = el('div', { class: 'ds-stage' }, place, pane);
  const canvas = el('div', { class: 'ds-canvas' }, stage);
  const element = el('div', { class: 'ds' },
    el('div', { class: 'ds-head' }, chooser, said, el('span', { class: 'grow' }),
      el('button', { title: 'Hide the form', 'aria-label': 'Hide the form', onClick: () => setOpen(false), text: '×' })),
    canvas);

  const tools = el('div', { class: 'ds-tools' });
  const tree = el('div', { class: 'tree ds-tree' });
  const sheet = el('div', { class: 'ds-props' });
  const sideElement = el('div', { class: 'view design' },
    el('div', { class: 'view-head', text: 'TOOLBOX' }), tools,
    el('div', { class: 'view-head sub', text: 'CONTROLS' }), tree,
    el('div', { class: 'view-head sub', text: 'PROPERTIES' }), sheet);

  const empty = (text) => el('div', { class: 'empty', text });

  /* ---- the form, read and drawn ------------------------------------------------------------------------ */

  const entryOf = (name) => entries.find((e) => same(e.name, name) && e.isOwn) || entries.find((e) => same(e.name, name)) || null;
  const parentOf = (entry) => (entry.isRoot ? null : entryOf(entry.parent));
  const typeOf = (entry) => (entry.isRoot ? form.name : entry.type);
  const aboutOf = (entry) => D.about(project(), typeOf(entry));
  const isSelected = (name) => selected.some((n) => same(n, name));

  /** Whether a control that is drawn is of a type, or of one built on it. */
  function isA(entry, typeName) {
    return !!entry.control && entry.control._registry.interfaces.isA(entry.control.Type, typeName);
  }

  /**
   * Brings a tab to the front, and every tab that holds a control, so that it is seen and can be
   * laid out. A control that shows one of its controls at a time is drawn that way; which one is
   * a matter of the drawing here, and nothing of it is written into the text.
   */
  function bringForward(entry) {
    for (let at = entry; at; at = parentOf(at)) {
      const holder = parentOf(at);
      if (!holder || !isA(at, 'Tab') || !isA(holder, 'Tabs')) continue;
      fronts.set(lower(holder.name), at.name);
      try {
        holder.control.Current = at.name;
      } catch (error) {
        // A tab that is written as not visible stays behind.
      }
    }
  }

  /** After the form was drawn anew: the tabs that were in front here are in front again. */
  function restoreFronts() {
    entries.forEach((entry) => {
      const front = fronts.get(lower(entry.name));
      if (!front || !isA(entry, 'Tabs')) return;
      try {
        entry.control.Current = front;
      } catch (error) {
        fronts.delete(lower(entry.name));
      }
    });
  }

  /** The tab whose caption lies at a point of the screen, or null. */
  function tabAt(event) {
    if (!drawn) return null;
    const captions = Array.from(place.querySelectorAll('.bs-tab-caption'));
    const under = captions.find((caption) => {
      const box = caption.getBoundingClientRect();
      const isIn = event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom;
      return isIn && getComputedStyle(caption).visibility !== 'hidden';
    });
    if (!under) return null;
    const tabs = drawn.view.controlAt(under);
    const tab = tabs ? tabs.Controls.find((control) => control.Name === under.dataset.tab) : null;
    return tab ? entries.find((entry) => entry.control === tab) || null : null;
  }

  /** Whether a control is inside one of some others. */
  function isInside(entry, names) {
    for (let p = parentOf(entry); p; p = parentOf(p)) if (names.some((n) => same(n, p.name))) return true;
    return false;
  }

  /** The properties of a holder that say where a control in it is, in small letters. */
  function measuresOf(holder) {
    const about = holder && aboutOf(holder);
    return about && about.places ? about.measures.map(lower) : [];
  }

  /**
   * Makes the controls a form is written with, and draws them. "entries" lists the form and every
   * control of it: { name, type, node, parent, depth, isOwn, isRoot, control }. "node" is the control
   * as it is written (design.read), "control" the one that is drawn, or null where it could not be made.
   */
  function build(read) {
    const scroll = { top: canvas.scrollTop, left: canvas.scrollLeft };
    drop();
    const registry = B.forms.create().controls;
    registry.inDesignTime = true;
    const world = project().world;
    const troubles = [];
    const described = new Map();

    function propertiesOf(control) {
      if (!described.has(control.Type)) {
        const list = new Map();
        registry.describe(control.Type).properties.forEach((p) => list.set(lower(p.name), p));
        described.set(control.Type, list);
      }
      return described.get(control.Type);
    }

    /** Gives a control the properties that are written as plain values. What is worked out when the program runs is left. */
    function put(control, node) {
      node.properties.forEach((property) => {
        const known = property.isFixed ? propertiesOf(control).get(lower(property.name)) : null;
        if (!known || known.readOnly) return;
        try {
          control[known.name] = property.value;
        } catch (error) {
          troubles.push(error.message);
        }
      });
    }

    /** A control of a type, in a holder. A Control block of the program is made of what it is written with; a type that cannot be drawn is a named box. */
    function make(holder, node, depth) {
      try {
        const own = project().ownType(node.type);
        if (own) {
          const made = holder.Add(project().worldBase(node.type).name, node.name);
          const inner = depth < 8 ? D.read(project(), own.symbol.file, own.symbol.name) : null;
          if (inner && !inner.problem) inner.levels.forEach((level) => { put(made, level); grow(made, level, '', depth + 1, false); });
          return made;
        }
        if (!registry.type(node.type)) registry.define({ name: node.type, extends: 'Control' });
        return holder.Add(node.type, node.name);
      } catch (error) {
        troubles.push(error.message);
        return null;
      }
    }

    function grow(holder, node, parentName, depth, listed) {
      node.controls.forEach((child) => {
        const made = holder ? make(holder, child, depth) : null;
        if (listed) entries.push({ name: child.name, type: child.type, node: child, parent: parentName, depth, isOwn: child.isOwn, isRoot: false, control: made });
        if (made) put(made, child);
        if (made && !project().ownType(child.type)) grow(made, child, child.name, depth + 1, listed);
        else if (listed) grow(null, child, child.name, depth + 1, true);
      });
    }

    let root = null;
    let holder = null;
    try {
      const base = world.types.find((type) => same(type.name, read.base));
      if (base && base.isPage) {
        root = holder = registry.create(read.base, read.name);
      } else {
        // What is no form of its own is drawn on one.
        const page = world.types.find((type) => type.isPage && registry.type(type.name));
        holder = registry.create(page.name, 'DesignedOn');
        root = holder.Add(read.base, read.name);
      }
    } catch (error) {
      troubles.push(read.name + ' is built on ' + read.base + ', which cannot be drawn here.');
      root = holder = null;
    }
    entries = [{ name: read.name, type: read.name, node: read.root, parent: '', depth: 0, isOwn: true, isRoot: true, control: root }];
    read.levels.forEach((level) => {
      if (root) put(root, level);
      grow(root, level, read.name, 1, true);
    });
    if (holder) {
      try {
        drawn = { view: B.forms.draw(holder, place, { design: true }), holder };
      } catch (error) {
        troubles.push(error.message);
      }
    }
    restoreFronts();
    said.textContent = troubles[0] || '';
    said.title = troubles.join('\n');
    canvas.scrollTop = scroll.top;
    canvas.scrollLeft = scroll.left;
  }

  function drop() {
    if (drawn) drawn.view.remove();
    drawn = null;
    place.replaceChildren();
  }

  /** What a drawing depends on: the texts of the program, what exists besides them, and the file on screen. */
  function snapshot() {
    const all = project();
    return { world: all.world, file: app.active ? app.active.key : null, texts: all.names().map((name) => all.text(name)) };
  }

  function isSame(a, b) {
    return !!a && a.world === b.world && a.file === b.file && a.texts.length === b.texts.length && a.texts.every((text, i) => text === b.texts[i]);
  }

  /** The form of a list that the cursor is in, or null. */
  function atCursor(list) {
    const state = app.view.state;
    const line = state.doc.lineAt(state.selection.main.head).number;
    return list.find((f) => line >= f.line && line <= f.lastLine) || null;
  }

  /** Designs another form of the file, and puts the cursor into it, so that the code and the form show the same. */
  function choose(name) {
    const found = D.forms(project(), key).find((f) => same(f.name, name));
    if (!found) return;
    chosen.set(key, found.name);
    selected = [];
    const state = app.view.state;
    const line = state.doc.line(Math.min(found.line, state.doc.lines));
    app.view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 20 }) });
    refresh();
  }

  function moved() {
    if (!open || !key || !app.active || app.active.key !== key || drag || busy) return;
    const under = atCursor(D.forms(project(), key));
    if (under && !same(under.name, chooser.value)) refresh();
  }

  function refresh() {
    clearTimeout(timer);
    if (drag || busy) return soon();
    seen = snapshot();
    const doc = app.active;
    // With a host that has no forms there is nothing to design.
    const list = doc && doc.basic && app.program.hasForms() ? D.forms(project(), doc.key) : [];
    hooks.shown(list.length > 0 && open, list.length > 0 && !open);
    if (!list.length || !open) {
      drop();
      form = null;
      entries = [];
      key = null;
      pane.replaceChildren();
      return drawSide();
    }
    if (doc.key !== key) {
      key = doc.key;
      selected = [];
      form = null;
      entries = [];
      drop();
    }
    const under = atCursor(list);
    if (under) chosen.set(key, under.name);
    let name = chosen.get(key);
    if (!list.some((f) => same(f.name, name))) name = list[0].name;
    chooser.replaceChildren(...list.map((f) => new Option(f.kind + ' ' + f.name, f.name)));
    chooser.value = name;
    chooser.hidden = list.length < 2;
    const read = D.read(project(), key, name);
    if (!read || read.problem) {
      // The form stays as it last was, until the text can be read again.
      if (form && !same(form.name, name)) { form = null; entries = []; drop(); }
      said.textContent = read ? 'Line ' + read.problem.line + ': ' + read.problem.message : '';
      said.title = '';
      said.classList.add('bad');
    } else {
      said.classList.remove('bad');
      form = read;
      build(read);
    }
    selected = selected.filter((n) => entryOf(n));
    // What is selected is seen: a control just added to a tab behind the others brings its tab forward.
    selected.forEach((n) => bringForward(entryOf(n)));
    drawMarks();
    drawSide();
  }

  function soon() {
    clearTimeout(timer);
    // The program says it changed also when only its mistakes were looked for: then the form stays as it is.
    timer = setTimeout(() => { if (drag || busy || !isSame(seen, snapshot())) refresh(); }, 250);
  }

  function setOpen(value) {
    open = !!value;
    refresh();
    if (open) hooks.showSide();
    hooks.persist();
  }

  /* ---- changing the text ------------------------------------------------------------------------------- */

  /**
   * Does what "work" says as one step of undo. work is given "step", which takes what a function
   * of lang/design.js returns and makes it so in the program, so that the next one sees it.
   * What is refused changes nothing, and its reason is said.
   */
  function perform(work) {
    const view = app.view;
    const before = app.program.text(key);
    if (!form || !app.active || app.active.key !== key || view.state.readOnly || view.state.doc.toString() !== before) {
      toast('The form cannot be changed now.');
      return false;
    }
    let text = before;
    let names = null;
    const step = (result) => {
      text = D.applied(text, result.steps);
      app.program.set(key, text);
      names = result.names;
    };
    try {
      work(step);
    } catch (error) {
      app.program.set(key, before);
      refresh();
      if (!(error instanceof D.Refused)) throw error;
      toast(error.message);
      return false;
    }
    if (text !== before) {
      // Only what differs is changed, so the cursor and the folds of the rest stay.
      const most = Math.min(before.length, text.length);
      let start = 0;
      while (start < most && before.charCodeAt(start) === text.charCodeAt(start)) start++;
      let end = 0;
      while (end < most - start && before.charCodeAt(before.length - 1 - end) === text.charCodeAt(text.length - 1 - end)) end++;
      view.dispatch({ changes: { from: start, to: before.length - end, insert: text.slice(start, text.length - end) }, userEvent: 'design' });
    }
    if (names) selected = names.slice();
    refresh();
    if (selected.length) reveal(selected[0]);
    return true;
  }

  /** Shows the lines of a control in the code, without taking the focus. */
  function reveal(name) {
    const entry = entryOf(name);
    if (!entry || !app.view || entry.node.file !== key) return;
    const state = app.view.state;
    const line = state.doc.line(Math.min(entry.node.line, state.doc.lines));
    const at = line.from + /^\s*/.exec(line.text)[0].length;
    app.view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: 'nearest', yMargin: 60 }) });
  }

  function select(names) {
    selected = names.filter((n, i) => entryOf(n) && names.findIndex((m) => same(m, n)) === i);
    selected.forEach((n) => bringForward(entryOf(n)));
    drawMarks();
    drawSide();
    if (selected.length) reveal(selected[selected.length - 1]);
  }

  /** Those of the selected controls that can be moved: the form's own, and not inside another of them. */
  function movable() {
    return selected.filter((name) => {
      const entry = entryOf(name);
      return entry && entry.isOwn && !entry.isRoot && !isInside(entry, selected);
    });
  }

  function removeSelected() {
    const names = movable();
    if (!names.length) return;
    const parent = parentOf(entryOf(names[0]));
    if (perform((step) => step(D.remove(project(), key, form.name, names))) && parent) select([parent.name]);
  }

  function copy() {
    const names = movable();
    if (!names.length) return false;
    try {
      clip = D.copy(project(), key, form.name, names);
    } catch (error) {
      if (!(error instanceof D.Refused)) throw error;
      toast(error.message);
      return false;
    }
    if (navigator.clipboard) navigator.clipboard.writeText(clip).catch(() => {});
    return true;
  }

  /** Whether a holder takes controls of some types. What is not the form's own, or made of its own controls, takes none here. */
  function accepts(holder, types) {
    if (!holder.isOwn) return false;
    return types.every((type) => D.fits(project(), form.name, typeOf(holder), type));
  }

  /** Where something new goes when no place was pointed at: into what is selected, or after it, or onto the form. */
  function placesFor() {
    const at = selected.length ? entryOf(selected[0]) : null;
    const places = [];
    if (at) places.push({ parent: at.name, before: '' });
    if (at && !at.isRoot) {
      const siblings = entries.filter((e) => e.parent === at.parent && e.isOwn);
      const next = siblings[siblings.indexOf(at) + 1];
      places.push({ parent: at.parent, before: next ? next.name : '' });
    }
    places.push({ parent: form.name, before: '' });
    return places;
  }

  /** Tries places one after the other until one is not refused. */
  function firstTaken(places, attempt) {
    let refusal = null;
    for (const to of places) {
      try {
        return attempt(to);
      } catch (error) {
        if (!(error instanceof D.Refused)) throw error;
        refusal = refusal || error;
      }
    }
    throw refusal;
  }

  function paste() {
    if (!clip || !form) return;
    perform((step) => step(firstTaken(placesFor(), (to) => D.paste(project(), key, form.name, clip, to))));
  }

  function addInto(type) {
    if (!form) return;
    perform((step) => step(firstTaken(placesFor(), (to) => D.add(project(), key, form.name, { type, parent: to.parent, before: to.before }))));
    pane.focus();
  }

  async function rename() {
    const entry = selected.length === 1 ? entryOf(selected[0]) : null;
    if (!entry) return;
    const answer = await quickPick({ items: [], free: 'always', title: 'Rename ' + entry.name, placeholder: 'New name', initial: entry.name });
    if (answer && answer.value) renameTo(entry, answer.value);
  }

  function renameTo(entry, name) {
    const wasRoot = entry.isRoot;
    const done = perform((step) => step(D.rename(project(), key, form.name, entry.name, name)));
    if (done && wasRoot) { chosen.set(key, name.trim()); refresh(); select([name.trim()]); }
  }

  /** Goes to the procedure of an event of a control, the usual one if none is named, and writes it first if it is not there. */
  function toCode(name, eventName) {
    const entry = entryOf(name);
    if (!entry || !form) return;
    const about = aboutOf(entry);
    const wanted = eventName || (about ? about.defaultEvent : '');
    app.kit.knowing(app.view.state);
    const object = project().objects(key).find((o) => o.block === form.name && same(o.name, entry.name));
    const item = object && object.items.find((i) => i.event && same(i.name, wanted));
    if (!item) return toast(entry.isOwn ? entry.name + ' has no event "' + wanted + '".' : entry.name + ' is not declared in ' + form.name + ' itself.');
    if (!item.line && app.view.state.readOnly) return toast('The file cannot be changed now.');
    app.kit.goToItem(app.view, object, item);
  }

  /** Sets a property of controls, or with undefined takes its line away. The control itself says first whether the value will do. */
  function setProperty(names, property, value) {
    const first = entryOf(names[0]);
    if (value !== undefined && first && first.control) {
      try {
        first.control[property.name] = value;
      } catch (error) {
        toast(error.message);
        return refresh();
      }
    }
    perform((step) => step(D.setProperty(project(), key, form.name, names, property.name, value)));
  }

  /* ---- where things are ---------------------------------------------------------------------------------- */

  function point(event) {
    const box = pane.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, inside: event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom };
  }

  /** Where a control is, in the pane. null for one that is not drawn or not to be seen. */
  function rectOf(entry) {
    const rect = drawn && entry.control ? drawn.view.rectOf(entry.control) : null;
    if (!rect || (!rect.width && !rect.height)) return null;
    // What is in a tab behind the others has a place and is not seen.
    if (getComputedStyle(drawn.view.elementOf(entry.control)).visibility === 'hidden') return null;
    const box = pane.getBoundingClientRect();
    return { left: rect.left - box.left, top: rect.top - box.top, width: rect.width, height: rect.height };
  }

  /** The innermost control at a point; "skip" leaves some out. The form itself where there is no other. */
  function entryAt(at, skip) {
    let found = null;
    entries.forEach((entry) => {
      if (skip && skip(entry)) return;
      const rect = rectOf(entry);
      if (!rect || at.x < rect.left || at.x >= rect.left + rect.width || at.y < rect.top || at.y >= rect.top + rect.height) return;
      if (!found || entry.depth >= found.depth) found = entry;
    });
    return found || (skip && entries[0] && skip(entries[0]) ? null : entries[0] || null);
  }

  /** The columns and rows of a holder that is drawn as a grid: { columns, rows } of { from, size }, in the pane. null for any other. */
  function gridOf(holder) {
    const node = drawn.view.elementOf(holder.control);
    const style = node ? getComputedStyle(node) : null;
    if (!style || !/grid/.test(style.display)) return null;
    const box = node.getBoundingClientRect();
    const origin = pane.getBoundingClientRect();
    function tracks(template, from, gap) {
      const sizes = template === 'none' ? [] : template.split(/\s+/).map(parseFloat).filter((size) => !isNaN(size));
      return sizes.map((size) => {
        const track = { from, size };
        from += size + gap;
        return track;
      });
    }
    return {
      box: { left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height },
      gapX: parseFloat(style.columnGap) || 0,
      gapY: parseFloat(style.rowGap) || 0,
      columns: tracks(style.gridTemplateColumns, box.left - origin.left + node.clientLeft + (parseFloat(style.paddingLeft) || 0), parseFloat(style.columnGap) || 0),
      rows: tracks(style.gridTemplateRows, box.top - origin.top + node.clientTop + (parseFloat(style.paddingTop) || 0), parseFloat(style.rowGap) || 0)
    };
  }

  /**
   * Where what is dragged would go if it were let go at a point: null for nowhere, or
   *   { kind: 'exact', dx, dy }                        the controls keep their holder and move by so much
   *   { kind: 'cell', holder, cell, mark }             into a cell of a holder that has cells
   *   { kind: 'order', holder, before, mark }          into a holder, in front of one of its controls or after the last
   * "types" are the control types dragged, "names" the controls if they are on the form already.
   */
  function targetFor(at, types, names, from) {
    const moving = names.map(entryOf);
    const home = moving.length ? parentOf(moving[0]) : null;
    const isExact = home && moving.every((entry) => {
      const measures = measuresOf(parentOf(entry));
      const isPlaced = entry.node.properties.some((p) => lower(p.name) === PLACE.x || lower(p.name) === PLACE.y);
      return parentOf(entry) === home && measures.includes(PLACE.x) && measures.includes(PLACE.y) && isPlaced;
    });

    let holder = entryAt(at, (entry) => names.some((n) => same(n, entry.name)) || isInside(entry, names));
    while (holder && !(holder.control && accepts(holder, types))) holder = parentOf(holder);
    // What has an exact place keeps its holder, unless it is let go over another one beside it: its place may lie outside the holder's own box.
    let isAround = !holder || holder === home;
    for (let p = home ? parentOf(home) : null; p && !isAround; p = parentOf(p)) isAround = p === holder;
    if (isExact && isAround) return { kind: 'exact', dx: at.x - from.x, dy: at.y - from.y };
    if (!holder) return null;
    const box = rectOf(holder);
    if (!box) return null;

    const grid = measuresOf(holder).includes(PLACE.cell) ? gridOf(holder) : null;
    if (grid) {
      let column = grid.columns.findIndex((track) => at.x < track.from + track.size + grid.gapX / 2);
      if (column < 0) column = Math.max(0, grid.columns.length - 1);
      let row = grid.rows.findIndex((track) => at.y < track.from + track.size + grid.gapY / 2);
      if (row < 0) row = grid.rows.length;
      const across = grid.columns[column] || { from: grid.box.left, size: grid.box.width };
      const last = grid.rows[grid.rows.length - 1];
      const down = grid.rows[row] || { from: last ? last.from + last.size + grid.gapY : grid.box.top, size: 4 };
      return { kind: 'cell', holder, cell: cellName(column, row), mark: { left: across.from, top: down.from, width: across.size, height: down.size } };
    }

    const kids = entries.filter((e) => e.isOwn && !e.isRoot && e.parent === holder.name && parentOf(e) === holder && !names.some((n) => same(n, e.name)))
      .map((entry) => ({ entry, rect: rectOf(entry) })).filter((kid) => kid.rect);
    if (!kids.length) return { kind: 'order', holder, before: '', mark: box, isBox: true };
    // Where the holder's controls lie in an element that makes no box of its own, the one around it lays them out.
    let layer = drawn.view.elementOf(kids[0].entry.control).parentElement;
    if (getComputedStyle(layer).display === 'contents') layer = layer.parentElement;
    const around = getComputedStyle(layer);
    // Side by side: in a row, or in one line of a grid, as the headings of a table's columns are.
    const isInLine = /grid/.test(around.display) && kids.every((kid) => Math.abs(kid.rect.top - kids[0].rect.top) < 1);
    const isAcross = (/flex/.test(around.display) && /^row/.test(around.flexDirection)) || isInLine;
    const next = kids.find((kid) => (isAcross
      ? at.y < kid.rect.top || (at.y < kid.rect.top + kid.rect.height && at.x < kid.rect.left + kid.rect.width / 2)
      : at.y < kid.rect.top + kid.rect.height / 2));
    const last = kids[kids.length - 1].rect;
    let mark;
    if (isAcross) {
      const beside = next ? next.rect : last;
      mark = { left: next ? beside.left - 4 : beside.left + beside.width + 1, top: beside.top, width: 3, height: beside.height };
    } else {
      mark = { left: box.left + 2, top: next ? next.rect.top - 4 : last.top + last.height + 1, width: box.width - 4, height: 3 };
    }
    return { kind: 'order', holder, before: next ? next.entry.name : '', mark };
  }

  /* ---- marks ------------------------------------------------------------------------------------------------- */

  /** A handle at an edge of the one selected control, for what its holder lets it say of its size. */
  function handles(entry, rect) {
    const measures = entry.isOwn && !entry.isRoot ? measuresOf(parentOf(entry)) : [];
    const wide = measures.includes(PLACE.width);
    const high = measures.includes(PLACE.height);
    const list = [];
    if (wide) list.push(putAt(el('div', { class: 'ds-handle e', dataset: { handle: 'e' } }), { left: rect.left + rect.width - 4, top: rect.top + rect.height / 2 - 4, width: 8, height: 8 }));
    if (high) list.push(putAt(el('div', { class: 'ds-handle s', dataset: { handle: 's' } }), { left: rect.left + rect.width / 2 - 4, top: rect.top + rect.height - 4, width: 8, height: 8 }));
    if (wide && high) list.push(putAt(el('div', { class: 'ds-handle se', dataset: { handle: 'se' } }), { left: rect.left + rect.width - 4, top: rect.top + rect.height - 4, width: 8, height: 8 }));
    return list;
  }

  /** The marks of what is selected, and "more": what a drag shows. */
  function drawMarks(more) {
    const marks = [];
    selected.forEach((name) => {
      const entry = entryOf(name);
      const rect = entry && rectOf(entry);
      if (!rect) return;
      marks.push(putAt(el('div', { class: 'ds-mark' + (entry.isOwn ? '' : ' fixed'), dataset: { name: entry.name } }), rect));
      if (selected.length === 1) marks.push(...handles(entry, rect));
    });
    pane.replaceChildren(...marks, ...(more || []));
  }

  function drawDrop(target) {
    if (!target) return drawMarks();
    if (target.kind === 'exact') {
      return drawMarks(selected.map((name) => {
        const rect = rectOf(entryOf(name));
        return rect ? putAt(el('div', { class: 'ds-ghost' }), { left: rect.left + target.dx, top: rect.top + target.dy, width: rect.width, height: rect.height }) : null;
      }).filter(Boolean));
    }
    drawMarks([putAt(el('div', { class: target.kind === 'cell' || target.isBox ? 'ds-into' : 'ds-line' }), target.mark)]);
  }

  /* ---- the mouse on the form ------------------------------------------------------------------------------------ */

  /** Where the content of a holder begins, in the pane: X and Y of a control are counted from there. */
  function insideOf(holder) {
    const node = drawn.view.elementOf(holder.control);
    const box = node.getBoundingClientRect();
    const origin = pane.getBoundingClientRect();
    return { left: box.left - origin.left + node.clientLeft, top: box.top - origin.top + node.clientTop };
  }

  /** The name a holder has for a measure, as it is declared. */
  function measureName(holder, word) {
    return aboutOf(holder).measures.find((name) => lower(name) === word);
  }

  function dropMoved(names, target) {
    if (target.kind === 'exact') {
      return perform((step) => names.forEach((name) => {
        const entry = entryOf(name);
        const holder = parentOf(entry);
        const rect = rectOf(entry);
        const inside = insideOf(holder);
        step(D.setProperty(project(), key, form.name, [name], measureName(holder, PLACE.x), Math.round(rect.left - inside.left + target.dx)));
        step(D.setProperty(project(), key, form.name, [name], measureName(holder, PLACE.y), Math.round(rect.top - inside.top + target.dy)));
      }));
    }
    // In a holder with cells the first goes into the cell pointed at, and the rest into the next free ones. Elsewhere a cell means nothing.
    const hasCells = measuresOf(target.holder).includes(PLACE.cell);
    const cell = target.kind === 'cell' ? (old, index) => (index ? '' : target.cell) : hasCells ? undefined : '';
    return perform((step) => step(D.move(project(), key, form.name, names, { parent: target.holder.name, before: target.kind === 'cell' ? '' : target.before, cell })));
  }

  function dropSized(entry, size) {
    const holder = parentOf(entry);
    perform((step) => {
      if (size.width !== undefined) step(D.setProperty(project(), key, form.name, [entry.name], measureName(holder, PLACE.width), size.width));
      if (size.height !== undefined) step(D.setProperty(project(), key, form.name, [entry.name], measureName(holder, PLACE.height), size.height));
    });
  }

  pane.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !form) return;
    pane.focus();
    const at = point(event);
    const handle = event.target.dataset ? event.target.dataset.handle : '';
    if (handle && selected.length === 1) {
      drag = { kind: 'size', handle, from: at, entry: entryOf(selected[0]), moved: false };
    } else {
      // A caption of tabs stands for its tab: a press on it shows the tab and selects it.
      const hit = tabAt(event) || entryAt(at);
      if (!hit) return;
      const isMany = event.ctrlKey || event.metaKey || event.shiftKey;
      const was = isSelected(hit.name);
      if (isMany) select(was ? selected.filter((n) => !same(n, hit.name)) : selected.concat(hit.name));
      else if (!was) select([hit.name]);
      drag = { kind: 'move', from: at, hit, isMany, was, moved: false, target: null };
    }
    pane.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  pane.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const at = point(event);
    if (!drag.moved && Math.abs(at.x - drag.from.x) < DRAG_START && Math.abs(at.y - drag.from.y) < DRAG_START) return;
    drag.moved = true;
    if (drag.kind === 'size') {
      const rect = rectOf(drag.entry);
      if (!rect) return;
      drag.size = {};
      if (/e/.test(drag.handle)) drag.size.width = Math.max(8, Math.round(rect.width + at.x - drag.from.x));
      if (/s/.test(drag.handle)) drag.size.height = Math.max(8, Math.round(rect.height + at.y - drag.from.y));
      drawMarks([putAt(el('div', { class: 'ds-ghost' }), { left: rect.left, top: rect.top, width: drag.size.width || rect.width, height: drag.size.height || rect.height })]);
      return;
    }
    const names = movable();
    drag.target = names.length ? targetFor(at, names.map((n) => entryOf(n).type), names, drag.from) : null;
    drawDrop(drag.target);
  });

  function endDrag(event, isDone) {
    if (!drag) return;
    const ended = drag;
    drag = null;
    if (event && pane.hasPointerCapture(event.pointerId)) pane.releasePointerCapture(event.pointerId);
    drawMarks();
    if (!isDone) return;
    if (!ended.moved) {
      // A press on one of several selected controls, with nothing else, selects it alone.
      if (ended.kind === 'move' && !ended.isMany && ended.was && selected.length > 1) select([ended.hit.name]);
      return;
    }
    if (ended.kind === 'size' && ended.size) dropSized(ended.entry, ended.size);
    else if (ended.kind === 'move' && ended.target) dropMoved(movable(), ended.target);
  }

  pane.addEventListener('pointerup', (event) => endDrag(event, true));
  pane.addEventListener('pointercancel', (event) => endDrag(event, false));
  pane.addEventListener('dblclick', (event) => {
    const hit = form ? entryAt(point(event)) : null;
    if (hit) toCode(hit.name);
  });

  /* ---- the keys on the form ----------------------------------------------------------------------------------------- */

  /** The arrows go through the controls as they are written: up and down to the one before and after, left to the holder, right into it. */
  function walk(arrow) {
    const at = selected.length ? entries.indexOf(entryOf(selected[selected.length - 1])) : -1;
    let next = null;
    if (at < 0) next = entries[0];
    else if (arrow === 'ArrowUp') next = entries[at - 1];
    else if (arrow === 'ArrowDown') next = entries[at + 1];
    else if (arrow === 'ArrowLeft') next = parentOf(entries[at]);
    else next = entries.find((e) => parentOf(e) === entries[at]);
    if (next) select([next.name]);
  }

  pane.addEventListener('keydown', (event) => {
    const isCommand = event.ctrlKey || event.metaKey;
    const letter = lower(event.key);
    let isTaken = true;
    if (event.key === 'Escape') endDrag(null, false);
    else if (!form) isTaken = false;
    else if (event.key === 'Delete' || event.key === 'Backspace') removeSelected();
    else if (isCommand && letter === 'c') copy();
    else if (isCommand && letter === 'x') { if (copy()) removeSelected(); }
    else if (isCommand && letter === 'v') paste();
    else if (isCommand && letter === 'z') { if (event.shiftKey) redo(app.view); else undo(app.view); refresh(); }
    else if (isCommand && letter === 'y') { redo(app.view); refresh(); }
    else if (event.key === 'F2') rename();
    else if (event.key === 'Enter' && selected.length) toCode(selected[0]);
    else if (/^Arrow/.test(event.key) && !isCommand) walk(event.key);
    else isTaken = false;
    if (!isTaken) return;
    event.preventDefault();
    event.stopPropagation();
  });

  new ResizeObserver(() => { if (!drag) drawMarks(); }).observe(stage);

  /* ---- the toolbox ------------------------------------------------------------------------------------------------------- */

  /** A type dragged from the toolbox onto the form. A press that does not move does nothing; a double click puts the type where the selection is. */
  function dragTool(event, type, node) {
    if (event.button !== 0 || !form) return;
    let target = null;
    let moved = false;
    const from = { x: event.clientX, y: event.clientY };
    node.setPointerCapture(event.pointerId);
    busy = true;
    const move = (e) => {
      if (!moved && Math.abs(e.clientX - from.x) < DRAG_START && Math.abs(e.clientY - from.y) < DRAG_START) return;
      moved = true;
      const at = point(e);
      target = at.inside && drawn ? targetFor(at, [type], [], null) : null;
      drawDrop(target);
    };
    const end = (e) => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', end);
      node.removeEventListener('pointercancel', end);
      busy = false;
      drawMarks();
      if (e.type !== 'pointerup' || !target) return;
      const to = target;
      perform((step) => step(D.add(project(), key, form.name, { type, parent: to.holder.name, before: to.kind === 'cell' ? '' : to.before, cell: to.kind === 'cell' ? to.cell : undefined })));
      pane.focus();
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }

  function drawTools() {
    const groups = new Map();
    D.offers(project(), form.name).forEach((symbol) => {
      const about = D.about(project(), symbol.name);
      if (!about) return;
      const group = about.isOwn ? 'This program' : about.group;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(about);
    });
    const picture = JSON.stringify(Array.from(groups, ([group, list]) => [group, list.map((about) => about.name)]));
    if (picture === toolsShown) return;
    toolsShown = picture;
    tools.replaceChildren(...Array.from(groups, ([group, list]) => el('div', { class: 'ds-group' },
      el('div', { class: 'ds-group-name', text: group }),
      el('div', { class: 'ds-tool-list' }, list.map((about) => {
        const tool = el('button', { class: 'ds-tool', title: about.description || about.name, dataset: { type: about.name }, text: about.name, onDblclick: () => addInto(about.name), onKeydown: (e) => { if (e.key === 'Enter') addInto(about.name); } });
        tool.addEventListener('pointerdown', (event) => dragTool(event, about.name, tool));
        return tool;
      })))));
  }

  /* ---- the controls as a tree ----------------------------------------------------------------------------------------------- */

  function drawTree() {
    tree.replaceChildren(...entries.map((entry) => {
      const row = el('div', {
        class: 'row' + (isSelected(entry.name) ? ' on' : '') + (entry.isOwn ? '' : ' dim'), tabindex: '0', dataset: { name: entry.name },
        title: entry.isOwn ? '' : 'From ' + entry.node.file,
        onClick: (e) => select(e.ctrlKey || e.metaKey ? (isSelected(entry.name) ? selected.filter((n) => !same(n, entry.name)) : selected.concat(entry.name)) : [entry.name]),
        onDblclick: () => toCode(entry.name),
        onKeydown: (e) => { if (e.key === 'Enter') select([entry.name]); }
      }, el('span', { class: 'name', text: entry.name }), el('span', { class: 'dim', text: entry.isRoot ? form.kind : entry.type }));
      row.style.paddingLeft = (8 + entry.depth * 14) + 'px';
      return row;
    }));
  }

  /* ---- the properties ------------------------------------------------------------------------------------------------------------ */

  function shownText(value) {
    if (value === undefined || value === null) return '';
    return Array.isArray(value) ? value.join(', ') : String(value);
  }

  /** What was typed for a property, as a value. Nothing typed is undefined: the line is taken away. */
  function typed(text, property) {
    if (text.trim() === '') return undefined;
    if (NUMBER_TYPES.test(property.type)) {
      if (isNaN(Number(text))) throw new Error(property.name + ' takes a number.');
      return Number(text);
    }
    if (/^array$/i.test(property.type)) return text.split(',').map((item) => item.trim());
    if (/^string$/i.test(property.type)) return text;
    return /^-?\d+(\.\d+)?$/.test(text.trim()) ? Number(text) : text;
  }

  /** The editor of one property: a tick, a list of choices, or a box to type in. */
  function editorOf(property, written, names) {
    const current = written ? written.value : property.default;
    const label = property.name;
    if (written && !written.isFixed) {
      // Worked out when the program runs: shown as it is written, and left alone unless something else is typed.
      const worked = '= ' + written.text;
      return el('input', { type: 'text', spellcheck: 'false', 'aria-label': label, value: worked, title: 'Worked out when the program runs', onChange: (e) => { if (e.target.value !== worked) commit(e.target.value); } });
    }
    function commit(text) {
      try {
        setProperty(names, property, typed(text, property));
      } catch (error) {
        toast(error.message);
        refresh();
      }
    }
    if (/^boolean$/i.test(property.type)) return el('input', { type: 'checkbox', 'aria-label': label, checked: current === true, onChange: (e) => setProperty(names, property, e.target.checked) });
    if (property.choices && property.choices.length) {
      const list = el('select', { 'aria-label': label, onChange: (e) => setProperty(names, property, e.target.value) },
        property.choices.map((choice) => new Option(String(choice), String(choice))));
      list.value = shownText(current);
      return list;
    }
    const box = el('input', { type: 'text', spellcheck: 'false', 'aria-label': label, onChange: (e) => commit(e.target.value), onKeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
    box.value = shownText(current);
    return box;
  }

  function drawSheet() {
    const chosenEntries = selected.map(entryOf).filter(Boolean);
    const first = chosenEntries[0];
    if (!first) return sheet.replaceChildren(empty('Select a control on the form to see its properties.'));
    const about = aboutOf(first);
    if (!about) return sheet.replaceChildren(empty('Nothing is known of ' + typeOf(first) + '.'));
    const isOne = chosenEntries.length === 1;
    const canChange = chosenEntries.every((entry) => entry.isOwn);
    const names = chosenEntries.map((entry) => entry.name);
    const others = chosenEntries.slice(1).map((entry) => {
      const other = aboutOf(entry);
      return other ? other.properties.map((p) => lower(p.name)) : [];
    });
    const rows = [el('div', { class: 'ds-what' }, el('span', { class: 'name', text: isOne ? first.name : names.length + ' controls' }), el('span', { class: 'dim', text: isOne ? (first.isRoot ? form.kind : about.name) : '' }))];
    if (!canChange) rows.push(empty('Declared in ' + first.node.file + ', and changed there.'));
    if (isOne && canChange) {
      const box = el('input', { type: 'text', spellcheck: 'false', 'aria-label': 'Name', onChange: (e) => { if (e.target.value.trim() && e.target.value.trim() !== first.name) renameTo(first, e.target.value); else e.target.value = first.name; }, onKeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
      box.value = first.name;
      rows.push(el('label', { class: 'ds-prop set' }, el('span', { class: 'name', text: '(Name)' }), box));
    }
    const measures = first.isRoot ? [] : measuresOf(parentOf(first));
    const groups = new Map();
    about.properties.forEach((property) => {
      if (property.isPlace && !measures.includes(lower(property.name))) return;
      if (!others.every((list) => list.includes(lower(property.name)))) return;
      const group = property.isOwn ? 'Declared in ' + about.name : property.group;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(property);
    });
    groups.forEach((list, group) => {
      rows.push(el('div', { class: 'ds-group-name', text: group }));
      list.forEach((property) => {
        const written = first.node.properties.find((p) => same(p.name, property.name)) || null;
        const editor = editorOf(property, written, names);
        editor.disabled = !canChange;
        rows.push(el('div', { class: 'ds-prop' + (written ? ' set' : ''), title: property.description, dataset: { property: property.name } },
          el('span', { class: 'name', text: property.name }), editor,
          written && canChange ? el('button', { class: 'ds-clear', title: 'Back to the usual value', 'aria-label': 'Clear ' + property.name, onClick: () => setProperty(names, property, undefined), text: '×' }) : el('span', { class: 'ds-clear' })));
      });
    });
    if (isOne && about.events.length) {
      app.kit.knowing(app.view.state);
      const object = project().objects(key).find((o) => o.block === form.name && same(o.name, first.name));
      rows.push(el('div', { class: 'ds-group-name', text: 'Events' }));
      about.events.forEach((event) => {
        const item = object && object.items.find((i) => i.event && same(i.name, event.name));
        const isHandled = !!(item && item.line);
        // Beside the event, the procedure that handles it. A click anywhere on the line goes to it.
        const handler = isHandled ? object.prefix + '_' + event.name : '';
        rows.push(el('div', { class: 'ds-event-line', title: event.description, onClick: () => toCode(first.name, event.name) },
          el('button', { class: 'ds-event' + (isHandled ? ' set' : ''), dataset: { event: event.name }, text: event.name }),
          el('span', { class: 'ds-handler', dataset: { handler: event.name }, text: handler })));
      });
    }
    sheet.replaceChildren(...rows);
  }

  function drawSide() {
    if (!form) {
      toolsShown = '';
      const none = app.active && app.active.basic && !open && D.forms(project(), app.active.key).length
        ? 'The form is hidden. Show it with the button beside the code.'
        : 'Open a file with a Page or Control block to design it.';
      tools.replaceChildren(empty(none));
      tree.replaceChildren();
      sheet.replaceChildren();
      return;
    }
    drawTools();
    drawTree();
    drawSheet();
  }

  return {
    element,
    side: { element: sideElement, refresh: drawSide, focus() { const tool = tools.querySelector('button'); if (tool) tool.focus(); } },
    refresh, soon, moved, setOpen, rename,
    isOpen: () => open,
    hasFocus: () => app.root.activeElement === pane,
    /** For whoever looks from outside: the names selected, and where a control is in the window. */
    selection: () => selected.slice(),
    select,
    rectOf: (name) => { const entry = entryOf(name); return entry && entry.control && drawn ? drawn.view.rectOf(entry.control) : null; }
  };
}
