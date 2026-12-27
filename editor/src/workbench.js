/*
 * The workbench: files and tabs, commands, the panels and running a program, drawn into an element
 * it is given. The text itself is editor.js; what is known of the language is lang/*.js, through
 * program.js. The Studio (studio.js) is one user of it.
 *
 *   const workbench = createWorkbench(element, platform, options);
 *   await workbench.start();             // draws it
 *   await workbench.restore();           // opens what was open the last time
 *
 * An application in the same page gives the workbench its scripts, in place of restore():
 *
 *   const link = await workbench.attach({ runtime, folder, name, version, world, createRuntime, reload });
 *   link.call('Button_Click', [], { event: 'click' });   // in place of runtime.call, so that it is seen
 *
 * The options and the link are those of adapter.js (link.setWorld, link.setRuntime), and link.close()
 * detaches: held runs are stopped. folder is what platform.host's functions take.
 *
 * platform is how it reaches what a page cannot: { host, setTitle, workerUrl, program, runScripts }.
 * A program with forms runs in a window that "program" makes (the desktop's preload), or, with
 * "runScripts" (the addresses of the engine, the forms runtime and run.js), in a frame of this page
 * with its forms in front of the workbench (frame-program.js). host has the file,
 * folder, dialog and settings functions that preload.js names; browser-host.js has them for a plain
 * browser (web.js). There, ask and reveal are left out, and permanent says that delete has no trash.
 *
 * options.parts switches parts off, each with false: see PARTS. A part that is off is not drawn, its
 * commands are not there, and nothing opens it. "run" off takes the debugger with it.
 * options.keys, on unless false, has the workbench take the commands' keys while the focus is in it;
 * the Studio turns it off, its menu having them. A browser keeps some for itself (Ctrl+N, Ctrl+W,
 * Ctrl+PageUp and PageDown), which the palette (Ctrl+Shift+P) still reaches.
 *
 * It draws into a shadow root of the element, styles, theme, dialogs and messages included, so that
 * the page around it is left as it is. The element needs a height.
 */
import { EditorView } from '@codemirror/view';
import { Text } from '@codemirror/state';
import { openSearchPanel, closeSearchPanel, replaceNext } from '@codemirror/search';
import { nextDiagnostic, previousDiagnostic } from '@codemirror/lint';
import { toggleComment } from '@codemirror/commands';
import { createKit } from './editor.js';
import { hostLink } from './host-link.js';
import { pageLink } from './page-link.js';
import { Program } from './program.js';
import { Lists } from './lists.js';
import { createDesigner } from './designer.js';
import { windowProgram } from './window-program.js';
import { frameProgram } from './frame-program.js';
import { el, createPopups } from './ui.js';
import { SCHEMA, loadSettings, saveSettings } from './settings.js';
import styles from './workbench.css';
import formStyles from '../../forms/forms.css';
import { explorerView, searchView, outlineView, referenceView, referencesView, debugView, problemsView, outputView, welcome, symbolsOf, baseName } from './views.js';

const B = globalThis.BasicScript;
const SOURCE = /\.(bas|cls|bs)$/i;

const MARKUP = `
<nav id="activity" aria-label="Views"></nav>
<aside id="sidebar"></aside>
<div id="splitter-side" class="splitter" role="separator"></div>
<main id="main">
  <div id="tabs" role="tablist"></div>
  <div id="lists"></div>
  <div id="work">
    <div id="editor"></div>
    <button id="design-open" title="Show the form" aria-label="Show the form" hidden>Form</button>
    <div id="splitter-design" class="splitter" role="separator" hidden></div>
    <section id="designer" aria-label="Form" hidden></section>
  </div>
  <div id="welcome" hidden></div>
  <div id="splitter-panel" class="splitter horizontal" role="separator"></div>
  <section id="panel"></section>
</main>
<footer id="status"></footer>
`;

/** The parts an application can switch off. */
export const PARTS = ['explorer', 'search', 'outline', 'reference', 'design', 'problems', 'output', 'debug', 'references', 'tabs', 'lists', 'status', 'run'];

/* The part a command belongs to. A command that is not here is always there. */
const PART_OF = {
  'view.form': 'design', 'view.designer': 'design', 'form.new': 'design', 'control.new': 'design',
  'view.explorer': 'explorer', 'search.files': 'search', 'view.outline': 'outline', 'view.reference': 'reference', 'help.reference': 'reference',
  'view.problems': 'problems', 'run.check': 'problems', 'view.output': 'output', 'output.clear': 'output', 'view.references': 'references', 'go.references': 'references',
  'view.debug': 'debug', 'debug.stepOver': 'debug', 'debug.stepInto': 'debug', 'debug.stepOut': 'debug', 'debug.continue': 'debug', 'debug.pause': 'debug',
  'debug.toggle': 'debug', 'debug.clear': 'debug', 'run.start': 'run', 'run.file': 'run', 'run.procedure': 'run', 'run.stop': 'run'
};

/** A key press as the commands write their keys: "Ctrl+Shift+P". */
function comboOf(event) {
  const code = /^(?:Key|Digit)(.)$/.exec(event.code || '');
  const key = code ? code[1] : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return (event.ctrlKey || event.metaKey ? 'Ctrl+' : '') + (event.altKey ? 'Alt+' : '') + (event.shiftKey ? 'Shift+' : '') + key;
}

/** The same order of the modifiers, however a command lists them. */
function sameOrder(combo) {
  const keys = combo.split('+');
  const key = keys.pop();
  return ['Ctrl', 'Alt', 'Shift'].filter((m) => keys.includes(m)).concat(key).join('+');
}

export function createWorkbench(root, platform, options = {}) {
  const host = platform.host;

  const parts = options.parts || {};
  Object.keys(parts).forEach((name) => { if (!PARTS.includes(name)) throw new Error('The workbench has no part "' + name + '". It has: ' + PARTS.join(', ') + '.'); });
  const on = (name) => parts[name] !== false && (name !== 'debug' || parts.run !== false);
  const SIDES = ['explorer', 'search', 'outline', 'reference', 'design'].filter(on);
  const PANELS = ['problems', 'output', 'debug', 'references'].filter(on);
  const allowed = (id) => (id === 'view.sidebar' ? SIDES.length > 0 : !PART_OF[id] || on(PART_OF[id]));

  /* The editor's own styles are added by CodeMirror before this one, which so has the last word. */
  const shadow = root.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  /* The look of the forms the designer draws: every rule of it is under the class of a form. */
  const formSheet = new CSSStyleSheet();
  formSheet.replaceSync(formStyles);
  shadow.adoptedStyleSheets = [sheet, formSheet];
  const frame = el('div', { class: 'bsw' });
  shadow.append(frame);
  // What runs a program with forms: a window where the platform makes one, else a frame of this page.
  const formsProgram = platform.program || (platform.runScripts ? frameProgram(platform.runScripts, frame) : null);
  const popups = createPopups(frame);
  const { quickPick, contextMenu, toast } = popups;
  const question = (options) => (host.ask ? host.ask(options) : popups.ask(options));     // a native box where there is one

  const app = {
    root: shadow, popups, allowed,
    host, program: null, kit: null, view: null, store: null, docs: [], active: null, folder: null,
    problems: new Map(), views: {}, side: 'explorer', panel: 'output', worker: null, running: false,
    breakpoints: new Map(),        // key -> [line]
    ran: new Map(),                // key -> the text the running program was started with
    link: null,                    // the connection to a host, when launched by one
    launched: false,
    paused: null                   // while the debugger holds the program: { reason, stack, frame }
  };

  const $ = (id) => frame.querySelector('#' + id);
  const settings = () => (on('debug') ? app.store.values : { ...app.store.values, pauseOnError: false });
  const isUntitled = (doc) => !doc.path;

  /* ---- settings and looks ------------------------------------------------------------------------ */

  function persist() {
    // A window a host launched leaves what was open the last time the editor ran on its own.
    const was = app.store.session || {};
    app.store.session = {
      folder: app.launched ? was.folder : app.folder,
      files: app.launched ? was.files : app.docs.filter((d) => d.path).map((d) => d.path),
      active: app.launched ? was.active : app.active && app.active.path,
      side: app.side, sideOpen: !$('sidebar').hidden, panel: app.panel, panelOpen: !$('panel').hidden,
      sideWidth: $('sidebar').offsetWidth, panelHeight: $('panel').offsetHeight,
      designOpen: app.designer ? app.designer.isOpen() : was.designOpen, designWidth: $('designer').offsetWidth || was.designWidth,
      breakpoints: !on('debug') ? was.breakpoints : Object.fromEntries(Array.from(app.breakpoints).filter(([key]) => !/^untitled/.test(key)))
    };
    return saveSettings(host, app.store);
  }
  let persistTimer = null;
  const persistSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 500); };

  function applyLooks() {
    const s = settings();
    const dark = s.theme === 'Dark' || (s.theme === 'System' && matchMedia('(prefers-color-scheme: dark)').matches);
    frame.dataset.theme = dark ? 'dark' : 'light';
    frame.style.setProperty('--code-size', s.fontSize + 'px');
    app.program.setOptions({ tabs: s.indentWith === 'Tabs', width: s.indentWidth, indentCase: s.indentCase });
    if (app.view) app.view.dispatch({ effects: app.kit.reconfigure(s) });
    app.docs.forEach((d) => { if (d !== app.active) d.state = d.state.update({ effects: app.kit.reconfigure(s) }).state; });
    drawStatus();
  }

  function change(key, value) {
    app.store.values[key] = value;
    if (key === 'pauseOnError' && on('debug') && connected()) app.link.pauseOnError(value);
    applyLooks();
    persistSoon();
  }

  /* ---- documents --------------------------------------------------------------------------------------- */

  let untitledCount = 0;

  function makeDoc({ path, name, text, eol, mtime }) {
    const basic = !path || SOURCE.test(path);
    const key = path || name;
    if (basic) app.program.set(key, text);          // a file that is not BASIC is not part of the program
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
    $('work').hidden = !doc;
    $('lists').hidden = !doc || !on('lists');
    if (doc) {
      app.view.setState(doc.state);
      app.view.dispatch({ effects: app.kit.reconfigure(settings()) });
      requestAnimationFrame(() => { app.view.scrollDOM.scrollTop = doc.scroll; });
      app.view.focus();
      app.lists.draw();
      showPausedLine();
    } else {
      // Nothing is open. The view must not go on holding the last file: anything that looked at it would put it back in the program.
      app.view.setState(app.kit.createState('untitled-0', '', false));
      $('welcome').replaceChildren(welcome(app));
    }
    drawTabs();
    drawStatus();
    refreshView('outline');
    if (app.designer) app.designer.refresh();
    platform.setTitle((doc ? doc.name + ' — ' : '') + 'BasicScript Editor');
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
        onBreakpoints(doc.key, app.kit.debugging.lines(doc.state));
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

  /**
   * A new Page or Control block, by a name that is asked for: at the end of the BASIC file on screen,
   * or in a new file where there is none. The cursor goes into it, so the designer shows it.
   */
  async function newBlock(kind) {
    const isForm = kind === 'Page';
    const answer = await quickPick({ items: [], free: 'always', title: isForm ? 'New form' : 'New control', placeholder: 'Name, for example ' + (isForm ? 'Home' : 'AddressBox') });
    const name = answer && answer.value ? answer.value.trim() : '';
    if (!name) return;
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || B.isKeyword(name)) return toast('A name begins with a letter, holds letters, digits and "_", and is no word of the language.');
    if (app.program.project.typeSymbol(name)) return toast('The name "' + name + '" is already used in the program.');
    const block = kind + ' ' + name + '\nEnd ' + kind + '\n';
    const doc = app.active;
    if (doc && doc.basic && !app.view.state.readOnly) {
      const state = app.view.state;
      const text = state.doc.toString();
      // A blank line stands between the block and what is above it.
      let lead = '\n\n';
      if (text === '' || /\n\n$/.test(text)) lead = '';
      else if (/\n$/.test(text)) lead = '\n';
      app.view.dispatch({ changes: { from: state.doc.length, insert: lead + block }, selection: { anchor: state.doc.length + lead.length }, userEvent: 'design', scrollIntoView: true });
    } else {
      const head = 'Option Explicit\n\n';
      newFile(head + block);
      app.view.dispatch({ selection: { anchor: head.length } });
    }
    if (!app.designer) return;
    if (app.designer.isOpen()) app.designer.refresh();
    else app.designer.setOpen(true);
  }

  /** Writes the file; true if it was saved. */
  async function save(doc, as) {
    if (!doc) return false;
    let path = doc.path;
    if (!path || as) {
      const start = doc.path || ((app.folder || (await host.paths()).docs) + (await host.paths()).sep + (doc.path ? baseName(doc.path) : doc.name));
      path = await host.chooseSave(start);
      if (!path) return false;
      if (/\.[^./\\]+$/.test(path) === false) path += '.bas';
    }
    if (doc === app.active && settings().formatOnSave && doc.basic) app.kit.format(app.view, true);
    const text = textOf(doc);
    try {
      doc.mtime = await host.write(path, text, doc.eol);
      filesChanged(path);
    } catch (error) {
      toast('Could not save: ' + (error.message || error));
      return false;
    }
    if (path !== doc.key) rekey(doc, path);
    doc.savedDoc = stateOf(doc).doc;
    redrawMarks();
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
    if (app.breakpoints.has(old)) { app.breakpoints.set(path, app.breakpoints.get(old)); app.breakpoints.delete(old); }
    if (doc === app.active) app.view.dispatch({ effects });
    else doc.state = doc.state.update({ effects }).state;
    app.problems.delete(old);
    platform.setTitle(doc.name + ' — BasicScript Editor');
  }

  /** Asks what to do with a changed document. Returns false if the user backs out. */
  async function settle(doc) {
    if (!isDirty(doc)) return true;
    const answer = await question({ message: 'Save the changes to ' + doc.name + '?', detail: 'They are lost if you do not save them.', buttons: ['Save', "Don't Save", 'Cancel'], cancel: 2 });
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
    await watchFolder();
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
    scheduleCheck(0);
  }
  app.reloadFolder = () => syncDisk();

  function reload(doc, file) {
    const state = stateOf(doc);
    const changes = { from: 0, to: state.doc.length, insert: file.text };
    // Replacing the whole text would bring every breakpoint to the first line: they keep their line numbers instead.
    const lines = app.kit.debugging.lines(state);
    const spec = { changes };
    if (doc === app.active) app.view.dispatch(spec, { effects: app.kit.debugging.setLines(lines), sequential: true });
    else doc.state = state.update(spec, { effects: app.kit.debugging.setLines(lines), sequential: true }).state;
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
      const path = await host.create(folder + (await host.paths()).sep + name);
      filesChanged(path);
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
    const to = dirOf(path) + (await host.paths()).sep + answer.value;
    try {
      await host.rename(path, to);
      filesChanged(path, to);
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
    const answer = await question(host.permanent
      ? { message: 'Delete ' + baseName(path) + '?', detail: 'It cannot be undone.', buttons: ['Delete', 'Cancel'], cancel: 1 }
      : { message: 'Move ' + baseName(path) + ' to the trash?', buttons: ['Move to Trash', 'Cancel'], cancel: 1 });
    if (answer !== 0) return;
    const doc = app.docs.find((d) => d.key === path);
    if (doc) { doc.savedDoc = stateOf(doc).doc; await closeDoc(doc); }
    await host.trash(path);
    filesChanged(path);
    app.program.remove(path);
    app.problems.delete(path);
    await app.reloadFolder();
    problemsChanged();
    scheduleCheck(0);
  }
  app.deleteFile = deleteFile;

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
            doc.path && host.reveal ? { label: 'Reveal in File Manager', run: () => host.reveal(doc.path) } : null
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
      app.running ? el('span', { class: 'item running', text: app.paused ? '⏸ Paused' : '▶ Running…' }) : null,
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
    { id: 'reference', title: 'Reference', path: 'M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2zM7 17v2h10V5H7z' },
    { id: 'design', title: 'Form', path: 'M3 4h18v16H3zM5 8v10h14V8zM7 10h6v2H7zM7 14h4v2H7zM15 14h2v2h-2z' }
  ];

  function drawActivity() {
    $('activity').replaceChildren(...SIDE.filter((s) => on(s.id)).map((s) => el('button', {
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
    if (visible !== false && !SIDES.includes(id)) return;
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
    const problems = bar.querySelector('[data-p="problems"]');
    if (problems) problems.textContent = 'Problems' + (errors ? ' (' + errors + ')' : '');
    bar.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === app.panel));
  }

  function showPanel(id, visible) {
    const panel = $('panel');
    if (visible !== false && !PANELS.includes(id)) return;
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
    const titles = { problems: 'Problems', output: 'Output', debug: 'Debug', references: 'References' };
    const bar = el('div', { id: 'panel-bar' },
      PANELS.map((id) => el('button', { 'data-p': id, onClick: () => showPanel(id, true), text: titles[id] })),
      el('span', { class: 'grow' }),
      on('output') ? el('button', { title: 'Clear output', 'aria-label': 'Clear output', onClick: () => app.views.output.clear(), text: '⌫' }) : null,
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

  /* ---- a host ------------------------------------------------------------------------------------------------------------- */

  const connected = () => !!(app.link && app.link.ready);

  /** The first line of the file on screen that may not be where the application has it: Infinity if none. */
  function staleFrom(state) {
    const doc = app.active;
    if (!connected() || !doc || !doc.path || state.doc.eq(doc.savedDoc)) return Infinity;
    const both = Math.min(state.doc.lines, doc.savedDoc.lines);
    for (let n = 1; n <= both; n++) if (state.doc.line(n).text !== doc.savedDoc.line(n).text) return n;
    return both + 1;
  }
  const redrawMarks = () => { if (app.view) app.view.dispatch({}); };

  /* Changed, or never saved: text a host does not have. */
  const changed = (key) => app.docs.some((d) => d.key === key && (!d.path || isDirty(d)));

  /*
   * The script files of the folder as last seen, path -> time of writing. What differs from it was
   * changed by another program, and the application is told as it is of what is saved here.
   */
  let seen = new Map();
  let disk = Promise.resolve();          // one look at the folder at a time
  const inTurn = (work) => (disk = disk.then(work).catch(() => {}));

  async function snapshot() {
    const paths = app.folder ? await host.sources(app.folder) : [];
    return new Map(await Promise.all(paths.map(async (path) => [path, await host.stat(path)])));
  }

  /** Takes in what is on the disk now: the program, the open files, and the application. */
  const syncDisk = () => inTurn(async () => {
    const now = await snapshot();
    const gone = Array.from(seen.keys()).filter((path) => !now.has(path));
    const changed = Array.from(now.keys()).filter((path) => seen.get(path) !== now.get(path)).concat(gone);
    seen = now;
    gone.filter((path) => !app.docs.some((d) => d.key === path)).forEach((path) => app.program.remove(path));
    await loadFolder();
    app.views.explorer.refresh();
    if (changed.length && connected()) app.link.changed(...changed);
  });

  /* The folder as it is when opened; while a host is connected, watched where the platform can. */
  async function watchFolder() {
    await inTurn(async () => { seen = await snapshot(); });
    if (connected() && host.watch) host.watch(app.folder, syncDisk);
  }

  /* What is written here is no news when the folder is next looked at. */
  function filesChanged(...paths) {
    inTurn(async () => {
      for (const path of paths.filter((p) => SOURCE.test(p) && app.folder && p.startsWith(app.folder))) {
        const time = await host.stat(path);
        if (time === null) seen.delete(path);
        else seen.set(path, time);
      }
    });
    if (connected()) app.link.changed(...paths);
  }

  /** Connects to a host application through makeLink (host-link.js). False when there is none. */
  async function connect(makeLink) {
    app.link = makeLink(app, {
      settings, changed, openFolder, showFailure, held, released, answered, moveBreakpoints,
      check: () => scheduleCheck(0),
      changedState: () => { app.running = app.link.running; app.views.debug.refresh(); drawStatus(); }
    });
    app.launched = await app.link.connect();
    if (app.launched) {
      activate(null);
      showPanel('output', true);
    }
    return app.launched;
  }

  let attached = null;           // the application in this page, while it is attached

  async function attach(application) {
    if (attached || connected()) throw new Error('The workbench has an application already.');
    const page = attached = pageLink(application);
    try {
      await connect((a, ui) => hostLink(a, ui, page.bridge));
      if (!(await app.link.welcomed)) throw new Error('The workbench could not take the application.');
    } catch (error) {
      page.close();
      attached = null;
      throw error;
    }
    const { call, setWorld, setRuntime } = page;
    return { call, setWorld, setRuntime, close: () => { page.close(); if (attached === page) attached = null; } };
  }

  /* ---- running ------------------------------------------------------------------------------------------------------------ */

  /** The Page and Control blocks of a file. */
  function designBlocks(key) {
    const outline = app.program.project.outline(key);
    return outline ? outline.blocks.filter((block) => block.designer) : [];
  }

  /** For Run Current File Only: the Page block of the file on screen that the cursor is in, else its first; '' if it has none. */
  function formOnScreen() {
    const pages = designBlocks(app.active.key).filter((block) => block.designer === 'Page');
    if (!pages.length) return '';
    const line = app.view.state.doc.lineAt(app.view.state.selection.main.head).number;
    const under = pages.find((block) => block.line <= line && line <= (block.close || block.lastLine));
    return (under || pages[0]).name;
  }

  function run(scope, call) {
    if (app.running && !connected()) stop();
    let keys = scope === 'file' && app.active ? [app.active.key] : app.program.names();
    if (!keys.length) return toast('There is nothing to run.');
    // A file with a form is run by showing the form: with the whole program, since a form may use what other files have.
    const show = scope === 'file' && app.active && !call && !connected() ? formOnScreen() : '';
    if (show) keys = app.program.names();
    // A program with forms needs a place for them, which a worker has not: it runs in a window of its own.
    const hasForms = !connected() && keys.some((key) => designBlocks(key).length > 0);
    if (hasForms && !formsProgram) return toast('Forms cannot be run here.');
    const s = settings();
    if (connected()) {
      app.program.setFailure(null);
      scheduleCheck(0);
      if (s.clearOutput) app.views.output.clear();
      showPanel('output', true);
      return app.link.run(scope, call, keys);
    }
    const files = keys.map((key) => ({ name: key, text: app.program.text(key) }));
    app.program.setFailure(null);
    scheduleCheck(0);
    const breakpoints = Object.fromEntries(keys.filter((key) => (app.breakpoints.get(key) || []).length).map((key) => [key, app.breakpoints.get(key)]));
    const out = app.views.output;
    if (s.clearOutput) out.clear();
    showPanel('output', true);
    out.info('▶ ' + (show ? 'Form ' + show : call || 'Main') + ' — ' + files.length + (files.length === 1 ? ' file' : ' files'));
    app.ran = new Map(files.map((f) => [f.name, f.text]));
    const worker = app.worker = hasForms ? windowProgram(formsProgram) : new Worker(platform.workerUrl);
    app.running = true;
    app.views.debug.refresh();
    drawStatus();
    let reported = false;            // was the error shown already, when the program was held on it?
    worker.onmessage = (event) => {
      const m = event.data;
      if (m.type === 'answer') answered(m);
      else if (app.worker !== worker) return;
      else if (m.type === 'print') out.print(m.lines);
      else if (m.type === 'done') { out.info('✔ Finished in ' + m.ms + ' ms', 'ok'); ended(worker); }
      else if (m.type === 'failed') {
        if (!reported) { out.failure(m); if (m.kind === 'runtime') showFailure(m.errors[0], files); }
        ended(worker);
      } else if (m.type === 'breakpoints') moveBreakpoints(m, files);
      else if (m.type === 'paused') {
        if (m.error) { reported = true; out.failure(m.error); showFailure(m.error.errors[0], files); }
        held(m);
      } else if (m.type === 'resumed') released();
      else if (m.type === 'error') {
        // An event procedure of a form failed, and the program goes on. Held on it, the error was shown already.
        if (!reported) out.failure(m);
        reported = false;
      }
    };
    worker.onerror = (event) => { out.info('The program could not be started: ' + event.message, 'error'); ended(worker); };
    worker.postMessage({
      type: 'run', files, call: show ? '' : call || 'Main', optional: !call, show, theme: frame.dataset.theme,
      maxSteps: s.maxSteps, maxMs: s.maxMs, breakpoints, pauseOnError: s.pauseOnError, debug: on('debug')
    });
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
    if (app.worker !== worker) return;
    app.worker = null;
    app.running = false;
    released();
    app.views.debug.refresh();        // also when it was not held: the panel says whether a program is running
    drawStatus();
  }

  function stop() {
    if (connected()) return app.link.stop();
    if (!app.worker) return;
    const worker = app.worker;
    ended(worker);
    app.views.output.info('■ Stopped', 'error');
  }

  /* ---- debugging ------------------------------------------------------------------------------------------------ */

  const asking = new Map();      // id -> what waits for the worker's answer
  let asked = 0;

  /** A question to the paused program: 'variables', 'expand' or 'lookup'. */
  function ask(what, more) {
    if (!(app.worker || connected()) || !app.paused) return Promise.resolve(null);
    const id = ++asked;
    if (connected()) app.link.ask(id, what, more);
    else app.worker.postMessage({ type: 'ask', id, what, ...more });
    return new Promise((resolve) => asking.set(id, resolve));
  }
  app.ask = ask;

  function answered(m) {
    const resolve = asking.get(m.id);
    asking.delete(m.id);
    if (resolve) resolve(m.result);
  }

  function held(m) {
    const failure = m.error && m.error.errors[0];
    app.paused = { reason: m.reason, stack: m.stack, frame: 0, message: failure ? 'Error ' + failure.number + ': ' + failure.message : '' };
    showPanel('debug', true);
    drawStatus();
    goToFrame(0);
  }

  function released() {
    if (!app.paused) return;
    app.paused = null;
    asking.forEach((resolve) => resolve(null));
    asking.clear();
    showPausedLine();
    app.views.debug.refresh();
    drawStatus();
  }

  /** Shows one procedure of the stack: its line, and its variables. */
  async function goToFrame(index) {
    if (!app.paused || !app.paused.stack[index]) return;
    app.paused.frame = index;
    const at = app.paused.stack[index];
    await openKey(at.script, { line: at.line, column: 1 });
    showPausedLine();
    app.views.debug.refresh();
  }
  app.goToFrame = goToFrame;

  /** Marks the line of the chosen frame in the file on screen, and takes the mark from it otherwise. */
  function showPausedLine() {
    if (!app.active || !app.view) return;
    const at = app.paused && app.paused.stack[app.paused.frame];
    app.view.dispatch({ effects: app.kit.debugging.paused(at && at.script === app.active.key ? at.line : null) });
  }

  function debugAction(action) {
    if (!(app.worker || connected())) return;
    if (action !== 'pause' && !app.paused) return;
    if (connected()) return app.link.debug(action);
    app.worker.postMessage({ type: 'debug', action });
  }

  function onBreakpoints(key, lines) {
    const old = app.breakpoints.get(key) || [];
    if (old.join() === lines.join()) return;
    if (lines.length) app.breakpoints.set(key, lines);
    else app.breakpoints.delete(key);
    if (connected()) app.link.breakpoints(key, lines);
    // A running program has the text it was started with: line numbers of a changed one would not fit it.
    if (app.worker && app.program.text(key) === app.ran.get(key)) app.worker.postMessage({ type: 'breakpoints', script: key, lines });
    persistSoon();
  }

  /** The program moved breakpoints from lines where nothing starts: the marks follow, if the text is still the one that runs. */
  function moveBreakpoints(m, files) {
    const file = files.find((f) => f.name === m.script);
    if (!file || app.program.text(m.script) !== file.text) return;
    const lines = Array.from(new Set(m.asked.map((line, i) => (m.used[i] === null ? line : m.used[i])))).sort((a, b) => a - b);
    if (lines.join() === m.asked.join()) return;
    const doc = app.docs.find((d) => d.key === m.script);
    const spec = { effects: app.kit.debugging.setLines(lines) };
    setMarks(m.script, doc, spec, lines);
  }

  /** Puts the marks of a file, open or not; the one on screen tells onBreakpoints itself. */
  function setMarks(key, doc, spec, lines) {
    if (doc && doc === app.active) return app.view.dispatch(spec);
    if (doc) doc.state = doc.state.update(spec).state;
    onBreakpoints(key, lines);
  }

  function clearBreakpoints() {
    Array.from(app.breakpoints.keys()).forEach((key) => setMarks(key, app.docs.find((d) => d.key === key), { effects: app.kit.debugging.setLines([]) }, []));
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
    'file.new': { title: 'File: New File', key: 'Ctrl+N', run: () => newFile() },
    'form.new': { title: 'File: New Form…', run: () => newBlock('Page') },
    'control.new': { title: 'File: New Control…', run: () => newBlock('Control') },
    'file.open': { title: 'File: Open File…', key: 'Ctrl+O', run: async () => { for (const p of await host.chooseFiles()) await openPath(p); } },
    'folder.open': { title: 'File: Open Folder…', key: 'Ctrl+Alt+O', run: async () => { const f = await host.chooseFolder(); if (f) await openFolder(f); } },
    'file.save': { title: 'File: Save', key: 'Ctrl+S', run: () => save(app.active) },
    'file.saveAs': { title: 'File: Save As…', key: 'Ctrl+Shift+S', run: () => save(app.active, true) },
    'file.saveAll': { title: 'File: Save All', key: 'Ctrl+Alt+S', run: async () => { for (const d of app.docs) if (isDirty(d)) await save(d); } },
    'tab.close': { title: 'View: Close Tab', key: 'Ctrl+W', run: () => app.active && closeDoc(app.active) },
    'tab.next': { title: 'View: Next Tab', key: 'Ctrl+PageDown', run: () => step(1) },
    'tab.previous': { title: 'View: Previous Tab', key: 'Ctrl+PageUp', run: () => step(-1) },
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
    'edit.rename': { title: 'Edit: Rename Symbol…', key: 'F2', run: () => (app.designer && app.designer.hasFocus() ? app.designer.rename() : renameSymbol()) },
    'go.references': { title: 'Go: Find All References', key: 'Shift+F12', run: findReferences },
    'view.references': { title: 'View: Show References', run: () => showPanel('references', true) },
    'go.file': { title: 'Go: Go to File…', key: 'Ctrl+P', run: goToFile },
    'go.nextProblem': { title: 'Go: Next Problem', key: 'F8', run: () => view() && nextDiagnostic(app.view) },
    'go.previousProblem': { title: 'Go: Previous Problem', key: 'Shift+F8', run: () => view() && previousDiagnostic(app.view) },
    'run.start': { title: 'Run: Run Program / Continue', key: 'F5', run: () => (app.paused && app.paused.reason !== 'error' ? debugAction('resume') : run('all')) },
    'debug.stepOver': { title: 'Debug: Step Over', key: 'F10', run: () => debugAction('stepOver') },
    'debug.stepInto': { title: 'Debug: Step Into', key: 'F11', run: () => debugAction('stepInto') },
    'debug.stepOut': { title: 'Debug: Step Out', key: 'Shift+F11', run: () => debugAction('stepOut') },
    'debug.continue': { title: 'Debug: Continue', run: () => debugAction('resume') },
    'debug.pause': { title: 'Debug: Pause', key: 'F6', run: () => debugAction('pause') },
    'debug.toggle': { title: 'Debug: Toggle Breakpoint', key: 'F9', run: () => view() && app.active.basic && app.kit.debugging.toggle(app.view) },
    'debug.clear': { title: 'Debug: Remove All Breakpoints', run: clearBreakpoints },
    'view.debug': { title: 'View: Show Debug', run: () => showPanel('debug', true) },
    'run.file': { title: 'Run: Run Current File Only', key: 'Ctrl+F5', run: () => run('file') },
    'run.procedure': { title: 'Run: Run Procedure…', run: runProcedure },
    'run.stop': { title: 'Run: Stop', key: 'Shift+F5', run: stop },
    'run.check': { title: 'Run: Check Program', key: 'F7', run: () => { check(); showPanel('problems', true); } },
    'output.clear': { title: 'View: Clear Output', run: () => app.views.output.clear() },
    'palette.open': { title: 'View: Command Palette…', key: 'Ctrl+Shift+P', run: palette },
    'view.explorer': { title: 'View: Show Explorer', key: 'Ctrl+Shift+E', run: () => showSide('explorer', true) },
    'view.outline': { title: 'View: Show Outline', key: 'Ctrl+Shift+U', run: () => showSide('outline', true) },
    'view.reference': { title: 'View: Show Reference', key: 'Ctrl+Shift+R', run: () => showSide('reference', true) },
    'view.form': { title: 'View: Show Form (Toolbox, Controls, Properties)', run: () => showSide('design', true) },
    'view.designer': { title: 'View: Toggle Form Designer', run: () => app.designer.setOpen(!app.designer.isOpen()) },
    'view.problems': { title: 'View: Show Problems', key: 'Ctrl+Shift+M', run: () => showPanel('problems', true) },
    'view.output': { title: 'View: Show Output', key: 'Ctrl+Shift+Y', run: () => showPanel('output', true) },
    'view.sidebar': { title: 'View: Toggle Sidebar', key: 'Ctrl+B', run: () => showSide(app.side, $('sidebar').hidden) },
    'view.zoomIn': { title: 'View: Zoom In', key: 'Ctrl+=', run: () => zoom(1) },
    'view.zoomOut': { title: 'View: Zoom Out', key: 'Ctrl+-', run: () => zoom(-1) },
    'view.zoomReset': { title: 'View: Reset Zoom', key: 'Ctrl+0', run: () => change('fontSize', 14) },
    'view.theme': { title: 'View: Toggle Light/Dark Theme', run: () => change('theme', frame.dataset.theme === 'dark' ? 'Light' : 'Dark') },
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
    const items = Object.keys(COMMANDS).filter(allowed).map((id) => ({ label: COMMANDS[id].title, hint: COMMANDS[id].key, value: id }));
    const pick = await quickPick({ items, placeholder: 'Type a command', title: 'Command Palette' });
    if (pick) COMMANDS[pick.value].run();
  }

  app.command = (id, argument) => {
    const command = allowed(id) ? COMMANDS[id] : null;
    if (command) return command.run(argument);
  };

  /* The commands' keys, for a page with no menu to have them. What the editor itself takes, it keeps. */
  function onKey(event) {
    if (event.defaultPrevented || (event.getModifierState && event.getModifierState('AltGraph'))) return;
    if (event.composedPath().some((n) => n.classList && n.classList.contains('qp-veil'))) return;
    const combo = comboOf(event);
    const id = Object.keys(COMMANDS).find((c) => COMMANDS[c].key && allowed(c) && sameOrder(COMMANDS[c].key) === combo);
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    app.command(id);
  }

  /** Asks about changed files and keeps the session. False if the user backs out. */
  async function close() {
    for (const doc of app.docs.filter(isDirty)) {
      activate(doc);
      if (!(await settle(doc))) return false;
    }
    if (attached) { attached.close(); attached = null; }
    else if (!connected()) stop();     // closing the pipe stops what the editor holds
    await persist();
    return true;
  }

  /* ---- the settings page ------------------------------------------------------------------------------------------------------------ */

  function openSettings() {
    const before = shadow.activeElement;
    const rows = SCHEMA.filter((item) => item.key !== 'pauseOnError' || on('debug')).map((item) => {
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
    frame.append(veil);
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
    } else if (update.selectionSet) {
      app.lists.draw();
      if (app.designer) app.designer.moved();
    }
    if (update.docChanged || update.selectionSet) drawStatus();
  }

  const refreshTimers = {};
  function refreshSoon(id) {
    clearTimeout(refreshTimers[id]);
    refreshTimers[id] = setTimeout(() => refreshView(id), 300);
  }

  async function start() {
    frame.innerHTML = MARKUP;
    app.store = await loadSettings(host);
    app.program = new Program(B);
    app.kit = createKit({
      program: app.program, settings,
      onJump: (key, line, from) => openKey(key, { line, from }),
      breakpoints: (key) => app.breakpoints.get(key) || [],
      onBreakpoints,
      debugging: on('debug'),
      staleFrom,
      debugValue: (name) => (app.paused ? ask('lookup', { frame: app.paused.frame, name }) : null),
      onUpdate,
      onMarks: (key, list) => {
        const outline = app.program.project.outline(key);
        if (!outline) return;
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
    app.views = { explorer: explorerView(app), search: searchView(app), outline: outlineView(app), reference: referenceView(app), problems: problemsView(app), output: outputView(app), references: referencesView(app), debug: debugView(app) };

    const session = app.store.session || {};
    if (on('design')) {
      // The form designer: the form beside the code, and its side view. It follows the program, whoever changes it.
      app.designer = createDesigner(app, {
        shown: (isShown, isFolded) => { $('designer').hidden = !isShown; $('splitter-design').hidden = !isShown; $('design-open').hidden = !isFolded; },
        showSide: () => { if (!$('sidebar').hidden) showSide('design', true); },
        persist: persistSoon
      }, { open: session.designOpen !== false });
      app.views.design = app.designer.side;
      $('designer').append(app.designer.element);
      $('design-open').addEventListener('click', () => app.designer.setOpen(true));
      app.program.on(() => app.designer.soon());
      if (session.designWidth) $('designer').style.width = session.designWidth + 'px';
      splitter($('splitter-design'), (e) => {
        const box = $('work').getBoundingClientRect();
        $('designer').style.width = Math.max(200, Math.min(box.width - 200, box.right - e.clientX)) + 'px';
      });
    }
    app.breakpoints = new Map(on('debug') ? Object.entries(session.breakpoints || {}) : []);
    app.side = SIDES.includes(session.side) ? session.side : SIDES[0];
    app.panel = [session.panel, 'output'].find((id) => PANELS.includes(id)) || PANELS[0];
    buildPanel();
    applyLooks();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLooks);
    if (session.sideWidth) $('sidebar').style.width = session.sideWidth + 'px';
    if (session.panelHeight) $('panel').style.height = session.panelHeight + 'px';
    showSide(app.side, SIDES.length > 0 && session.sideOpen !== false);
    showPanel(app.panel, PANELS.length > 0 && !!session.panelOpen);
    $('activity').hidden = !SIDES.length;
    frame.classList.toggle('no-activity', !SIDES.length);
    $('tabs').hidden = !on('tabs');
    $('status').hidden = !on('status');
    frame.classList.toggle('no-status', !on('status'));
    if (options.keys !== false) {
      frame.tabIndex = -1;            // so that a press on nothing in particular leaves the focus inside
      frame.addEventListener('keydown', onKey);
    }
    splitter($('splitter-side'), (e) => { $('sidebar').style.width = Math.max(160, Math.min(600, e.clientX - $('activity').offsetWidth)) + 'px'; });
    splitter($('splitter-panel'), (e) => {
      const box = $('main').getBoundingClientRect();
      $('panel').style.height = Math.max(60, Math.min(box.height - 120, box.bottom - e.clientY)) + 'px';
    });

    window.addEventListener('focus', () => { if (app.folder) app.reloadFolder(); if (settings().autoSave) app.docs.forEach((d) => { if (d.path && isDirty(d)) save(d); }); });
    window.addEventListener('blur', () => { if (settings().autoSave) app.docs.forEach((d) => { if (d.path && isDirty(d)) save(d); }); });

  }

  /** Opens the folder and the files that were open the last time. */
  async function restore() {
    const session = app.store.session || {};
    if (session.folder) { app.folder = session.folder; await loadFolder().then(watchFolder).catch(() => { app.folder = null; }); }
    for (const path of session.files || []) {
      try { if ((await host.stat(path)) === null) continue; const file = await host.read(path); const doc = makeDoc({ path, text: file.text, eol: file.eol, mtime: file.mtime }); app.docs.push(doc); } catch (error) { /* gone */ }
    }
    app.views.explorer.refresh();
    activate(app.docs.find((d) => d.path === session.active) || app.docs[0] || null);
    scheduleCheck(0);
  }

  return { app, start, restore, connect, attach, close };
}
