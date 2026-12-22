/* A second workbench on the Studio's page, with a platform of its own, as an application would make one. */
import { createWorkbench } from '../../src/workbench.js';

const none = async () => null;
window.embed = async (options) => {
  const element = document.body.appendChild(document.createElement('div'));
  element.style.cssText = 'position:fixed;inset:0;z-index:5';
  let settings = {};
  const host = {
    readSettings: async () => settings, writeSettings: async (value) => { settings = value; },
    paths: async () => ({ home: '/', docs: '/', sep: '/' }), list: async () => [], sources: async () => [], stat: none, ask: async () => 1
  };
  const workbench = createWorkbench(element, { host, setTitle: () => {}, workerUrl: 'dist/worker.js' }, options);
  await workbench.start();
  return workbench;
};

/*
 * An application with a live Runtime in the same page as its workbench. The files are real ones, reached
 * the way the Studio reaches them; the settings are kept apart from the Studio's.
 */
window.application = async (folder) => {
  const B = window.BasicScript;
  const element = document.body.appendChild(document.createElement('div'));
  element.style.cssText = 'position:fixed;inset:0;z-index:6';
  let settings = {};
  const host = { ...window.host, readSettings: async () => settings, writeSettings: async (value) => { settings = value; } };
  const workbench = createWorkbench(element, { host, setTitle: () => {}, workerUrl: 'dist/worker.js' });
  await workbench.start();

  const printed = [];
  const load = async () => {
    const runtime = new B.Runtime({ host: { print: (line) => printed.push(line) } });
    const file = await host.read(folder + '/App.bas');
    runtime.load(B.compile(file.text, { name: 'App.bas' }));
    runtime.link();
    await runtime.run();
    return runtime;
  };
  const runtime = await load();
  const createRuntime = () => new B.Runtime({ host: { print: (line) => printed.push('unsaved: ' + line) } });
  const options = { runtime, createRuntime, reload: load, folder, name: 'Sample', version: '1' };
  return { workbench, printed, options, link: await workbench.attach(options) };
};
