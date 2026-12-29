/*
 * BasicScript Runner: the Studio started with --runner. A console and Stop, no editor and no debugger.
 *
 * Launched by a host (--pipe), it shows the runs the application has and what they print, by the
 * messages of PROTOCOL.md. On its own it runs the folder it is given (--folder, or Open Folder) in
 * the worker, as the Studio does, and calls Main if there is one. A program with forms runs in a
 * window of its own, and each form it shows has a window.
 */
import { el } from './ui.js';
import { outputView } from './views.js';
import { PROTOCOL } from './host-link.js';
import { windowProgram } from './window-program.js';

const host = window.host;
const $ = (id) => document.getElementById(id);
const out = outputView({});          // no openKey: there is nothing to go to

let connected = false;       // to a host, now
let launched = false;        // by a host: it stays its Runner when the pipe has closed
let folder = null;
let worker = null;
let starting = 0;            // counts the starts and stops, so that one overtaken by another gives way
const runs = new Map();      // the host's runs going on: id -> call

function draw() {
  const running = connected ? runs.size > 0 : !!worker;
  $('run').hidden = launched;
  $('open').hidden = launched;
  $('run').disabled = !folder;
  $('stop').disabled = !running;
  $('state').textContent = running ? '▶ Running…' : '';
}

/* ---- on its own ------------------------------------------------------------------------------ */

function end() {
  if (worker) worker.terminate();
  worker = null;
  draw();
}

async function run() {
  if (launched || !folder) return;
  end();
  const mine = ++starting;
  let files;
  try {
    const sep = (await host.paths()).sep;
    const paths = await host.sources(folder);
    files = await Promise.all(paths.map(async (path) => ({ name: path.slice(folder.length).split(sep).filter(Boolean).join('/'), text: (await host.read(path)).text })));
  } catch (error) {
    return out.info('The folder could not be read: ' + (error.message || error), 'error');
  }
  if (mine !== starting) return;
  out.clear();
  if (!files.length) return out.info('There is nothing to run in ' + folder, 'error');
  out.info('▶ Main — ' + files.length + (files.length === 1 ? ' file' : ' files'));
  // A program with a Page or Control block has forms, and a worker has no place for them.
  const hasForms = files.some((file) => {
    try {
      return BasicScript.parse(file.text, file.name).module.classes.some((declared) => !!declared.designer);
    } catch (error) {
      return false;
    }
  });
  const theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const it = worker = hasForms ? windowProgram(host.program) : new Worker('dist/worker.js');
  it.onmessage = (event) => {
    const m = event.data;
    if (worker !== it) return;
    if (m.type === 'print') out.print(m.lines);
    else if (m.type === 'done') { out.info('✔ Finished in ' + m.ms + ' ms', 'ok'); end(); }
    else if (m.type === 'failed') { out.failure(m); end(); }
    else if (m.type === 'error') out.failure(m);
  };
  it.onerror = (event) => { out.info('The program could not be started: ' + event.message, 'error'); end(); };
  it.postMessage({ type: 'run', files, call: 'Main', optional: true, breakpoints: {}, pauseOnError: false, debug: false, theme });
  draw();
}

function open(chosen) {
  if (!chosen) return undefined;
  folder = chosen;
  document.title = folder + ' — BasicScript Runner';
  return run();
}

function stop() {
  if (connected) return runs.forEach((call, id) => host.pipe.send({ type: 'stop', run: id }));
  if (!worker) return undefined;
  starting++;
  end();
  return out.info('■ Stopped', 'error');
}

/* ---- with a host ----------------------------------------------------------------------------- */

const RECEIVE = {
  welcome(m) {
    connected = true;
    out.info('Connected to ' + ((m.host && m.host.name) || 'the application'), 'ok');
  },
  refused(m) { out.info(m.message, 'error'); },
  started(m) {
    runs.set(m.run, m.call || 'Main');
    out.info('▶ ' + (m.call || 'Main') + (m.cause === 'event' ? ' — event ' + (m.event || '') : ''));
  },
  print(m) { out.print(m.lines); },
  done(m) {
    if (!runs.has(m.run)) return;
    const call = runs.get(m.run);
    runs.delete(m.run);
    out.info(m.stopped ? '■ ' + call + ' stopped' : '✔ ' + call + ' finished in ' + m.ms + ' ms', m.stopped ? 'error' : 'ok');
  },
  failed(m) {
    if (runs.delete(m.run)) out.failure(m);
  },
  paused(m) { host.pipe.send({ type: 'debug', run: m.run, action: 'resume' }); },     // a Stop statement: nobody debugs here
  reloaded() { out.info('The application reloaded the scripts', 'ok'); },
  'reload-failed'(m) {
    out.info('The application could not reload the scripts, and still runs the old ones.', 'error');
    out.failure(m);
  }
};

async function connect() {
  host.pipe.onMessage((m) => {
    if (Object.prototype.hasOwnProperty.call(RECEIVE, m.type)) RECEIVE[m.type](m);
    draw();
  });
  host.pipe.onClose((reason) => {
    out.info(reason || (connected ? 'Host disconnected' : 'The application could not be reached.'), 'error');
    connected = false;
    runs.clear();
    draw();
  });
  if (!(await host.pipe.connect())) return false;
  host.pipe.send({ type: 'hello', protocol: PROTOCOL, role: 'runner', pauseOnError: false });
  return true;
}

/* ---- starting -------------------------------------------------------------------------------- */

const COMMANDS = {
  'folder.open': async () => { if (!launched) await open(await host.chooseFolder()); },
  'run.start': run,
  'run.stop': stop,
  'output.clear': () => out.clear()
};

async function start() {
  $('console').append(out.element);
  $('open').addEventListener('click', () => COMMANDS['folder.open']());
  $('run').addEventListener('click', run);
  $('stop').addEventListener('click', stop);
  $('clear').addEventListener('click', () => out.clear());
  host.onCommand((command) => { if (Object.prototype.hasOwnProperty.call(COMMANDS, command)) COMMANDS[command](); });
  launched = await connect();
  draw();
  if (launched) return;
  const given = await host.runnerFolder();
  if (given) await open(given);
  else out.info('Open a folder to run its program.');
  draw();
}

start();
