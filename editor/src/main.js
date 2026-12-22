/*
 * BasicScript Editor: the window. Files and tabs, commands, the panels and running a program.
 * The text itself is editor.js; what is known of the language is lang/*.js, through program.js.
 */
import { EditorView } from '@codemirror/view';
import { Text } from '@codemirror/state';
import { openSearchPanel, closeSearchPanel, replaceNext } from '@codemirror/search';
import { nextDiagnostic, previousDiagnostic } from '@codemirror/lint';
import { toggleComment } from '@codemirror/commands';
import { createKit } from './editor.js';
import { Program } from './program.js';
import { Lists } from './lists.js';
import { HOST_FILE, normalize } from './host-api.js';
import { el, quickPick, contextMenu, toast } from './ui.js';
import { SCHEMA, loadSettings, saveSettings } from './settings.js';
import { explorerView, searchView, outlineView, referenceView, referencesView, problemsView, outputView, welcome, symbolsOf, baseName } from './views.js';

const B = globalThis.BasicScript;
const host = window.host;
const SOURCE = /\.(bas|cls|bs)$/i;

const app = {
  host, program: null, kit: null, view: null, store: null, docs: [], active: null, folder: null,
  problems: new Map(), hostProblems: [], views: {}, side: 'explorer', panel: 'output', worker: null, running: false
};

const $ = (id) => document.getElementById(id);
const settings = () => app.store.values;
const isUntitled = (doc) => !doc.path;

/* ---- settings and looks ------------------------------------------------------------------------ */

function persist() {
  app.store.session = {
    folder: app.folder, files: app.docs.filter((d) => d.path).map((d) => d.path), active: app.active && app.active.path,
    side: app.side, sideOpen: !$('sidebar').hidden, panel: app.panel, panelOpen: !$('panel').hidden,
    sideWidth: $('sidebar').offsetWidth, panelHeight: $('panel').offsetHeight
  };
  return saveSettings(host, app.store);
}
let persistTimer = null;
const persistSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 500); };

function applyLooks() {
  const s = settings();
  const dark = s.theme === 'Dark' || (s.theme === 'System' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--code-size', s.fontSize + 'px');
  app.program.setOptions({ tabs: s.indentWith === 'Tabs', width: s.indentWidth, indentCase: s.indentCase });
  if (app.view) app.view.dispatch({ effects: app.kit.reconfigure(s) });
  app.docs.forEach((d) => { if (d !== app.active) d.state = d.state.update({ effects: app.kit.reconfigure(s) }).state; });
  drawStatus();
}

function change(key, value) {
  app.store.values[key] = value;
  applyLooks();
  persistSoon();
}

/* ---- documents --------------------------------------------------------------------------------------- */

let untitledCount = 0;

function makeDoc({ path, name, text, eol, mtime }) {
  const basic = !path || SOURCE.test(path);
  const key = path || name;
  if (basic) app.program.set(key, text);          // a file that is not BASIC (host.json) is not part of the program
  const state = app.kit.createState(key, text, basic);
  return { key, path: path || null, name: name || baseName(path), basic, eol: eol || 'lf', state, savedDoc: Text.of(text.split('\n')), mtime: mtime || 0, scroll: 0 };
}

const currentState = () => (app.view ? app.view.state : app.active.state);
app.currentState = currentState;

/** The state of a document: the live one if it is on screen. */
const stateOf = (doc) => (doc === app.active ? app.view.state : doc.state);
const textOf = (doc) => stateOf(doc).doc.toString();
const isDirty = (doc) => !stateOf(doc).doc.eq(doc.savedDoc);

function activate(doc) {
  // The view holds the live state, also when "doc" is the one on screen already: it must be kept before it is set again.
  if (app.active && app.view) {
    app.active.state = app.view.state;
    app.active.scroll = app.view.scrollDOM.scrollTop;
  }
  app.active = doc;
  $('welcome').hidden = !!doc;
  $('editor').hidden = !doc;
  $('lists').hidden = !doc;
  if (doc) {
    app.view.setState(doc.state);
    app.view.dispatch({ effects: app.kit.reconfigure(settings()) });
    requestAnimationFrame(() => { app.view.scrollDOM.scrollTop = doc.scroll; });
    app.view.focus();
    app.lists.draw();
  } else {
    // Nothing is open. The view must not go on holding the last file: anything that looked at it would put it back in the program.
    app.view.setState(app.kit.createState('untitled-0', '', false));
    $('welcome').replaceChildren(welcome(app));
  }
  drawTabs();
  drawStatus();
  refreshView('outline');
  document.title = (doc ? doc.name + ' — ' : '') + 'BasicScript Editor';
  persistSoon();
}
app.activate = activate;

function open(key, where) {
  const doc = app.docs.find((d) => d.key === key);
  if (!doc) return false;
  activate(doc);
  if (where && where.line) {
    const state = app.view.state;
    const line = state.doc.line(Math.max(1, Math.min(where.line, state.doc.lines)));
    const from = where.from !== undefined ? where.from : line.from + (where.column ? Math.min(where.column - 1, line.length) : /^\s*/.exec(line.text)[0].length);
    app.kit.show(app.view, from, where.column ? undefined : line.to);
  }
  return true;
}

async function openPath(path, where) {
  if (open(path, where)) return;
  try {
    const file = await host.read(path);
    const doc = makeDoc({ path, text: file.text, eol: file.eol, mtime: file.mtime });
    app.docs.push(doc);
    remember(path, false);
    activate(doc);
    open(path, where);
  } catch (error) {
    toast('Could not open ' + baseName(path) + ': ' + (error.message || error));
  }
}
app.openPath = openPath;

/**
 * Changes places in several files at once: [{ file, from, to, insert }], with positions in the text the program has.
 * A file that is not open gets a tab, so that every change can be seen, undone and saved. Nothing is written to disk.
 * Gives the number of files changed, or 0 if one of them is no longer as the program has it.
 */
async function applyEdits(edits, userEvent) {
  const files = new Map();
  edits.forEach((e) => { if (!files.has(e.file)) files.set(e.file, []); files.get(e.file).push(e); });
  const planned = new Map(Array.from(files.keys(), (key) => [key, app.program.text(key)]));
  const docs = new Map();
  for (const key of files.keys()) {
    let doc = app.docs.find((d) => d.key === key);
    if (!doc) {
      try {
        const file = await host.read(key);
        doc = makeDoc({ path: key, text: file.text, eol: file.eol, mtime: file.mtime });
        app.docs.push(doc);
      } catch (error) {
        toast('Nothing changed: could not open ' + baseName(key) + '.');
        return 0;
      }
    }
    docs.set(key, doc);
  }
  for (const [key, doc] of docs) {
    if (textOf(doc) !== planned.get(key)) {
      drawTabs();
      scheduleCheck(0);
      toast('Nothing changed: ' + doc.name + ' had changed on disk. Try again.');
      return 0;
    }
  }
  docs.forEach((doc, key) => {
    const spec = { changes: files.get(key).map((e) => ({ from: e.from, to: e.to, insert: e.insert })), userEvent };
    if (doc === app.active) app.view.dispatch(spec);
    else {
      doc.state = doc.state.update(spec).state;
      doc.wasDirty = isDirty(doc);
      if (doc.basic) app.program.set(doc.key, doc.state.doc.toString());
      if (doc.key === hostKey()) applyHostApi(textOf(doc));
    }
  });
  if (!app.active && app.docs.length) activate(app.docs[0]);
  drawTabs();
  refreshView('explorer');
  scheduleCheck(0);
  return files.size;
}
app.applyEdits = applyEdits;

/* ---- names ------------------------------------------------------------------------------------------------- */

/** The position of the cursor in a BASIC file that the program knows, or null. */
function atCursor() {
  if (!app.active || !app.active.basic) return null;
  app.kit.knowing(app.view.state);
  return { key: app.active.key, position: app.view.state.selection.main.head };
}

async function renameSymbol() {
  const at = atCursor();
  if (!at) return;
  const project = app.program.project;
  const found = project.references(at.key, at.position);
  if (!found) return toast('There is no name here that the program declares.');
  const answer = await quickPick({ items: [], free: 'always', title: 'Rename ' + found.name, placeholder: 'New name', initial: found.name });
  if (!answer || !answer.value || answer.value === found.name) return;
  const result = project.rename(at.key, at.position, answer.value);
  if (result.error) {
    if (result.unsure) showReferences(found);
    return toast(result.error);
  }
  const files = await applyEdits(result.edits, 'rename');
  if (files) toast('Renamed ' + result.edits.length + (result.edits.length === 1 ? ' place in ' : ' places in ') + files + (files === 1 ? ' file' : ' files') + '. Save All keeps it.');
}

function showReferences(found) {
  const places = found.uses.map((u) => ({ ...u })).concat(found.unsure.map((u) => ({ ...u, unsure: true })));
  app.views.references.set(found.name, places.map((u) => {
    const outline = app.program.project.outline(u.file);
    const start = outline.lineStarts[u.line - 1];
    const end = outline.lineStarts[u.line] === undefined ? outline.text.length : outline.lineStarts[u.line] - 1;
    return { file: u.file, line: u.line, column: u.from - start + 1, unsure: !!u.unsure, text: outline.text.slice(start, end).trim().slice(0, 160) };
  }));
  showPanel('references', true);
}

function findReferences() {
  const at = atCursor();
  if (!at) return;
  const found = app.program.project.references(at.key, at.position);
  if (!found) return toast('There is no name here that the program declares.');
  showReferences(found);
}

/** A file of the program, open or not, as the editor goes to it. */
function openKey(key, where) {
  if (app.docs.some((d) => d.key === key)) return open(key, where);
  if (/^untitled/.test(key)) return false;
  return openPath(key, where);
}
app.openKey = openKey;
app.save = (doc, as) => save(doc || app.active, as);
app.closeDoc = (doc) => closeDoc(doc || app.active);
app.isDirty = isDirty;

function remember(path, dir) {
  const recent = app.store.recent.filter((r) => r.path !== path);
  recent.unshift({ path, dir });
  app.store.recent = recent.slice(0, 12);
  persistSoon();
}

function newFile(text) {
  untitledCount++;
  const doc = makeDoc({ path: null, name: 'untitled-' + untitledCount + '.bas', text: text || '' });
  app.docs.push(doc);
  activate(doc);
  return doc;
}

/** Writes the file; true if it was saved. */
async function save(doc, as) {
  if (!doc) return false;
  let path = doc.path;
  if (!path || as) {
    const start = doc.path || ((app.folder || (await host.paths()).docs) + '/' + (doc.path ? baseName(doc.path) : doc.name));
    path = await host.chooseSave(start);
    if (!path) return false;
    if (/\.[^./\\]+$/.test(path) === false) path += '.bas';
  }
  if (doc === app.active && settings().formatOnSave && doc.basic) app.kit.format(app.view, true);
  const text = textOf(doc);
  try {
    doc.mtime = await host.write(path, text, doc.eol);
  } catch (error) {
    toast('Could not save: ' + (error.message || error));
    return false;
  }
  if (path !== doc.key) rekey(doc, path);
  doc.savedDoc = stateOf(doc).doc;
  remember(path, false);
  drawTabs();
  app.views.explorer.refresh();
  return true;
}

function rekey(doc, path) {
  const old = doc.key;
  const basic = SOURCE.test(path);
  app.program.rename(old, path);
  if (basic) app.program.set(path, textOf(doc));
  doc.key = path;
  doc.path = path;
  doc.name = baseName(path);
  doc.basic = basic;
  const effects = app.kit.identify(path, basic);
  if (doc === app.active) app.view.dispatch({ effects });
  else doc.state = doc.state.update({ effects }).state;
  app.problems.delete(old);
  document.title = doc.name + ' — BasicScript Editor';
}

/** Asks what to do with a changed document. Returns false if the user backs out. */
async function settle(doc) {
  if (!isDirty(doc)) return true;
  const answer = await host.ask({ message: 'Save the changes to ' + doc.name + '?', detail: 'They are lost if you do not save them.', buttons: ['Save', "Don't Save", 'Cancel'], cancel: 2 });
  if (answer === 2) return false;
  return answer === 1 ? true : save(doc);
}

async function closeDoc(doc) {
  if (!(await settle(doc))) return false;
  const at = app.docs.indexOf(doc);
  const wasActive = doc === app.active;
  app.docs.splice(at, 1);
  const inFolder = doc.path && app.folder && doc.path.startsWith(app.folder);
  if (inFolder && doc.basic) app.program.set(doc.key, doc.savedDoc.toString());
  else { app.program.remove(doc.key); app.problems.delete(doc.key); }
  if (wasActive) {
    app.active = null;
    activate(app.docs[Math.min(at, app.docs.length - 1)] || null);
  } else drawTabs();
  problemsChanged();
  scheduleCheck(0);          // what linking found with this file in the program may no longer hold
  return true;
}

/* ---- folders --------------------------------------------------------------------------------------------- */

async function openFolder(folder) {
  app.folder = folder;
  remember(folder, true);
  await loadFolder();
  app.views.explorer.refresh();
  showSide('explorer', true);
  persistSoon();
}
app.openFolder = openFolder;

/** Every source file of the folder is known to the program, so completion and the checks see the whole of it. */
async function loadFolder() {
  if (!app.folder) return;
  const paths = await host.sources(app.folder);
  await Promise.all(paths.map(async (path) => {
    if (app.docs.some((d) => d.key === path && isDirty(d))) return;
    try {
      const file = await host.read(path);
      const doc = app.docs.find((d) => d.key === path);
      if (doc) {
        if (!isDirty(doc) && doc.mtime !== file.mtime) reload(doc, file);
      } else app.program.set(path, file.text);
    } catch (error) { /* a file that went away */ }
  }));
  await loadHostApi();
  scheduleCheck(0);
}
app.reloadFolder = async () => { await loadFolder(); app.views.explorer.refresh(); };

function reload(doc, file) {
  const state = stateOf(doc);
  const changes = { from: 0, to: state.doc.length, insert: file.text };
  if (doc === app.active) app.view.dispatch({ changes });
  else doc.state = state.update({ changes }).state;
  doc.savedDoc = stateOf(doc).doc;
  doc.mtime = file.mtime;
  doc.eol = file.eol;
  drawTabs();
}

/** The names of directories above a path, for the questions about new files. */
const dirOf = (path) => path.replace(/[\\/][^\\/]*$/, '');

async function newFileIn(folder) {
  if (!folder) return;
  const answer = await quickPick({ items: [], free: 'always', title: 'New file in ' + baseName(folder), placeholder: 'Name, for example Orders.bas' });
  if (!answer || !answer.value) return;
  let name = answer.value;
  if (!/\.[^./\\]+$/.test(name)) name += '.bas';
  try {
    const path = await host.create(folder + '/' + name);
    await app.reloadFolder();
    await openPath(path);
  } catch (error) {
    toast('Could not create the file: ' + (error.message || error));
  }
}
app.newFileIn = newFileIn;

async function renameFile(path) {
  const answer = await quickPick({ items: [], free: 'always', title: 'Rename ' + baseName(path), placeholder: 'New name', initial: baseName(path) });
  if (!answer || !answer.value || answer.value === baseName(path)) return;
  const to = dirOf(path) + '/' + answer.value;
  try {
    await host.rename(path, to);
    const doc = app.docs.find((d) => d.key === path);
    if (doc) rekey(doc, to);
    else app.program.rename(path, to);
    drawTabs();
    await app.reloadFolder();
  } catch (error) {
    toast('Could not rename: ' + (error.message || error));
  }
}
app.renameFile = renameFile;

async function deleteFile(path) {
  const answer = await host.ask({ message: 'Move ' + baseName(path) + ' to the trash?', buttons: ['Move to Trash', 'Cancel'], cancel: 1 });
  if (answer !== 0) return;
  const doc = app.docs.find((d) => d.key === path);
  if (doc) { doc.savedDoc = stateOf(doc).doc; await closeDoc(doc); }
  await host.trash(path);
  app.program.remove(path);
  app.problems.delete(path);
  await app.reloadFolder();
  problemsChanged();
  scheduleCheck(0);
}
app.deleteFile = deleteFile;

/* ---- what the host hands to scripts ---------------------------------------------------------------------------- */

const hostKey = () => (app.folder ? app.folder + '/' + HOST_FILE : null);
let hostText = null;          // what the language service was last told, to tell it again only when it changed

/** Reads host.json of the open folder (or its open tab) and gives it to the language service. */
async function loadHostApi() {
  const key = hostKey();
  let text = null;
  if (key) {
    const doc = app.docs.find((d) => d.key === key);
    if (doc) text = textOf(doc);
    else {
      try { text = (await host.read(key)).text; } catch (error) { text = null; }
    }
  }
  applyHostApi(text);
}

function applyHostApi(text) {
  if (text === hostText) return;
  hostText = text;
  if (text === null) {
    app.hostProblems = [];
    app.program.setWorld(null);
  } else {
    const result = normalize(text);
    app.hostProblems = result.problems;
    app.program.setWorld(result.world);
  }
  scheduleCheck(0);
}

const HOST_STARTER = JSON.stringify({
  globals: [{ name: 'Plan', type: 'PlanInfo', description: 'The plan being edited.' }],
  types: [{
    name: 'PlanInfo', description: 'A plan.', members: [
      { name: 'Title', kind: 'property', type: 'String', readOnly: true, description: 'The title of the plan.' },
      { name: 'Threads', kind: 'property', type: 'Long', description: 'How many threads it has.' },
      { name: 'Rename', kind: 'method', params: ['title As String'], returns: 'Boolean', description: 'Gives the plan another title. False if it is refused.' }
    ]
  }]
}, null, 2) + '\n';

async function createHostApi() {
  if (!app.folder) return toast('Open a folder first: host.json belongs to the program in it.');
  try { await host.create(hostKey(), HOST_STARTER); } catch (error) { /* it is there already */ }
  await app.reloadFolder();
  await openPath(hostKey());
}

/* ---- checking ------------------------------------------------------------------------------------------------- */

let checkTimer = null;
function scheduleCheck(ms) {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(check, ms === undefined ? 700 : ms);
}

function check() {
  app.program.check();
  app.problems = new Map();
  app.program.names().forEach((key) => {
    const outline = app.program.project.outline(key);
    const list = app.program.mistakes(key).map((m) => ({ ...m, column: m.from - outline.lineStarts[m.line - 1] + 1 }));
    if (list.length) app.problems.set(key, list);
  });
  if (app.hostProblems.length && hostKey()) app.problems.set(hostKey(), app.hostProblems.map((p) => ({ from: 0, to: 0, line: p.line, column: 1, message: p.message })));
  problemsChanged();
}

function problemsChanged() {
  app.views.problems.refresh();
  drawStatus();
  drawPanelTabs();
}

const problemCount = () => Array.from(app.problems.values()).reduce((n, l) => n + l.length, 0);

/* ---- tabs and the status line ------------------------------------------------------------------------------------ */

function drawTabs() {
  const bar = $('tabs');
  bar.replaceChildren(...app.docs.map((doc) => {
    const dirty = isDirty(doc);
    const bad = (app.problems.get(doc.key) || []).length;
    const tab = el('div', {
      class: 'tab' + (doc === app.active ? ' on' : '') + (bad ? ' bad' : ''), role: 'tab', 'aria-selected': doc === app.active ? 'true' : 'false', title: doc.path || doc.name, tabindex: '0',
      onMousedown: (e) => { if (e.button === 1) { e.preventDefault(); closeDoc(doc); } },
      onClick: () => activate(doc),
      onKeydown: (e) => { if (e.key === 'Enter') activate(doc); },
      onContextmenu: (e) => {
        e.preventDefault();
        contextMenu(e.clientX, e.clientY, [
          { label: 'Close', run: () => closeDoc(doc) },
          { label: 'Close Others', run: async () => { for (const d of app.docs.filter((x) => x !== doc)) if (!(await closeDoc(d))) break; } },
          doc.path ? { label: 'Reveal in File Manager', run: () => host.reveal(doc.path) } : null
        ].filter(Boolean));
      }
    }, el('span', { class: 'tab-name', text: doc.name }), el('button', {
      class: 'tab-close' + (dirty ? ' dirty' : ''), 'aria-label': 'Close ' + doc.name, title: 'Close',
      onClick: (e) => { e.stopPropagation(); closeDoc(doc); }, text: dirty ? '●' : '×'
    }));
    return tab;
  }));
  const on = bar.querySelector('.tab.on');
  if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function drawStatus() {
  const bar = $('status');
  const errors = problemCount();
  const doc = app.active;
  let position = '';
  if (doc && app.view) {
    const state = app.view.state;
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    const selected = state.selection.ranges.reduce((n, r) => n + r.to - r.from, 0);
    position = 'Ln ' + line.number + ', Col ' + (head - line.from + 1) + (selected ? ' (' + selected + ' selected)' : '');
  }
  const s = settings();
  bar.replaceChildren(...[
    el('button', { class: 'item' + (errors ? ' bad' : ''), onClick: () => showPanel('problems', true), title: 'Problems', text: (errors ? '✖ ' : '✔ ') + errors + (errors === 1 ? ' problem' : ' problems') }),
    app.running ? el('span', { class: 'item running', text: '▶ Running…' }) : null,
    el('span', { class: 'grow' }),
    doc ? el('span', { class: 'item', text: position }) : null,
    doc ? el('button', { class: 'item', title: 'Indentation', onClick: () => app.command('settings.open'), text: (s.indentWith === 'Tabs' ? 'Tabs: ' : 'Spaces: ') + s.indentWidth }) : null,
    doc ? el('span', { class: 'item', text: doc.eol === 'crlf' ? 'CRLF' : 'LF' }) : null,
    doc ? el('span', { class: 'item', text: doc.basic ? 'BASIC' : 'Plain text' }) : null
  ].filter(Boolean));
}

/* ---- sidebar and panel ----------------------------------------------------------------------------------------------- */

const SIDE = [
  { id: 'explorer', title: 'Explorer', path: 'M3 6h7l2 2h9v11H3z' },
  { id: 'search', title: 'Search', path: 'M10 4a6 6 0 104 10.5l5 5 1.5-1.5-5-5A6 6 0 0010 4z' },
  { id: 'outline', title: 'Outline', path: 'M4 5h16v2H4zM8 11h12v2H8zM12 17h8v2h-8z' },
  { id: 'reference', title: 'Reference', path: 'M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2zM7 17v2h10V5H7z' }
];

function drawActivity() {
  $('activity').replaceChildren(...SIDE.map((s) => el('button', {
    class: 'act' + (s.id === app.side && !$('sidebar').hidden ? ' on' : ''), title: s.title, 'aria-label': s.title, onClick: () => showSide(s.id, $('sidebar').hidden || app.side !== s.id)
  }, svg(s.path))));
}

function svg(path) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('width', '22');
  node.setAttribute('height', '22');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  p.setAttribute('fill', 'currentColor');
  node.append(p);
  return node;
}

function showSide(id, visible) {
  const side = $('sidebar');
  if (visible === false) side.hidden = true;
  else {
    app.side = id;
    side.hidden = false;
    side.replaceChildren(app.views[id].element);
    refreshView(id);
    app.views[id].focus();
  }
  $('splitter-side').hidden = side.hidden;
  drawActivity();
  persistSoon();
}

function refreshView(id) {
  if (app.views[id] && (id === app.side || id === 'problems' || id === 'output')) app.views[id].refresh();
}

function drawPanelTabs() {
  const bar = $('panel-bar');
  if (!bar) return;
  const errors = problemCount();
  bar.querySelector('[data-p="problems"]').textContent = 'Problems' + (errors ? ' (' + errors + ')' : '');
  bar.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === app.panel));
}

function showPanel(id, visible) {
  const panel = $('panel');
  if (visible === false) panel.hidden = true;
  else {
    app.panel = id;
    panel.hidden = false;
    $('panel-body').replaceChildren(app.views[id].element);
    app.views[id].refresh();
  }
  $('splitter-panel').hidden = panel.hidden;
  drawPanelTabs();
  persistSoon();
}

function buildPanel() {
  const bar = el('div', { id: 'panel-bar' },
    el('button', { 'data-p': 'problems', onClick: () => showPanel('problems', true), text: 'Problems' }),
    el('button', { 'data-p': 'output', onClick: () => showPanel('output', true), text: 'Output' }),
    el('button', { 'data-p': 'references', onClick: () => showPanel('references', true), text: 'References' }),
    el('span', { class: 'grow' }),
    el('button', { title: 'Clear output', 'aria-label': 'Clear output', onClick: () => app.views.output.clear(), text: '⌫' }),
    el('button', { title: 'Close panel', 'aria-label': 'Close panel', onClick: () => showPanel(app.panel, false), text: '×' }));
  $('panel').replaceChildren(bar, el('div', { id: 'panel-body' }));
}

function splitter(node, onMove) {
  node.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    const move = (e) => onMove(e);
    const up = () => { node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); persistSoon(); };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
  });
}

/* ---- running ------------------------------------------------------------------------------------------------------------ */

function run(scope, call) {
  if (app.running) stop();
  const keys = scope === 'file' && app.active ? [app.active.key] : app.program.names();
  if (!keys.length) return toast('There is nothing to run.');
  const s = settings();
  const files = keys.map((key) => ({ name: key, text: app.program.text(key) }));
  app.program.setFailure(null);
  scheduleCheck(0);
  const out = app.views.output;
  if (s.clearOutput) out.clear();
  showPanel('output', true);
  out.info('▶ ' + (call || 'Main') + ' — ' + files.length + (files.length === 1 ? ' file' : ' files'));
  const worker = app.worker = new Worker('dist/worker.js');
  app.running = true;
  drawStatus();
  worker.onmessage = (event) => {
    const m = event.data;
    if (m.type === 'print') out.print(m.lines);
    else if (m.type === 'done') { out.info('✔ Finished in ' + m.ms + ' ms', 'ok'); ended(worker); }
    else if (m.type === 'failed') { out.failure(m); ended(worker); if (m.kind === 'runtime') showFailure(m.errors[0], files); }
  };
  worker.onerror = (event) => { out.info('The program could not be started: ' + event.message, 'error'); ended(worker); };
  worker.postMessage({ type: 'run', files, call: call || 'Main', optional: !call, maxSteps: s.maxSteps, maxMs: s.maxMs });
}

/** Marks the line a run failed on and goes to it. */
async function showFailure(error, files) {
  const file = files.find((f) => f.name === error.script);
  if (!file || !error.line) return;
  app.program.setFailure({ key: file.name, text: file.text, line: error.line, column: error.column, message: 'Run-time error ' + error.number + ': ' + error.message });
  scheduleCheck(0);
  await openKey(file.name, { line: error.line, column: error.column || 1 });
}

function ended(worker) {
  worker.terminate();
  if (app.worker === worker) { app.worker = null; app.running = false; drawStatus(); }
}

function stop() {
  if (!app.worker) return;
  const worker = app.worker;
  ended(worker);
  app.views.output.info('■ Stopped', 'error');
}

async function runProcedure() {
  const items = [];
  app.program.names().forEach((key) => {
    symbolsOf(app.program, key).forEach((s) => {
      if ((s.kind === 'sub' || s.kind === 'function') && s.depth === 0 && !(s.symbol && s.symbol.access === 'private') && !(s.symbol && s.symbol.params && s.symbol.params.length)) {
        items.push({ label: s.name, detail: baseName(key), value: s.name });
      }
    });
  });
  if (!items.length) return toast('No public Sub or Function without parameters.');
  const pick = await quickPick({ items, placeholder: 'Procedure to call', title: 'Run Procedure' });
  if (pick) run('all', pick.value);
}

/* ---- going to places ----------------------------------------------------------------------------------------------------- */

async function goToLine() {
  if (!app.active) return;
  const total = app.view.state.doc.lines;
  const pick = await quickPick({ items: (text) => (/^\d+$/.test(text) ? [{ label: 'Go to line ' + text, value: Number(text) }] : [{ label: 'Type a line number, 1 to ' + total, value: null }]), placeholder: 'Line number' });
  if (pick && pick.value) open(app.active.key, { line: pick.value });
}

async function goToSymbol() {
  if (!app.active || !app.active.basic) return;
  app.kit.knowing(app.view.state);
  const items = symbolsOf(app.program, app.active.key).map((s) => ({ label: '  '.repeat(s.depth) + s.name, detail: s.kind + ' · line ' + s.line, value: s.line }));
  const pick = await quickPick({ items, placeholder: 'Symbol in ' + app.active.name, title: 'Go to Symbol' });
  if (pick) open(app.active.key, { line: pick.value });
}

async function goToFile() {
  const seen = new Set();
  const items = [];
  app.docs.forEach((d) => { seen.add(d.key); items.push({ label: d.name, detail: d.path || 'not saved', value: d.key }); });
  app.program.names().forEach((key) => { if (!seen.has(key)) items.push({ label: baseName(key), detail: key.startsWith(app.folder || '\0') ? key.slice(app.folder.length + 1) : key, value: key }); });
  const pick = await quickPick({ items, placeholder: 'File name', title: 'Go to File' });
  if (pick) openKey(pick.value);
}

function insertText(text) {
  if (!app.active) return;
  const range = app.view.state.selection.main;
  app.view.dispatch({ changes: { from: range.from, to: range.to, insert: text }, selection: { anchor: range.from + text.length }, userEvent: 'input' });
  app.view.focus();
}
app.insertText = insertText;

/* ---- commands ---------------------------------------------------------------------------------------------------------------- */

const view = () => (app.active ? app.view : null);
const zoom = (by) => change('fontSize', Math.max(8, Math.min(40, settings().fontSize + by)));

const COMMANDS = {
  'file.new': { title: 'File: New File', run: () => newFile() },
  'file.open': { title: 'File: Open File…', run: async () => { for (const p of await host.chooseFiles()) await openPath(p); } },
  'folder.open': { title: 'File: Open Folder…', key: 'Ctrl+Alt+O', run: async () => { const f = await host.chooseFolder(); if (f) await openFolder(f); } },
  'file.save': { title: 'File: Save', key: 'Ctrl+S', run: () => save(app.active) },
  'file.saveAs': { title: 'File: Save As…', key: 'Ctrl+Shift+S', run: () => save(app.active, true) },
  'file.saveAll': { title: 'File: Save All', run: async () => { for (const d of app.docs) if (isDirty(d)) await save(d); } },
  'tab.close': { title: 'View: Close Tab', key: 'Ctrl+W', run: () => app.active && closeDoc(app.active) },
  'tab.next': { title: 'View: Next Tab', run: () => step(1) },
  'tab.previous': { title: 'View: Previous Tab', run: () => step(-1) },
  'settings.open': { title: 'Preferences: Settings', key: 'Ctrl+,', run: openSettings },
  'edit.find': { title: 'Edit: Find', key: 'Ctrl+F', run: () => view() && openSearchPanel(app.view) },
  'edit.replace': { title: 'Edit: Replace', key: 'Ctrl+H', run: () => view() && openSearchPanel(app.view) },
  'search.files': { title: 'Edit: Find in Files', key: 'Ctrl+Shift+F', run: () => showSide('search', true) },
  'edit.format': { title: 'Edit: Format Document', key: 'Shift+Alt+F', run: () => view() && app.kit.format(app.view, true) },
  'edit.formatSelection': { title: 'Edit: Format Selection', run: () => view() && app.kit.format(app.view, false) },
  'edit.comment': { title: 'Edit: Toggle Comment', key: 'Ctrl+/', run: () => view() && toggleComment(app.view) },
  'go.line': { title: 'Go: Go to Line…', key: 'Ctrl+G', run: goToLine },
  'go.symbol': { title: 'Go: Go to Symbol in File…', key: 'Ctrl+Shift+O', run: goToSymbol },
  'go.definition': { title: 'Go: Go to Definition', key: 'F12', run: () => view() && app.kit.goToDefinition(app.view, app.view.state.selection.main.head) },
  'edit.rename': { title: 'Edit: Rename Symbol…', key: 'F2', run: renameSymbol },
  'go.references': { title: 'Go: Find All References', key: 'Shift+F12', run: findReferences },
  'view.references': { title: 'View: Show References', run: () => showPanel('references', true) },
  'go.file': { title: 'Go: Go to File…', key: 'Ctrl+P', run: goToFile },
  'go.nextProblem': { title: 'Go: Next Problem', key: 'F8', run: () => view() && nextDiagnostic(app.view) },
  'go.previousProblem': { title: 'Go: Previous Problem', key: 'Shift+F8', run: () => view() && previousDiagnostic(app.view) },
  'run.start': { title: 'Run: Run Program', key: 'F5', run: () => run('all') },
  'run.file': { title: 'Run: Run Current File Only', key: 'Ctrl+F5', run: () => run('file') },
  'run.procedure': { title: 'Run: Run Procedure…', run: runProcedure },
  'run.stop': { title: 'Run: Stop', key: 'Shift+F5', run: stop },
  'run.check': { title: 'Run: Check Program', key: 'F7', run: () => { check(); showPanel('problems', true); } },
  'host.create': { title: 'Host API: Create host.json for This Folder', run: createHostApi },
  'host.open': { title: 'Host API: Open host.json', run: () => (hostKey() ? openPath(hostKey()) : toast('Open a folder first.')) },
  'output.clear': { title: 'View: Clear Output', run: () => app.views.output.clear() },
  'palette.open': { title: 'View: Command Palette…', key: 'Ctrl+Shift+P', run: palette },
  'view.explorer': { title: 'View: Show Explorer', run: () => showSide('explorer', true) },
  'view.outline': { title: 'View: Show Outline', run: () => showSide('outline', true) },
  'view.reference': { title: 'View: Show Reference', run: () => showSide('reference', true) },
  'view.problems': { title: 'View: Show Problems', run: () => showPanel('problems', true) },
  'view.output': { title: 'View: Show Output', run: () => showPanel('output', true) },
  'view.sidebar': { title: 'View: Toggle Sidebar', key: 'Ctrl+B', run: () => showSide(app.side, $('sidebar').hidden) },
  'view.zoomIn': { title: 'View: Zoom In', key: 'Ctrl+=', run: () => zoom(1) },
  'view.zoomOut': { title: 'View: Zoom Out', key: 'Ctrl+-', run: () => zoom(-1) },
  'view.zoomReset': { title: 'View: Reset Zoom', key: 'Ctrl+0', run: () => change('fontSize', 14) },
  'view.theme': { title: 'View: Toggle Light/Dark Theme', run: () => change('theme', document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark') },
  'help.reference': { title: 'Help: Language Reference for the Word at the Cursor', key: 'F1', run: helpAtCursor },
  'help.about': { title: 'Help: About', run: () => toast('BasicScript Editor · engine ' + B.version) }
};

function step(by) {
  if (app.docs.length < 2) return;
  activate(app.docs[(app.docs.indexOf(app.active) + by + app.docs.length) % app.docs.length]);
}

function helpAtCursor() {
  showSide('reference', true);
  if (!app.active) return;
  const state = app.view.state;
  const word = state.wordAt(state.selection.main.head);
  if (word) {
    const name = state.sliceDoc(word.from, word.to);
    app.views.reference.find(name);
  }
}

async function palette() {
  const items = Object.keys(COMMANDS).map((id) => ({ label: COMMANDS[id].title, hint: COMMANDS[id].key, value: id }));
  const pick = await quickPick({ items, placeholder: 'Type a command', title: 'Command Palette' });
  if (pick) COMMANDS[pick.value].run();
}

app.command = (id, argument) => {
  if (id === 'app.closing') return closeWindow();
  const command = COMMANDS[id];
  if (command) return command.run(argument);
};

async function closeWindow() {
  for (const doc of app.docs.filter(isDirty)) {
    activate(doc);
    if (!(await settle(doc))) return;
  }
  stop();
  await persist();
  host.allowClose();
}

/* ---- the settings page ------------------------------------------------------------------------------------------------------------ */

function openSettings() {
  const before = document.activeElement;
  const rows = SCHEMA.map((item) => {
    if (item.group) return el('h3', { text: item.group });
    const id = 'set-' + item.key;
    let control;
    if (item.choices) {
      control = el('select', { id, onChange: (e) => change(item.key, typeof item.default === 'number' ? Number(e.target.value) : e.target.value) },
        item.choices.map((c) => el('option', { value: c, selected: String(settings()[item.key]) === String(c), text: c === 0 ? 'None' : String(c) })));
    } else {
      control = el('input', { id, type: 'checkbox', checked: !!settings()[item.key], onChange: (e) => change(item.key, e.target.checked) });
    }
    return el('div', { class: 'setting' }, el('label', { for: id, text: item.label }), control, item.description ? el('div', { class: 'hint', text: item.description }) : null);
  });
  const close = () => { veil.remove(); if (before && before.focus) before.focus(); };
  const veil = el('div', { class: 'qp-veil', onMousedown: (e) => { if (e.target === veil) close(); } },
    el('div', { class: 'dialog', role: 'dialog', 'aria-label': 'Settings', onKeydown: (e) => { if (e.key === 'Escape') close(); } },
      el('div', { class: 'dialog-head' }, el('span', { text: 'Settings' }), el('button', { 'aria-label': 'Close', onClick: close, text: '×' })),
      el('div', { class: 'dialog-body' }, rows)));
  document.body.append(veil);
  veil.querySelector('select, input').focus();
}

/* ---- starting ------------------------------------------------------------------------------------------------------------------------- */

function onUpdate(update) {
  const doc = app.active;
  if (!doc) return;
  if (update.docChanged) {
    const dirty = !update.state.doc.eq(doc.savedDoc);
    if (dirty !== doc.wasDirty) { doc.wasDirty = dirty; drawTabs(); }
    if (doc.basic) app.program.set(doc.key, update.state.doc.toString());
    app.lists.draw();
    scheduleCheck();
    refreshSoon('outline');
    if (doc.key === hostKey()) { clearTimeout(refreshTimers.host); refreshTimers.host = setTimeout(() => applyHostApi(textOf(doc)), 400); }
  } else if (update.selectionSet) {
    app.lists.draw();
  }
  if (update.docChanged || update.selectionSet) drawStatus();
}

const refreshTimers = {};
function refreshSoon(id) {
  clearTimeout(refreshTimers[id]);
  refreshTimers[id] = setTimeout(() => refreshView(id), 300);
}

async function start() {
  app.store = await loadSettings(host);
  app.program = new Program(B);
  app.kit = createKit({
    program: app.program, settings,
    onJump: (key, line, from) => openKey(key, { line, from }),
    onUpdate,
    onMarks: (key, list) => {
      const outline = app.program.project.outline(key);
      if (!outline || key === hostKey()) return;
      const mapped = list.map((m) => ({ ...m, column: m.from - outline.lineStarts[m.line - 1] + 1 }));
      const old = app.problems.get(key) || [];
      if (!mapped.length && !old.length) return;
      if (mapped.length) app.problems.set(key, mapped); else app.problems.delete(key);
      problemsChanged();
      drawTabs();
    }
  });
  app.view = new EditorView({ parent: $('editor'), state: app.kit.createState('untitled-0', '', false) });
  app.lists = new Lists($('lists'), app.kit, () => app.view);
  app.views = { explorer: explorerView(app), search: searchView(app), outline: outlineView(app), reference: referenceView(app), problems: problemsView(app), output: outputView(app), references: referencesView(app) };

  const session = app.store.session || {};
  app.side = session.side || 'explorer';
  app.panel = session.panel || 'output';
  buildPanel();
  applyLooks();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLooks);
  if (session.sideWidth) $('sidebar').style.width = session.sideWidth + 'px';
  if (session.panelHeight) $('panel').style.height = session.panelHeight + 'px';
  showSide(app.side, session.sideOpen !== false);
  showPanel(app.panel, !!session.panelOpen);
  splitter($('splitter-side'), (e) => { $('sidebar').style.width = Math.max(160, Math.min(600, e.clientX - $('activity').offsetWidth)) + 'px'; });
  splitter($('splitter-panel'), (e) => {
    const box = $('main').getBoundingClientRect();
    $('panel').style.height = Math.max(60, Math.min(box.height - 120, box.bottom - e.clientY)) + 'px';
  });

  host.onCommand(app.command);
  window.addEventListener('focus', () => { if (app.folder) app.reloadFolder(); if (settings().autoSave) app.docs.forEach((d) => { if (d.path && isDirty(d)) save(d); }); });
  window.addEventListener('blur', () => { if (settings().autoSave) app.docs.forEach((d) => { if (d.path && isDirty(d)) save(d); }); });

  // What was open last time.
  if (session.folder) { app.folder = session.folder; await loadFolder().catch(() => { app.folder = null; }); }
  for (const path of session.files || []) {
    try { const file = await host.read(path); const doc = makeDoc({ path, text: file.text, eol: file.eol, mtime: file.mtime }); app.docs.push(doc); } catch (error) { /* gone */ }
  }
  app.views.explorer.refresh();
  activate(app.docs.find((d) => d.path === session.active) || app.docs[0] || null);
  scheduleCheck(0);
  window.app = app;       // for the tests and for the curious: window.app in the developer tools
}

start();
