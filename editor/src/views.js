/*
 * The views at the side (explorer, search, outline, reference) and under the text (problems, output).
 * Each is made with the app (workbench.js) and returns { element, refresh(), focus() }.
 */
import { el } from './ui.js';

const B = globalThis.BasicScript;

export const baseName = (key) => String(key).split(/[\\/]/).pop();

/** Where a file is, for the lines of a list: its folder as the open folder sees it. */
export function shortPath(app, key) {
  if (app.folder && key.startsWith(app.folder)) return key.slice(app.folder.length).replace(/^[\\/]/, '');
  return /[\\/]/.test(key) ? key : key;
}

function empty(text) {
  return el('div', { class: 'empty', text });
}

/* ---- Explorer ------------------------------------------------------------------------------- */

export function explorerView(app) {
  const element = el('div', { class: 'view explorer' });
  const expanded = new Set();

  async function branch(folder, depth) {
    let entries = [];
    try {
      entries = await app.host.list(folder);
    } catch (error) {
      return [empty(String(error.message || error))];
    }
    const rows = [];
    for (const entry of entries) {
      const open = entry.dir && expanded.has(entry.path);
      const row = el('div', {
        class: 'row' + (app.active && app.active.key === entry.path ? ' on' : ''), style: 'padding-left:' + (8 + depth * 14) + 'px', tabindex: '0', role: 'treeitem',
        onClick: () => {
          if (entry.dir) { if (expanded.has(entry.path)) expanded.delete(entry.path); else expanded.add(entry.path); refresh(); }
          else app.openPath(entry.path);
        },
        onKeydown: (e) => { if (e.key === 'Enter') row.click(); },
        onContextmenu: (e) => {
          e.preventDefault();
          app.popups.contextMenu(e.clientX, e.clientY, [
            entry.dir ? { label: 'New File…', run: () => app.newFileIn(entry.path) } : null,
            entry.dir ? null : { label: 'Rename…', run: () => app.renameFile(entry.path) },
            entry.dir ? null : { label: 'Delete', run: () => app.deleteFile(entry.path) },
            app.host.reveal ? { label: 'Reveal in File Manager', run: () => app.host.reveal(entry.path) } : null
          ].filter((x, i, a) => x || (i > 0 && i < a.length - 1 && a[i - 1] && a[i + 1])));
        }
      }, el('span', { class: 'twisty', text: entry.dir ? (open ? '▾' : '▸') : '' }), el('span', { class: 'name', text: entry.name }));
      row.dataset.path = entry.path;
      rows.push(row);
      if (open) rows.push(...await branch(entry.path, depth + 1));
    }
    return rows;
  }

  async function refresh() {
    const header = el('div', { class: 'view-head' },
      el('span', { text: app.folder ? baseName(app.folder).toUpperCase() : 'EXPLORER' }),
      el('span', { class: 'actions' },
        el('button', { title: 'New file', 'aria-label': 'New file', onClick: () => app.newFileIn(app.folder), disabled: !app.folder, text: '＋' }),
        el('button', { title: 'Refresh', 'aria-label': 'Refresh', onClick: () => app.reloadFolder(), disabled: !app.folder, text: '↻' })));
    if (!app.folder) {
      element.replaceChildren(header, el('div', { class: 'empty' },
        el('p', { text: 'No folder is open. A folder is one program: its files see each other.' }),
        el('button', { class: 'primary', onClick: () => app.command('folder.open'), text: 'Open Folder' })),
        el('div', { class: 'view-head sub', text: 'OPEN FILES' }), ...app.docs.map((d) => el('div', { class: 'row' + (d === app.active ? ' on' : ''), tabindex: '0', onClick: () => app.activate(d) }, el('span', { class: 'name', text: d.name }))));
      return;
    }
    const rows = await branch(app.folder, 0);
    element.replaceChildren(header, el('div', { class: 'tree', role: 'tree' }, rows.length ? rows : empty('No BASIC files here yet.')));
  }

  return { element, refresh, focus() { const row = element.querySelector('.row'); if (row) row.focus(); } };
}

/* ---- Search in files ------------------------------------------------------------------------------- */

export function searchView(app) {
  const input = el('input', { type: 'search', placeholder: 'Find in all files', spellcheck: 'false', 'aria-label': 'Find in files' });
  const replacement = el('input', { type: 'text', placeholder: 'Replace with', spellcheck: 'false', 'aria-label': 'Replace with' });
  const replaceAll = el('button', { onClick: () => replace(), text: 'Replace All', title: 'Replaces in every file; nothing is saved until you save' });
  const caseBox = el('input', { type: 'checkbox', id: 'search-case' });
  const wordBox = el('input', { type: 'checkbox', id: 'search-word' });
  const results = el('div', { class: 'results' });
  const element = el('div', { class: 'view search' },
    el('div', { class: 'view-head', text: 'SEARCH' }),
    el('div', { class: 'form' }, input, el('div', { class: 'replace' }, replacement, replaceAll),
      el('label', { for: 'search-case' }, caseBox, ' Match case'), el('label', { for: 'search-word' }, wordBox, ' Whole word')),
    results);

  /** What is searched for, as a pattern that finds every place, or null. */
  function wanted() {
    const text = input.value;
    if (!text) return null;
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(wordBox.checked ? '\\b' + escaped + '\\b' : escaped, caseBox.checked ? 'g' : 'gi');
  }

  async function replace() {
    const pattern = wanted();
    if (!pattern) return;
    const edits = [];
    app.program.names().forEach((key) => {
      for (const found of app.program.text(key).matchAll(pattern)) edits.push({ file: key, from: found.index, to: found.index + found[0].length, insert: replacement.value });
    });
    if (!edits.length) return app.popups.toast('No results.');
    const files = await app.applyEdits(edits, 'input.replace');
    if (files) app.popups.toast('Replaced ' + edits.length + ' in ' + files + (files === 1 ? ' file' : ' files') + '. Save All keeps it.');
    refresh();
  }

  function refresh() {
    const pattern = wanted();
    replaceAll.disabled = !pattern;
    if (!pattern) return results.replaceChildren(empty('Type to search every file of the program.'));
    const groups = [];
    let total = 0;
    app.program.names().forEach((key) => {
      const lines = app.program.text(key).split('\n');
      const hits = [];
      lines.forEach((line, i) => {
        pattern.lastIndex = 0;
        const found = pattern.exec(line);
        if (found) hits.push({ line: i + 1, column: found.index + 1, text: line.trim().slice(0, 160) });
      });
      if (hits.length) { groups.push({ key, hits }); total += hits.length; }
    });
    if (!total) return results.replaceChildren(empty('No results.'));
    results.replaceChildren(el('div', { class: 'summary', text: total + ' results in ' + groups.length + ' files' }),
      ...groups.map((g) => el('div', { class: 'group' },
        el('div', { class: 'file', text: shortPath(app, g.key), title: g.key }),
        g.hits.slice(0, 200).map((h) => el('div', { class: 'hit', tabindex: '0', onClick: () => app.openKey(g.key, { line: h.line, column: h.column }) },
          el('span', { class: 'ln', text: String(h.line) }), el('span', { text: h.text }))))));
  }
  let timer = null;
  [input, caseBox, wordBox].forEach((n) => n.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 150); }));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') refresh(); });
  refresh();
  return { element, refresh, focus() { input.focus(); input.select(); } };
}

/* ---- Outline ------------------------------------------------------------------------------------------ */

const OUTLINE_KINDS = new Set(['class', 'interface', 'enum', 'type', 'sub', 'function', 'property']);
const GLYPH = { class: 'C', interface: 'I', enum: 'E', type: 'T', sub: 'S', function: 'ƒ', property: 'P' };

/** The named blocks of a file: [{ name, kind, line, depth, access }]. */
export function symbolsOf(program, key) {
  const outline = program.project.outline(key);
  if (!outline) return [];
  const list = [];
  outline.blocks.forEach((block) => {
    if (!OUTLINE_KINDS.has(block.kind) || !block.name) return;
    let depth = 0;
    for (let p = block.parent; p; p = p.parent) if (OUTLINE_KINDS.has(p.kind)) depth++;
    list.push({ name: block.name, kind: block.kind, line: block.line, depth, symbol: block.symbol, block });
  });
  return list.sort((a, b) => a.line - b.line);
}

export function outlineView(app) {
  const list = el('div', { class: 'tree' });
  const element = el('div', { class: 'view outline' }, el('div', { class: 'view-head', text: 'OUTLINE' }), list);
  function refresh() {
    const doc = app.active;
    if (!doc || !doc.basic) return list.replaceChildren(empty('Open a BASIC file to see what is in it.'));
    app.kit.knowing(app.currentState());
    const symbols = symbolsOf(app.program, doc.key);
    if (!symbols.length) return list.replaceChildren(empty('Nothing declared yet.'));
    list.replaceChildren(...symbols.map((s) => el('div', {
      class: 'row', tabindex: '0', style: 'padding-left:' + (8 + s.depth * 14) + 'px', title: B.Project.titleOf ? s.name : '',
      onClick: () => app.openKey(doc.key, { line: s.line }), onKeydown: (e) => { if (e.key === 'Enter') e.target.click(); }
    }, el('span', { class: 'glyph k-' + s.kind, text: GLYPH[s.kind] }), el('span', { class: 'name', text: s.name }),
    el('span', { class: 'dim', text: s.symbol && s.symbol.type && s.symbol.kind !== 'class' ? ' As ' + s.symbol.type : '' }))));
  }
  return { element, refresh, focus() { const row = list.querySelector('.row'); if (row) row.focus(); } };
}

/* ---- Reference ------------------------------------------------------------------------------------------- */

export function referenceView(app) {
  const input = el('input', { type: 'search', placeholder: 'Search the built-in functions and classes', spellcheck: 'false', 'aria-label': 'Search the reference' });
  const list = el('div', { class: 'tree' });
  const detail = el('div', { class: 'detail' });
  const element = el('div', { class: 'view reference' }, el('div', { class: 'view-head', text: 'REFERENCE' }), el('div', { class: 'form' }, input), list, detail);

  const sign = (f) => f.name + '(' + f.params.map((p) => (p.list ? 'ParamArray ' : p.optional ? 'Optional ' : '') + p.name + (p.type && p.type !== 'Variant' ? ' As ' + p.type : '')).join(', ') + ')' + (f.type ? ' As ' + f.type : '');

  function show(entry, kind) {
    const rows = [el('div', { class: 'title', text: kind === 'class' ? 'Class ' + entry.name : sign(entry) }), el('div', { class: 'about', text: entry.description })];
    if (kind === 'class') {
      entry.members.forEach((m) => rows.push(el('div', { class: 'member' }, el('code', { text: (m.kind === 'method' || m.kind === 'function') ? sign(m) : m.name + (m.type ? ' As ' + m.type : '') }), el('div', { class: 'about', text: m.description }))));
    } else {
      rows.push(el('button', { onClick: () => app.insertText(entry.name), text: 'Insert' }));
    }
    detail.replaceChildren(...rows);
  }

  function refresh() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (e) => words.every((w) => (e.name + ' ' + e.description).toLowerCase().includes(w));
    const functions = Array.from(B.help.functions.values()).filter(fits).sort((a, b) => a.name.localeCompare(b.name));
    const classes = Array.from(B.help.classes.values()).filter(fits).sort((a, b) => a.name.localeCompare(b.name));
    const row = (e, kind) => el('div', { class: 'row', tabindex: '0', onClick: () => show(e, kind), onDblclick: () => app.insertText(e.name), onKeydown: (ev) => { if (ev.key === 'Enter') show(e, kind); } },
      el('span', { class: 'glyph k-' + (kind === 'class' ? 'class' : 'function'), text: kind === 'class' ? 'C' : 'ƒ' }), el('span', { class: 'name', text: e.name }), el('span', { class: 'dim', text: e.type ? ' As ' + e.type : '' }));
    list.replaceChildren(...classes.map((c) => row(c, 'class')), ...functions.map((f) => row(f, 'function')));
    if (!list.children.length) list.replaceChildren(empty('Nothing of that name.'));
  }
  input.addEventListener('input', refresh);
  refresh();
  return { element, refresh() {}, focus() { input.focus(); input.select(); }, show, find(name) {
    const key = name.toLowerCase();
    const f = B.help.functions.get(key);
    const c = B.help.classes.get(key);
    if (f) show(f, 'function'); else if (c) show(c, 'class');
  } };
}

/* ---- Problems --------------------------------------------------------------------------------------------- */

export function problemsView(app) {
  const element = el('div', { class: 'list problems' });
  function refresh() {
    const groups = [];
    app.problems.forEach((list, key) => { if (list.length) groups.push({ key, list }); });
    if (!groups.length) return element.replaceChildren(empty('No problems found in the program.'));
    element.replaceChildren(...groups.map((g) => el('div', { class: 'group' },
      el('div', { class: 'file', text: baseName(g.key) + '  ', title: g.key }, el('span', { class: 'dim', text: g.list.length + ' problem' + (g.list.length === 1 ? '' : 's') })),
      g.list.map((p) => el('div', { class: 'hit', tabindex: '0', onClick: () => app.openKey(g.key, { line: p.line, column: p.column }), onKeydown: (e) => { if (e.key === 'Enter') e.target.click(); } },
        el('span', { class: 'sev', text: '✖' }), el('span', { text: p.message }), el('span', { class: 'dim', text: ' [' + p.line + ':' + p.column + ']' }))))));
  }
  return { element, refresh, focus() {} };
}

/* ---- References -------------------------------------------------------------------------------------------- */

export function referencesView(app) {
  const element = el('div', { class: 'list problems references' }, empty('Shift+F12 on a name lists where it is used.'));
  function set(name, places) {
    const groups = new Map();
    places.forEach((p) => { if (!groups.has(p.file)) groups.set(p.file, []); groups.get(p.file).push(p); });
    element.replaceChildren(el('div', { class: 'empty', text: places.length + (places.length === 1 ? ' place' : ' places') + ' for ' + name }),
      ...Array.from(groups, ([file, list]) => el('div', { class: 'group' },
        el('div', { class: 'file', text: shortPath(app, file), title: file }),
        list.map((p) => el('div', { class: 'hit', tabindex: '0', onClick: () => app.openKey(file, { line: p.line, column: p.column }), onKeydown: (e) => { if (e.key === 'Enter') e.target.click(); } },
          el('span', { class: 'ln', text: String(p.line) }), el('span', { text: p.text }),
          p.unsure ? el('span', { class: 'dim', text: ' (perhaps: the type before the dot is not known)' }) : null)))));
  }
  return { element, set, refresh() {}, focus() {} };
}

/* ---- Debug ----------------------------------------------------------------------------------------------------- */

const REASONS = { stop: 'Stopped at a Stop statement', breakpoint: 'Stopped at a breakpoint', step: 'Stepped', pause: 'Paused', error: 'Stopped on an error' };

export function debugView(app) {
  const button = (command, label, title) => el('button', { 'data-command': command, title, onClick: () => app.command(command), text: label });
  const bar = el('div', { class: 'debug-bar' },
    button('debug.continue', '▶ Continue', 'F5'), button('debug.stepOver', '↷ Over', 'F10'), button('debug.stepInto', '↓ Into', 'F11'),
    button('debug.stepOut', '↑ Out', 'Shift+F11'), button('debug.pause', '⏸ Pause', 'F6'), button('run.stop', '■ Stop', 'Shift+F5'),
    el('span', { class: 'dim state' }));
  const stack = el('div', { class: 'tree debug-stack' });
  const variables = el('div', { class: 'tree debug-variables' });
  const element = el('div', { class: 'list problems debug' }, bar, el('div', { class: 'debug-columns' }, stack, variables));
  const opened = new Set();       // what was opened, by its path of names, so that it stays open from step to step
  let drawn = 0;

  function row(v, depth, path) {
    const open = v.ref !== null && opened.has(path);
    const twisty = el('span', { class: 'twisty', text: v.ref === null ? '' : open ? '▾' : '▸' });
    const node = el('div', {
      class: 'row variable', style: 'padding-left:' + (8 + depth * 14) + 'px', tabindex: '0', title: v.type,
      onClick: async () => {
        if (v.ref === null) return;
        if (opened.has(path)) opened.delete(path); else opened.add(path);
        refresh();
      },
      onKeydown: (e) => { if (e.key === 'Enter') node.click(); }
    }, twisty, el('span', null, el('span', { class: 'name', text: v.name }), el('span', { class: 'dim', text: ' = ' }), el('span', { class: 'value', text: v.value })));
    return node;
  }

  async function rows(items, depth, path) {
    const list = [];
    for (const v of items) {
      const at = path + '/' + v.name;
      list.push(row(v, depth, at));
      if (v.ref !== null && opened.has(at)) list.push(...await rows((await app.ask('expand', { ref: v.ref })) || [], depth + 1, at));
    }
    return list;
  }

  async function refresh() {
    const at = app.paused;
    const turn = ++drawn;
    bar.querySelectorAll('button').forEach((b) => {
      const command = b.dataset.command;
      b.disabled = command === 'run.stop' ? !app.running : command === 'debug.pause' ? !app.running || !!at : !at;
    });
    bar.querySelector('.state').textContent = at ? REASONS[at.reason] + (at.message ? ' — ' + at.message : '') : app.running ? 'Running' : 'Not running. Click beside a line number, or press F9, to stop there.';
    if (!at) {
      stack.replaceChildren();
      variables.replaceChildren();
      return;
    }
    stack.replaceChildren(...at.stack.map((f, i) => el('div', {
      class: 'row' + (i === at.frame ? ' on' : ''), tabindex: '0', onClick: () => app.goToFrame(i), onKeydown: (e) => { if (e.key === 'Enter') app.goToFrame(i); }
    }, el('span', { class: 'name', text: f.procedure }), el('span', { class: 'dim', text: baseName(f.script) + ':' + f.line }))));
    const groups = (await app.ask('variables', { frame: at.frame })) || [];
    const list = [];
    for (const group of groups) {
      list.push(el('div', { class: 'view-head', text: group.scope.toUpperCase() }), ...await rows(group.items, 0, group.scope));
    }
    // A step may have gone by while the answers came.
    if (turn === drawn) variables.replaceChildren(...(list.length ? list : [empty('No variables here.')]));
  }

  return { element, refresh, focus() {} };
}

/* ---- Output --------------------------------------------------------------------------------------------------- */

export function outputView(app) {
  const element = el('div', { class: 'list output', tabindex: '0', role: 'log', 'aria-live': 'off' });
  let pinned = true;
  element.addEventListener('scroll', () => { pinned = element.scrollTop + element.clientHeight >= element.scrollHeight - 8; });

  function append(nodes) {
    element.append(...nodes);
    while (element.childElementCount > 5000) element.firstChild.remove();
    if (pinned) element.scrollTop = element.scrollHeight;
  }

  /** The text of a message with "file:line" parts made into links. */
  function link(key, line, column, text) {
    if (!app.openKey) return el('span', { text: text || (baseName(key) + ':' + line) });     // the Runner has no editor
    return el('a', { href: '#', class: 'where', onClick: (e) => { e.preventDefault(); app.openKey(key, { line, column }); }, text: text || (baseName(key) + ':' + line) });
  }

  return {
    element,
    refresh() {},
    focus() { element.focus(); },
    clear() { element.replaceChildren(); },
    info(text, cls) { append([el('div', { class: 'line ' + (cls || 'info'), text })]); },
    print(lines) { append(lines.map((line) => el('div', { class: 'line', text: line === '' ? ' ' : line }))); },
    failure(message) {
      const nodes = [];
      message.errors.forEach((e) => {
        const prefix = message.kind === 'runtime' ? 'Error ' + e.number + ': ' : '';
        nodes.push(el('div', { class: 'line error' }, e.script ? link(e.script, e.line, e.column) : null, e.script ? ' ' : null, prefix + e.message));
      });
      (message.stack || []).slice(1).forEach((f) => nodes.push(el('div', { class: 'line stack' }, 'at ' + f.procedure + ' (', link(f.script, f.line), ')')));
      append(nodes);
    }
  };
}

/* ---- Welcome ------------------------------------------------------------------------------------------------------- */

export function welcome(app) {
  const recent = app.store.recent.slice(0, 8);
  return el('div', { class: 'welcome-box' },
    el('h1', { text: 'BasicScript Editor' }),
    el('p', { class: 'dim', text: 'BasicScript ' + B.version + ' — a Visual Basic 5 style language that runs inside JavaScript.' }),
    el('div', { class: 'actions' },
      el('button', { class: 'primary', onClick: () => app.command('file.new'), text: 'New File' }),
      el('button', { onClick: () => app.command('file.open'), text: 'Open File…' }),
      el('button', { onClick: () => app.command('folder.open'), text: 'Open Folder…' }),
      el('button', { onClick: () => app.command('palette.open'), text: 'Command Palette' })),
    recent.length ? el('div', { class: 'recent' }, el('h2', { text: 'Recent' }), recent.map((r) => el('a', { href: '#', onClick: (e) => { e.preventDefault(); r.dir ? app.openFolder(r.path) : app.openPath(r.path); }, text: (r.dir ? '📁 ' : '') + baseName(r.path), title: r.path }))) : null,
    el('div', { class: 'keys' }, el('h2', { text: 'Keys' }),
      [['Ctrl+Space', 'Complete'], ['Ctrl+Shift+Space', 'Parameter help'], ['F12 / Ctrl+Click', 'Go to definition'], ['Shift+F12', 'Find all references', 'go.references'], ['F2', 'Rename symbol'], ['Ctrl+P', 'Go to file'], ['Ctrl+Shift+O', 'Go to symbol'], ['Ctrl+Shift+P', 'Commands'], ['Shift+Alt+F', 'Format'], ['F5', 'Run / Continue', 'run.start'], ['F9', 'Breakpoint', 'debug.toggle'], ['F10 / F11', 'Step over / into', 'debug.stepOver']]
        .filter(([, , command]) => !command || app.allowed(command))
        .map(([k, v]) => el('div', null, el('kbd', { text: k }), ' ' + v))));
}
