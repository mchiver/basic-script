/*
 * The host's half of editor/PROTOCOL.md: an application gives a front end (the Studio or the
 * Runner) its runs and its debugger over a pipe. Node only.
 *
 *   const adapter = require('@mchiver/basic-script/adapter');
 *   const link = await adapter.listen({
 *     path: adapter.pipeName(),            // then launch the front end with --pipe <link.path>
 *     runtime,                             // the live Runtime
 *     name, version,                       // of the application
 *     folder,                              // where the scripts are; a script's name is its path within it
 *     world,                               // the definitions of the host object
 *     createRuntime,                       // () => a new Runtime, for text the front end sends to run
 *     reload                               // (names) => the front end changed these files; see below
 *   });
 *   link.call('Button_Click', [], { event: 'click' });   // in place of runtime.call, so that it is seen
 *   link.setWorld(world);
 *   link.setRuntime(runtime);            // in place of the live one, after loading the scripts again
 *   await link.close();
 *
 * The front end sees as runs what goes through link.call, what it asks for itself, and the handlers
 * of events that host objects raise. It does not see runtime.run, create or callMethod.
 *
 * reload decides what a saved, created, renamed or deleted file means to the application. To take
 * the change now, it loads the folder into a new Runtime, runs its module code and returns it (or
 * a promise of it): that becomes the live one. Module variables start afresh; runs already going
 * finish on the old one. Returning nothing leaves things as they are; a throw is shown to the
 * person editing, and the old Runtime stays.
 */
'use strict';

const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const BasicScript = require('./index.js');

const PROTOCOL = 1;
const ACTIONS = ['resume', 'stepInto', 'stepOver', 'stepOut', 'pause'];

/** A name for a pipe that nobody else has: on Unix, a socket in a folder only this user can open. */
function pipeName() {
  if (process.platform === 'win32') return '\\\\.\\pipe\\basic-script-' + crypto.randomBytes(12).toString('hex');
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-')), 'host.sock');
}

function errorOf(e) {
  return { script: e.script, line: e.line, column: e.column, message: e.message, number: e.number };
}

/* The same shape as the failures of the editor's worker (editor/src/worker.js). */
function failure(error) {
  if (error instanceof BasicScript.CompileError) return { kind: 'compile', errors: error.errors.map(errorOf) };
  if (error instanceof BasicScript.RuntimeError) {
    return {
      kind: 'runtime',
      errors: [errorOf(error)],
      stack: (error.basicStack || []).map(function (f) { return { procedure: f.procedure, script: f.script, line: f.line }; })
    };
  }
  return { kind: 'other', errors: [{ message: String((error && error.message) || error) }] };
}

class Link {
  constructor(options) {
    this.options = options;
    this.path = options.path;
    this.world = options.world || {};
    this.socket = null;            // the front end, once it has said hello
    this.server = null;
    this._sockets = new Set();
    this._runs = new Map();        // id -> run in flight
    this._nextRun = 1;
    this._breakpoints = new Map(); // script -> lines asked for
    this._reloading = Promise.resolve();
    this._hosts = new Map();       // a Runtime's host -> { users, restore }, while its print and handle are ours
    this._pauseOnError = false;
    this._live = this._attach(options.runtime);
    this._attached = new Set([this._live]);
  }

  /* Takes over a host's print and handle, once however many Runtimes share the host. Returns what gives them back. */
  _takeHost(host) {
    const self = this;
    let taken = this._hosts.get(host);
    if (!taken) {
      const own = ['print', 'handle'].filter(function (key) { return Object.prototype.hasOwnProperty.call(host, key); });
      const print = host.print;
      const handle = host.handle;
      host.print = function (line, run) {
        const mine = self._runs.get(run);
        if (mine) self._print(mine, line);
        if (typeof print === 'function') return print.apply(host, arguments);
      };
      host.handle = function (info, start) {
        const inner = typeof handle !== 'function' ? start : function (limits) {
          return handle.call(host, info, function (theirs) { return start(Object.assign({}, theirs, limits)); });
        };
        const attached = Array.from(self._attached).find(function (a) { return a.runtime === info.runtime; });
        return attached ? self._event(attached, info, inner) : inner();
      };
      taken = {
        users: 0,
        restore: function () {
          if (own.indexOf('print') >= 0) host.print = print;
          else delete host.print;
          if (own.indexOf('handle') >= 0) host.handle = handle;
          else delete host.handle;
        }
      };
      this._hosts.set(host, taken);
    }
    taken.users++;
    return function () {
      if (--taken.users > 0) return;
      taken.restore();
      self._hosts.delete(host);
    };
  }

  /* Takes over a Runtime's print and debugger. */
  _attach(runtime) {
    const self = this;
    const attached = { runtime: runtime, restore: this._takeHost(runtime.host) };
    attached.debug = runtime.debug({
      each: true,
      pauseOnError: this._pauseOnError,
      pause: function (at) { self._paused(at); },
      resume: function (at) { self._resumed(at); }
    });
    return attached;
  }

  /* ---- Runs ---- */

  _begin(attached, started) {
    const run = {
      id: this._nextRun++,
      attached: attached,
      started: started,
      control: new AbortController(),
      began: Date.now(),
      lines: [],
      shown: null,                 // the Pause the front end knows of
      waiting: []                  // further threads of this run that are held
    };
    this._runs.set(run.id, run);
    this._send(Object.assign({ type: 'started', run: run.id }, started));
    return run;
  }

  _end(run, message) {
    this._flush(run);
    this._runs.delete(run.id);
    this._send(Object.assign({ run: run.id }, message));
    this._retire(run.attached);
  }

  /* ---- Runtimes ---- */

  /* Lets go of a Runtime that is not the live one, once no run of it is left. */
  _retire(attached) {
    if (attached === this._live || !this._attached.has(attached)) return;
    if (Array.from(this._runs.values()).some(function (run) { return run.attached === attached; })) return;
    this._quiet(attached);
    attached.restore();
    this._attached.delete(attached);
  }

  /* Takes from a Runtime's debugger everything that would hold a script. */
  _quiet(attached) {
    const debug = attached.debug;
    debug.pauseOnError = false;
    attached.runtime._units.forEach(function (unit) { debug.breakpoints(unit.name, []); });
  }

  /** Makes another Runtime the live one. Its module code must have run already. */
  setRuntime(runtime) {
    if (runtime === this._live.runtime) return;
    runtime.link();
    const next = this._attach(runtime);
    this._breakpoints.forEach(function (lines, script) { next.debug.breakpoints(script, lines); });
    const old = this._live;
    this._live = next;
    this._attached.add(next);
    this._retire(old);
  }

  /* Files of the folder were changed by the front end: one reload at a time, in order. */
  _changed(names) {
    if (typeof this.options.reload !== 'function') return;
    this._reloading = this._reloading.then(async () => {
      try {
        const runtime = await this.options.reload(names);
        if (!runtime) return;
        this.setRuntime(runtime);
        this._send({ type: 'reloaded' });
      } catch (error) {
        this._send(Object.assign({ type: 'reload-failed' }, failure(error)));
      }
    });
  }

  /*
   * Reports how a run turned out. What it returns fails as the run did, so that a host which
   * leaves a failure unhandled still hears of it.
   */
  _follow(run, promise) {
    const self = this;
    return promise.then(function (value) {
      self._end(run, { type: 'done', ms: Date.now() - run.began });
      return value;
    }, function (error) {
      if (error instanceof BasicScript.AbortError) self._end(run, { type: 'done', ms: Date.now() - run.began, stopped: true });
      else self._end(run, Object.assign({ type: 'failed' }, failure(error)));
      throw error;
    });
  }

  /** runtime.call as a run of its own, which the front end sees. limits may name the event that caused it. */
  call(name, args, limits) {
    const given = Object.assign({}, limits);
    const run = this._begin(this._live, given.event === undefined ?
      { cause: 'request', call: name } : { cause: 'event', call: name, event: given.event });
    const outer = given.signal;
    if (outer) {
      if (outer.aborted) run.control.abort();
      else outer.addEventListener('abort', function () { run.control.abort(); }, { once: true });
    }
    delete given.event;
    given.run = run.id;
    given.signal = run.control.signal;
    return this._follow(run, this._live.runtime.call(name, args, given));
  }

  /* A handler of an event that a host object raised, as a run of its own. */
  _event(attached, info, start) {
    const run = this._begin(attached, { cause: 'event', call: info.procedure, event: info.event });
    return this._follow(run, start({ run: run.id, signal: run.control.signal })).catch(function (error) {
      /* The front end stopped it: whoever raised the event has nothing to hear of. */
      if (!(error instanceof BasicScript.AbortError)) throw error;
    });
  }

  /* The front end's F5. */
  _request(m) {
    let attached = this._live;
    if (m.files) {
      if (typeof this.options.createRuntime !== 'function') {
        this._send({ type: 'declined', request: m.request, message: 'This application cannot run text it does not have.' });
        return;
      }
      /* Apart from the live handlers, for this run only. */
      try {
        attached = this._attach(this.options.createRuntime());
      } catch (error) {
        this._send({ type: 'declined', request: m.request, message: String((error && error.message) || error) });
        return;
      }
      this._attached.add(attached);
    }
    this._setPauseOnError(m.pauseOnError === true);
    const run = this._begin(attached, { cause: 'request', request: m.request, call: m.call });
    this._follow(run, this._execute(run, m)).catch(function () {});       // the front end has been told
  }

  async _execute(run, m) {
    const runtime = run.attached.runtime;
    const limits = { run: run.id, signal: run.control.signal };
    if (m.maxSteps) limits.maxSteps = m.maxSteps;
    if (m.maxMs) limits.maxMs = m.maxMs;
    (m.files || []).forEach(function (file) { runtime.load(BasicScript.compile(file.text, { name: file.name })); });
    runtime.link();
    Object.keys(m.breakpoints || {}).forEach((script) => this._setBreakpoints(script, m.breakpoints[script]));
    /* A Runtime made for this run has none of the breakpoints set before it. */
    if (run.attached !== this._live) this._breakpoints.forEach(function (lines, script) { run.attached.debug.breakpoints(script, lines); });
    await runtime.run(limits);
    if (!m.call) return;
    if (runtime.has(m.call)) await runtime.call(m.call, [], limits);
    else if (!m.optional) throw new Error('There is no public Sub or Function called ' + m.call + '.');
  }

  /* ---- Output ---- */

  _print(run, line) {
    run.lines.push(String(line));
    if (run.lines.length >= 200) this._flush(run);
    else if (run.lines.length === 1) setImmediate(() => this._flush(run));
  }

  _flush(run) {
    if (!run.lines.length) return;
    this._send({ type: 'print', run: run.id, lines: run.lines.splice(0) });
  }

  /* ---- Debugger ---- */

  _setPauseOnError(value) {
    this._pauseOnError = value;
    this._attached.forEach(function (a) { a.debug.pauseOnError = value; });
  }

  _setBreakpoints(script, lines) {
    this._breakpoints.set(script, lines);
    let used = null;
    this._attached.forEach(function (attached) {
      const at = attached.debug.breakpoints(script, lines);
      if (used === null) used = at;
    });
    this._send({ type: 'breakpoints', script: script, asked: lines, used: used });
  }

  _paused(at) {
    const run = this._runs.get(at.run);
    /* With no front end, or for a thread that is no run of ours, nobody could let it go on. */
    if (!this.socket || !run) {
      at.resume();
      return;
    }
    if (run.shown) run.waiting.push(at);
    else this._show(run, at);
  }

  _show(run, at) {
    run.shown = at;
    this._flush(run);
    this._send({
      type: 'paused', run: run.id, reason: at.reason, script: at.script, line: at.line, stack: at.stack,
      error: at.error && failure(at.error)
    });
  }

  _resumed(at) {
    const run = this._runs.get(at.run);
    if (!run) return;
    if (run.shown !== at) {
      run.waiting = run.waiting.filter(function (other) { return other !== at; });
      return;
    }
    run.shown = null;
    this._send({ type: 'resumed', run: run.id });
    const next = run.waiting.shift();
    if (next) this._show(run, next);
  }

  _debug(m) {
    const run = this._runs.get(m.run);
    if (!run || ACTIONS.indexOf(m.action) < 0) return;
    if (m.action === 'pause') run.attached.debug.pause(run.id);
    else if (run.shown) run.shown[m.action]();
  }

  _ask(m) {
    const run = this._runs.get(m.run);
    const at = run && run.shown;
    let result = null;
    if (at) {
      if (m.what === 'variables') result = at.variables(m.frame);
      else if (m.what === 'expand') result = at.expand(m.ref);
      else if (m.what === 'lookup') result = at.lookup(m.frame, m.name);
    }
    this._send({ type: 'answer', run: m.run, id: m.id, result: result });
  }

  /* ---- The pipe ---- */

  _send(message) {
    if (this.socket) this.socket.write(JSON.stringify(message) + '\n');
  }

  setWorld(world) {
    this.world = world;
    this._send({ type: 'world', world: world });
  }

  _hello(socket, m) {
    let refusal = null;
    if (this.socket) refusal = 'A front end is connected already.';
    else if (m.protocol !== PROTOCOL) {
      refusal = 'The protocols differ: the application speaks ' + PROTOCOL + ' and the front end ' + m.protocol + '. ' +
        (m.protocol < PROTOCOL ? 'The front end' : 'The application') + ' is the older one.';
    }
    if (refusal) {
      socket.end(JSON.stringify({ type: 'refused', message: refusal }) + '\n');
      return;
    }
    this.socket = socket;
    this._setPauseOnError(m.pauseOnError === true);
    this._live.runtime.link();
    this._send({
      type: 'welcome', protocol: PROTOCOL,
      host: { name: this.options.name, version: this.options.version },
      folder: this.options.folder, world: this.world
    });
    /* What was in flight already. */
    this._runs.forEach((run) => this._send(Object.assign({ type: 'started', run: run.id }, run.started)));
  }

  _receive(socket, m) {
    if (m.type === 'hello') this._hello(socket, m);
    else if (socket !== this.socket) return;
    else if (m.type === 'run') {
      /* After a reload that is under way, so that it runs what was saved. */
      this._reloading.then(() => { if (socket === this.socket) this._request(m); });
    } else if (m.type === 'changed') this._changed(m.names);
    else if (m.type === 'stop') {
      const run = this._runs.get(m.run);
      if (run) run.control.abort();
    } else if (m.type === 'breakpoints') this._setBreakpoints(m.script, m.lines);
    else if (m.type === 'debug') this._debug(m);
    else if (m.type === 'ask') this._ask(m);
    else if (m.type === 'pauseOnError') this._setPauseOnError(m.value === true);
    /* A type that is not known is ignored. */
  }

  _connected(socket) {
    let buffered = '';
    this._sockets.add(socket);
    socket.setEncoding('utf8');
    socket.on('data', (text) => {
      const lines = (buffered + text).split('\n');
      buffered = lines.pop();
      lines.forEach((line) => {
        /* What the front end sends must not bring the application down. */
        try {
          const m = JSON.parse(line);
          if (m && typeof m === 'object') this._receive(socket, m);
        } catch (error) {
          if (typeof this.options.onError === 'function') this.options.onError(error);
        }
      });
    });
    socket.on('error', function () {});          // 'close' follows
    socket.on('close', () => {
      this._sockets.delete(socket);
      if (socket === this.socket) this._disconnected();
    });
  }

  /* Held runs are stopped; the others go on and are not held after this. */
  _disconnected() {
    this.socket = null;
    this._pauseOnError = false;
    this._breakpoints.clear();
    this._attached.forEach((attached) => this._quiet(attached));
    this._runs.forEach(function (run) {
      if (run.shown) run.control.abort();
    });
  }

  /** Closes the pipe, and gives the Runtime its own print back. */
  close() {
    if (this.socket) this._disconnected();
    this._sockets.forEach(function (socket) { socket.destroy(); });
    this._attached.forEach(function (attached) { attached.restore(); });
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

/** Creates the pipe and waits for a front end on it. */
function listen(options) {
  const link = new Link(options);
  link.server = net.createServer(function (socket) { link._connected(socket); });
  return new Promise(function (resolve, reject) {
    link.server.once('error', reject);
    link.server.listen(options.path, function () {
      link.server.removeListener('error', reject);
      if (process.platform !== 'win32') fs.chmodSync(options.path, 0o600);
      resolve(link);
    });
  });
}

module.exports = { PROTOCOL, listen, pipeName };
