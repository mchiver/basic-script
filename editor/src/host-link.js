/*
 * The front end's side of a connected host (PROTOCOL.md). The messages come over a bridge: the
 * pipe the main process holds, when the Studio was launched with --pipe, or page-link.js, when the
 * application is in the same page. This turns them into what the window shows, and the window's
 * commands into messages. Unlike the worker, a host has several runs at once, and starts
 * some itself. One held run is shown at a time, the others after it.
 */
import { normalize } from './host-api.js';

export const PROTOCOL = 1;

export function hostLink(app, ui, bridge = app.host.pipe) {
  const runs = new Map();      // run id -> { id, call, mine, files }
  const held = [];             // the paused messages; the first is the one shown
  let sent = null;             // the files of the F5 that has not started yet
  let request = 0;
  let greeted = () => {};      // ends the wait for the host's welcome
  const touched = new Set();   // names of files changed, not yet told

  const link = {
    ready: false,
    /** Settles when the host's folder is open and it has the breakpoints: false if it refused. */
    welcomed: new Promise((resolve) => { greeted = resolve; }),
    /** Is anything going on in the host? */
    get running() { return runs.size > 0; }
  };

  /* A script of the folder is known to the host by its path within it, with "/". */
  const nameOf = (key) => (app.folder && key.startsWith(app.folder + link.sep) ? key.slice(app.folder.length + 1).split(link.sep).join('/') : key);
  const keyOf = (name) => {
    const key = app.folder + link.sep + String(name).split('/').join(link.sep);
    return app.program.names().includes(key) ? key : name;
  };
  const send = (message) => bridge.send(message);

  /** The text a run has of a script, if it is known: what was sent, or else a file that has no changes. */
  function textOf(run, key) {
    if (run && run.files) {
      const file = run.files.find((f) => f.key === key);
      return file ? file.text : null;
    }
    return ui.changed(key) ? null : app.program.text(key);
  }

  function failed(run, m) {
    const errors = m.errors.map((e) => (e.script === undefined ? e : { ...e, script: keyOf(e.script) }));
    const failure = { ...m, errors, stack: (m.stack || []).map((f) => ({ ...f, script: keyOf(f.script) })) };
    app.views.output.failure(failure);
    const error = errors[0];
    const text = m.kind === 'runtime' && error.script !== undefined ? textOf(run, error.script) : null;
    if (text !== null) ui.showFailure(error, [{ name: error.script, text }]);
  }

  function show() {
    const m = held[0];
    if (!m) return;
    if (m.error && !m.reported) {
      m.reported = true;
      failed(runs.get(m.run), m.error);
    }
    const stack = m.stack.map((f) => ({ ...f, script: keyOf(f.script) }));
    ui.held({ ...m, stack });
  }

  /** The run is held no longer, because it went on or ended. */
  function unhold(id) {
    const at = held.findIndex((m) => m.run === id);
    if (at < 0) return;
    held.splice(at, 1);
    if (at === 0) {
      ui.released();
      show();
    }
  }

  const RECEIVE = {
    welcome(m) {
      link.ready = true;
      app.views.output.info('Connected to ' + ((m.host && m.host.name) || 'the application'), 'ok');
      // What the application says of forms: with none, a Page block is the mistake it would be there.
      app.program.setHostForms(m.forms === true);
      if (app.designer) app.designer.refresh();
      return ui.openFolder(m.folder).then(() => {
        link.world(m.world);
        app.breakpoints.forEach((lines, key) => link.breakpoints(key, lines));
        greeted(true);
      }).catch((error) => {
        app.views.output.info('The application\'s folder could not be opened: ' + (error.message || error), 'error');
        greeted(false);
      });
    },
    refused(m) { app.views.output.info(m.message, 'error'); greeted(false); },
    reloaded() { app.views.output.info('The application reloaded the scripts', 'ok'); },
    'reload-failed'(m) {
      app.views.output.info('The application could not reload the scripts, and still runs the old ones.', 'error');
      failed(null, m);
    },
    world(m) { link.world(m.world); },
    started(m) {
      const mine = m.request !== undefined && m.request === request;
      runs.set(m.run, { id: m.run, call: m.call, mine, files: mine ? sent : null });
      app.views.output.info('▶ ' + (m.call || 'Main') + (m.cause === 'event' ? ' — event ' + (m.event || '') : ''));
      ui.changedState();
    },
    declined(m) { app.views.output.info(m.message, 'error'); },
    print(m) { app.views.output.print(m.lines); },
    done(m) {
      const run = runs.get(m.run);
      if (!run) return;
      runs.delete(m.run);
      unhold(m.run);
      app.views.output.info((m.stopped ? '■ ' + (run.call || 'Main') + ' stopped' : '✔ ' + (run.call || 'Main') + ' finished in ' + m.ms + ' ms'), m.stopped ? 'error' : 'ok');
      ui.changedState();
    },
    failed(m) {
      const run = runs.get(m.run);
      if (!run) return;
      const reported = held.some((h) => h.run === m.run && h.reported) || run.reported;
      runs.delete(m.run);
      unhold(m.run);
      if (!reported) failed(run, m);
      ui.changedState();
    },
    paused(m) {
      // With the debugger switched off, nobody could continue a Stop statement.
      if (!app.allowed('debug.continue')) return send({ type: 'debug', run: m.run, action: 'resume' });
      const run = runs.get(m.run);
      if (run && m.error) run.reported = true;
      held.push(m);
      if (held.length === 1) show();
    },
    resumed(m) { unhold(m.run); },
    answer(m) { ui.answered(m); },
    breakpoints(m) {
      const key = keyOf(m.script);
      const text = m.used && textOf(null, key);
      if (text !== null && text !== undefined) ui.moveBreakpoints({ ...m, script: key }, [{ name: key, text }]);
    }
  };

  link.connect = async function () {
    link.sep = (await app.host.paths()).sep;
    bridge.onMessage((m) => { if (Object.prototype.hasOwnProperty.call(RECEIVE, m.type)) RECEIVE[m.type](m); });
    bridge.onClose((message) => {
      const was = link.ready;
      link.ready = false;
      runs.clear();
      held.length = 0;
      ui.released();
      app.program.setHostForms(null);
      app.program.setWorld({ designers: {}, types: [], globals: [] });
      if (app.designer) app.designer.refresh();
      ui.check();
      app.views.output.info(message || (was ? 'Host disconnected' : 'The application could not be reached.'), 'error');
      ui.changedState();
    });
    if (!(await bridge.connect())) return false;
    send({ type: 'hello', protocol: PROTOCOL, role: 'studio', pauseOnError: ui.settings().pauseOnError });
    return true;
  };

  link.world = (world) => {
    const read = normalize(JSON.stringify(world || {}));
    read.problems.forEach((p) => app.views.output.info('Host definitions: ' + p.message, 'error'));
    app.program.setWorld(read.world);
    ui.check();
  };

  /** F5. The host runs what it has; text it does not have is sent, for this run only. */
  link.run = (scope, call, keys) => {
    runs.forEach((run) => { if (run.mine) send({ type: 'stop', run: run.id }); });
    const s = ui.settings();
    const unsaved = scope === 'file' || keys.some((key) => ui.changed(key));
    sent = unsaved ? keys.map((key) => ({ key, text: app.program.text(key) })) : null;
    const breakpoints = Object.fromEntries(keys.filter((key) => (app.breakpoints.get(key) || []).length).map((key) => [nameOf(key), app.breakpoints.get(key)]));
    const message = { type: 'run', request: ++request, call: call || 'Main', optional: !call, maxSteps: s.maxSteps, maxMs: s.maxMs, pauseOnError: s.pauseOnError, breakpoints };
    if (sent) message.files = sent.map((f) => ({ name: nameOf(f.key), text: f.text }));
    send(message);
  };

  /** Stops the run that is shown held; with none held, every run. */
  link.stop = () => {
    (held.length ? [held[0].run] : Array.from(runs.keys())).forEach((run) => send({ type: 'stop', run }));
  };

  link.debug = (action) => {
    if (action === 'pause') runs.forEach((run) => send({ type: 'debug', run: run.id, action }));
    else if (held.length) send({ type: 'debug', run: held[0].run, action });
  };

  link.ask = (id, what, more) => send({ type: 'ask', run: held[0] && held[0].run, id, what, ...more });
  link.breakpoints = (key, lines) => send({ type: 'breakpoints', script: nameOf(key), lines });
  link.pauseOnError = (value) => send({ type: 'pauseOnError', value });

  /** Files were written, renamed or deleted: those of the folder are told to the host, together. */
  link.changed = (...paths) => {
    paths.filter((p) => p.startsWith(app.folder + link.sep)).forEach((p) => {
      if (!touched.size) setTimeout(() => { if (link.ready) send({ type: 'changed', names: Array.from(touched) }); touched.clear(); }, 50);
      touched.add(nameOf(p));
    });
  };

  return link;
}
