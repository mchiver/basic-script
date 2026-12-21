/*
 * Where a program runs. build.js puts the engine in front of this file; BasicScript is a global here.
 *
 *   in   { type: 'run', files: [{ name, text }], call: 'Main' | '', optional, maxSteps, maxMs }
 *   out  { type: 'print', lines: [text] }                     Debug.Print, a few at a time
 *        { type: 'done', ms }                                  the program ended
 *        { type: 'failed', kind: 'compile' | 'runtime' | 'other', errors: [{ script, line, column, message, number? }], stack }
 *
 * The window stops a program by ending this worker, so a program that never returns costs nothing.
 */
'use strict';

(function () {
  var pending = [];
  var timer = null;

  function flush() {
    timer = null;
    if (!pending.length) return;
    var lines = pending;
    pending = [];
    self.postMessage({ type: 'print', lines: lines });
  }

  function print(line) {
    pending.push(String(line));
    if (pending.length >= 200) flush();
    else if (!timer) timer = setTimeout(flush, 30);
  }

  function failure(error) {
    flush();
    if (error instanceof BasicScript.CompileError) {
      return { type: 'failed', kind: 'compile', errors: error.errors.map(function (e) { return { script: e.script, line: e.line, column: e.column, message: e.message }; }) };
    }
    if (error instanceof BasicScript.RuntimeError) {
      return {
        type: 'failed', kind: 'runtime',
        errors: [{ script: error.script, line: error.line, column: error.column, message: error.message, number: error.number }],
        stack: (error.basicStack || []).map(function (f) { return { procedure: f.procedure, script: f.script, line: f.line }; })
      };
    }
    return { type: 'failed', kind: 'other', errors: [{ message: String((error && error.message) || error) }] };
  }

  async function run(job) {
    var started = Date.now();
    try {
      var runtime = new BasicScript.Runtime({ maxSteps: job.maxSteps || Infinity, maxMs: job.maxMs || Infinity, host: { print: print } });
      job.files.forEach(function (file) { runtime.load(BasicScript.compile(file.text, { name: file.name })); });
      await runtime.run();
      if (job.call) {
        if (runtime.has(job.call)) await runtime.call(job.call, []);
        else if (!job.optional) throw new Error('There is no public Sub or Function called ' + job.call + '.');
      }
      flush();
      self.postMessage({ type: 'done', ms: Date.now() - started });
    } catch (error) {
      self.postMessage(failure(error));
    }
  }

  self.onmessage = function (event) {
    if (event.data.type === 'run') run(event.data);
  };
})();
