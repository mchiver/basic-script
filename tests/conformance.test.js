/*
 * Runs the conformance programs: every .bas file under tests/basic/conformance/, in any
 * subfolder, each as its own test.
 *
 *   name.bas   the program; only its module-level code is run (no automatic Sub Main)
 *   name.out   exactly what it must print: each printed line followed by "\n" (absent = prints nothing)
 *   name.err   optional, one line, when the program must fail:
 *                runtime <number>    or    compile    optionally followed by    line <n>
 *              name.out then holds what was printed before the failure.
 *              For a compile error the line is that of the first error reported.
 *
 * Programs run with a fixed clock (tests/basic/helpers/basic.js: 14 Dec 2026 15:30:45, local
 * time), no host globals, no dialog functions, and a step limit against endless loops. They
 * run in a worker thread, so one that hangs is stopped after TIMEOUT_MS and fails alone.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');

const FOLDER = path.join(__dirname, 'conformance');
const WORKER = path.join(__dirname, 'helpers', 'conformance-worker.js');
const MAX_STEPS = 20000000;
const TIMEOUT_MS = 20000;

function findPrograms(folder) {
  let found = [];
  if (!fs.existsSync(folder)) return found;
  fs.readdirSync(folder, { withFileTypes: true }).forEach(function (entry) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) found = found.concat(findPrograms(full));
    else if (/\.bas$/i.test(entry.name)) found.push(full);
  });
  return found.sort();
}

function readExpectation(file) {
  const base = file.replace(/\.bas$/i, '');
  const expected = { output: fs.existsSync(base + '.out') ? fs.readFileSync(base + '.out', 'utf8') : '', failure: null };
  if (fs.existsSync(base + '.err')) {
    const text = fs.readFileSync(base + '.err', 'utf8').trim();
    const m = /^(?:(runtime)\s+(\d+)|(compile))(?:\s+line\s+(\d+))?$/.exec(text);
    assert.ok(m, path.basename(base) + '.err must read "runtime <number>" or "compile", optionally followed by "line <n>"; found: ' + JSON.stringify(text));
    expected.failure = {
      kind: m[1] || m[3],
      number: m[2] === undefined ? null : Number(m[2]),
      line: m[4] === undefined ? null : Number(m[4])
    };
  }
  return expected;
}

let worker = null;

function stopWorker() {
  if (worker) worker.terminate();
  worker = null;
}

/** Runs one program in the worker; resolves to { output, failure } or rejects when it takes too long. */
function runProgram(file) {
  if (!worker) worker = new Worker(WORKER, { workerData: { maxSteps: MAX_STEPS } });
  const current = worker;
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () {
      stopWorker();
      reject(new Error('the program was still running after ' + TIMEOUT_MS / 1000 + ' seconds and was stopped'));
    }, TIMEOUT_MS);
    function done(fn, value) {
      clearTimeout(timer);
      current.removeAllListeners('message');
      current.removeAllListeners('error');
      fn(value);
    }
    current.once('message', function (result) { done(resolve, result); });
    current.once('error', function (error) {
      stopWorker();
      done(reject, error);
    });
    current.postMessage({ file: file });
  });
}

const programs = findPrograms(FOLDER);

test.after(stopWorker);

test('there are conformance programs to run', function () {
  assert.ok(programs.length > 0, 'no .bas files found under ' + FOLDER);
});

programs.forEach(function (file) {
  const name = path.relative(FOLDER, file).split(path.sep).join('/');
  test('conformance: ' + name, async function () {
    const expected = readExpectation(file);
    const actual = await runProgram(file);
    const failed = actual.failure;
    if (!expected.failure) {
      assert.equal(failed, null, 'the program failed: ' + (failed && failed.text));
      assert.equal(actual.output, expected.output);
      return;
    }
    const f = expected.failure;
    const wanted = f.kind === 'compile' ? 'a compile error' : 'runtime error ' + f.number;
    assert.ok(failed, 'expected ' + wanted + ', but the program ran to the end and printed ' + JSON.stringify(actual.output));
    assert.equal(failed.kind, f.kind, 'expected ' + wanted + ', got ' + failed.text);
    if (f.kind === 'runtime') assert.equal(failed.number, f.number, 'expected ' + wanted + ', got ' + failed.text);
    if (f.line !== null) assert.equal(failed.line, f.line, 'wrong line: ' + failed.text);
    assert.equal(actual.output, expected.output);
  });
});
