/*
 * Runs conformance programs off the main thread, one at a time, so that the runner can
 * give up on a program that hangs inside a single instruction (terminate this worker and
 * start another) instead of blocking the whole test run.
 *
 * Message in:  { file }
 * Message out: { output, failure } where failure is null or
 *              { kind: 'compile' | 'runtime' | 'other', number, line, text }
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { parentPort, workerData } = require('worker_threads');
const { WSBasic, FIXED_NOW } = require('./basic');

function describe(error) {
  if (error instanceof WSBasic.CompileError) {
    return {
      kind: 'compile', number: null, line: error.line,
      text: 'compile error: ' + error.errors.map(function (e) { return 'line ' + e.line + ': ' + e.message; }).join('; ')
    };
  }
  if (error instanceof WSBasic.RuntimeError) {
    return { kind: 'runtime', number: error.number, line: error.line, text: 'runtime error ' + error.number + ' at line ' + error.line + ': ' + error.message };
  }
  return { kind: 'other', number: null, line: null, text: String((error && error.stack) || error) };
}

parentPort.on('message', async function (message) {
  const printed = [];
  const runtime = new WSBasic.Runtime({
    maxSteps: workerData.maxSteps,
    host: {
      print: function (line) { printed.push(line + '\n'); },
      now: function () { return FIXED_NOW; }
    }
  });
  let failure = null;
  try {
    runtime.load(WSBasic.compile(fs.readFileSync(message.file, 'utf8'), { name: path.basename(message.file) }));
    await runtime.run();
  } catch (e) {
    failure = describe(e);
  }
  parentPort.postMessage({ output: printed.join(''), failure: failure });
});
