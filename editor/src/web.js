/*
 * The workbench for a web page. tools/build.js bundles this into web/dist/basic-editor.js, loaded after
 * engine.js, forms.js and lang.js; worker.js and run.js lie beside it. It gives the page BasicScriptEditor:
 *
 *   const editor = await BasicScriptEditor.create(element, { parts, keys, name, workerUrl, runScripts });
 *   if (!editor) return;                   // this browser cannot; the element says so
 *   await editor.restore();                // opens what was open the last time
 *
 * or, for an application with scripts of its own, in place of restore():
 *
 *   const folder = await editor.chooseFolder();        // upon a click; or editor.addFolder(directoryHandle)
 *   const link = await editor.attach({ runtime, folder, name, version, world, createRuntime, reload });
 *
 * attach is the workbench's (workbench.js). editor.files reads what is in the folder (read, sources),
 * for reload. name (of create) keeps the settings and remembered folders of two workbenches apart.
 */
import { createWorkbench } from './workbench.js';
import { browserHost, supported } from './browser-host.js';

/* Beside this script, unless the page says otherwise. */
const beside = (name) => (document.currentScript ? new URL(name, document.currentScript.src).href : name);
const WORKER = beside('worker.js');
/* What a program with forms runs with, in a frame of the page: the engine, the forms runtime, and what runs a program there. */
const RUN_SCRIPTS = [beside('engine.js'), beside('forms.js'), beside('run.js')];

async function create(element, options = {}) {
  if (!supported()) {
    element.textContent = 'The BasicScript editor needs to open folders, which this browser cannot do. Use Chrome or Edge, on an https or localhost address.';
    return null;
  }
  const files = await browserHost(options.name);
  const workbench = createWorkbench(element, { host: files, setTitle: () => {}, workerUrl: options.workerUrl || WORKER, runScripts: options.runScripts || RUN_SCRIPTS }, { parts: options.parts, keys: options.keys });
  await workbench.start();
  const app = workbench.app;

  /* The browser asks before the page goes while there is unsaved work; the session is kept either way. */
  const leaving = (event) => {
    if (app.docs.some((doc) => app.isDirty(doc))) { event.preventDefault(); event.returnValue = ''; }
  };
  window.addEventListener('beforeunload', leaving);

  const pathOf = async (folder) => (typeof folder === 'string' ? folder : files.add(folder));

  /* After a reload of the page, the browser wants a click before a folder may be used again. */
  async function allowed(folder) {
    if (await files.granted(folder)) return true;
    const answer = await app.popups.ask({ message: 'Open "' + folder.split('/')[1] + '" again?', detail: 'The browser asks before a page may use a folder.', buttons: ['Open', 'Not now'], cancel: 1 });
    if (answer !== 0) return false;
    try {
      await files.allow(folder);
      return true;
    } catch (error) {
      app.popups.toast(error.message);
      return false;
    }
  }

  return {
    workbench,
    files,
    chooseFolder: () => files.chooseFolder(),
    addFolder: (handle) => files.add(handle),
    async restore() {
      const session = app.store.session || {};
      if (session.folder) await allowed(session.folder);
      await workbench.restore();
    },
    async attach(application) {
      const folder = await pathOf(application.folder);
      if (!(await allowed(folder))) throw new Error('The folder of the scripts was not opened.');
      return workbench.attach({ ...application, folder });
    },
    /** Takes the workbench's part in the page away. False if the user backs out over unsaved work. */
    async close() {
      if (!(await workbench.close())) return false;
      window.removeEventListener('beforeunload', leaving);
      app.root.replaceChildren();
      return true;
    }
  };
}

window.BasicScriptEditor = { create, supported };
