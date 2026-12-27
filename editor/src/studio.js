/*
 * BasicScript Studio: the workbench in the editor's own window, with what only that window has:
 * the native menu, the title, closing, the pipe from a host and the last session.
 */
import { createWorkbench } from './workbench.js';
import { hostLink } from './host-link.js';

const host = window.host;
const workbench = createWorkbench(document.getElementById('app'), {
  host,
  setTitle: (title) => { document.title = title; },
  workerUrl: 'dist/worker.js',
  program: host.program           // where a program with forms runs
}, { keys: false });          // the native menu has them

async function start() {
  await workbench.start();
  window.app = workbench.app;       // for the tests and for the curious: window.app in the developer tools
  host.onCommand(async (command, argument) => {
    if (command !== 'app.closing') workbench.app.command(command, argument);
    else if (await workbench.close()) host.allowClose();
  });
  // Launched by a host, the editor opens what the host says; otherwise what was open last time.
  if (!(await workbench.connect(hostLink))) await workbench.restore();
}

start();
