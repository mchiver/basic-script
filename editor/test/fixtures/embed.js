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
