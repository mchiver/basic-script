/*
 * Where a program runs. build.js puts the engine in front of this file; BasicScript is a global here.
 *
 *   in   { type: 'run', files: [{ name, text }], call: 'Main' | '', optional, maxSteps, maxMs, breakpoints: { file: [line] }, pauseOnError, debug }
 *   out  { type: 'print', lines: [text] }                     Debug.Print, a few at a time
 *        { type: 'done', ms }                                  the program ended
 *        { type: 'failed', kind: 'compile' | 'runtime' | 'other', errors: [{ script, line, column, message, number? }], stack }
 *
 * The debugger:
 *   in   { type: 'breakpoints', script, lines }                the breakpoints of one file, from now on
 *        { type: 'debug', action: 'resume' | 'stepInto' | 'stepOver' | 'stepOut' | 'pause' }
 *        { type: 'ask', id, what: 'variables' | 'expand' | 'lookup', frame, ref, name }     only while paused
 *   out  { type: 'breakpoints', script, asked, used }          where they ended up: a line with no statement moves down
 *        { type: 'paused', reason, script, line, stack, error }
 *        { type: 'resumed' }
 *        { type: 'answer', id, result }
 *
 * The window stops a program by ending this worker, so a program that never returns costs nothing.
 *
 * A program with forms runs in a window instead (run-forms.js), with this file after its seat there:
 * self.runSeat = { post(message), listen(receive), runtime(options, job, failed), after(runtime, job), held(isHeld) }.
 */
'use strict';

(function () {
  var pending = [];
  var timer = null;
  var debug = null;
  var held = null;      // the pause the program is held at, or null
  var seat = self.runSeat || null;      // where this file runs in a window, else null

  function post(message) {
    if (seat) seat.post(message);
    else self.postMessage(message);
  }

  function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending.length) return;
    var lines = pending;
    pending = [];
    post({ type: 'print', lines: lines });
  }

  function print(line) {
    pending.push(String(line));
    if (pending.length >= 200) flush();
    else if (!timer) timer = setTimeout(flush, 30);
  }

  function errorOf(e) {
    return { script: e.script, line: e.line, column: e.column, message: e.message, number: e.number };
  }

  function failure(error) {
    flush();
    if (error instanceof BasicScript.CompileError) {
      return { type: 'failed', kind: 'compile', errors: error.errors.map(errorOf) };
    }
    if (error instanceof BasicScript.RuntimeError) {
      return {
        type: 'failed', kind: 'runtime',
        errors: [errorOf(error)],
        stack: (error.basicStack || []).map(function (f) { return { procedure: f.procedure, script: f.script, line: f.line }; })
      };
    }
    return { type: 'failed', kind: 'other', errors: [{ message: String((error && error.message) || error) }] };
  }

  function setBreakpoints(script, lines) {
    var used = debug.breakpoints(script, lines);
    post({ type: 'breakpoints', script: script, asked: lines, used: used });
  }

  function paused(at) {
    held = at;
    if (seat) seat.held(true);
    flush();
    var error = at.error && failure(at.error);
    post({ type: 'paused', reason: at.reason, script: at.script, line: at.line, stack: at.stack, error: error });
  }

  function resumed() {
    held = null;
    if (seat) seat.held(false);
    post({ type: 'resumed' });
  }

  async function run(job) {
    var started = Date.now();
    try {
      var options = { maxSteps: job.maxSteps || Infinity, maxMs: job.maxMs || Infinity, host: { print: print } };
      var runtime = null;
      if (seat) {
        runtime = seat.runtime(options, job, function (error) {
          var message = failure(error);
          message.type = 'error';
          post(message);
        });
      } else {
        runtime = new BasicScript.Runtime(options);
      }
      // With no debugger attached, a Stop statement goes past: for where there is nobody to continue.
      if (job.debug !== false) debug = runtime.debug({ pause: paused, resume: resumed, pauseOnError: job.pauseOnError });
      job.files.forEach(function (file) { runtime.load(BasicScript.compile(file.text, { name: file.name })); });
      // Linked before anything runs, so that breakpoints can be put on lines that have statements.
      runtime.link();
      Object.keys(job.breakpoints || {}).forEach(function (script) { setBreakpoints(script, job.breakpoints[script]); });
      await runtime.run();
      if (job.call) {
        if (runtime.has(job.call)) await runtime.call(job.call, []);
        else if (!job.optional) throw new Error('There is no public Sub or Function called ' + job.call + '.');
        else if (seat) throw new Error('The program has forms, and no Sub ' + job.call + ' to show one. Run Current File Only shows the form of the file on screen.');
      }
      if (seat) await seat.after(runtime, job);
      flush();
      post({ type: 'done', ms: Date.now() - started });
    } catch (error) {
      post(failure(error));
    }
  }

  function receive(m) {
    if (m.type === 'run') run(m);
    else if (!debug) return;
    else if (m.type === 'breakpoints') setBreakpoints(m.script, m.lines);
    else if (m.type === 'debug') debug[m.action]();
    else if (m.type === 'ask') {
      var result = null;
      if (held) result = m.what === 'variables' ? held.variables(m.frame) : m.what === 'expand' ? held.expand(m.ref) : held.lookup(m.frame, m.name);
      post({ type: 'answer', id: m.id, result: result });
    }
  }

  if (seat) seat.listen(receive);
  else self.onmessage = function (event) { receive(event.data); };
})();
