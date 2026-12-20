'use strict';

/*
 * The limits of a run or a call: statements (maxSteps, error 1001) and time (maxMs, error 1002).
 * Each call counts on its own. The Runtime's limits hold unless a call brings its own. Neither
 * error can be caught by the script, and the Runtime works on after either.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript } = require('./helpers/basic');

const SOURCE = [
  'Public Calls As Long',
  '',
  'Function Busy()',
  '  Do',
  '  Loop',
  'End Function',
  '',
  'Function BusyButCareful()',
  '  On Error Resume Next',
  '  Do',
  '  Loop',
  '  BusyButCareful = "came back"',
  'End Function',
  '',
  'Function Count(n)',
  '  Dim i, total',
  '  For i = 1 To n',
  '    total = total + 1',
  '  Next',
  '  Calls = Calls + 1',
  '  Count = total',
  'End Function',
  '',
  'Function WaitFor(ms)',
  '  WaitFor = Slow.Wait(ms)',
  'End Function',
  '',
  'Function WaitCarefully(ms)',
  '  On Error GoTo Failed',
  '  WaitCarefully = Slow.Wait(ms)',
  '  Exit Function',
  'Failed:',
  '  WaitCarefully = "caught " & Err.Number',
  'End Function',
  '',
  'Function RaisesItself()',
  '  On Error Resume Next',
  '  Err.Raise 1002',
  '  RaisesItself = Err.Number & ": " & Err.Description',
  'End Function'
].join('\n');

/** A runtime with the program above and a host object whose Wait answers after so many milliseconds. */
async function start(options) {
  const waits = [];
  const runtime = new BasicScript.Runtime(Object.assign({
    globals: {
      Slow: {
        Wait: function (ms) {
          return new Promise(function (resolve) {
            waits.push(setTimeout(function () { resolve('waited ' + ms); }, ms));
          });
        }
      }
    }
  }, options || {}));
  runtime.load(BasicScript.compile(SOURCE, { name: 'Limits.bas' }));
  await runtime.run();
  return { runtime: runtime, clear: function () { waits.forEach(clearTimeout); } };
}

/** The error a promise rejects with. */
async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a failure');
}

test('a call that computes past its limit of time ends with error 1002, where it was', async function () {
  const { runtime } = await start();
  const began = Date.now();
  const error = await failure(runtime.call('Busy', [], { maxMs: 40 }));
  assert.ok(error instanceof BasicScript.RuntimeError);
  assert.equal(error.number, 1002);
  assert.match(error.message, /^Time limit exceeded: the script ran longer than 40 ms/);
  assert.equal(error.script, 'Limits.bas');
  assert.ok(error.line === 4 || error.line === 5, 'line ' + error.line);
  assert.ok(Date.now() - began < 1000, 'stopped after ' + (Date.now() - began) + ' ms');
});

test('the limit of time cannot be caught', async function () {
  const { runtime } = await start();
  const error = await failure(runtime.call('BusyButCareful', [], { maxMs: 40 }));
  assert.equal(error.number, 1002);
});

test('a call that waits on its host past the limit ends with error 1002, at the line that waits', async function () {
  const { runtime, clear } = await start();
  const began = Date.now();
  const error = await failure(runtime.call('WaitFor', [5000], { maxMs: 50 }));
  clear();
  assert.equal(error.number, 1002);
  assert.equal(error.line, 25);
  assert.deepEqual(error.basicStack.map(function (f) { return f.procedure; }), ['WaitFor']);
  assert.ok(Date.now() - began < 1000, 'stopped after ' + (Date.now() - began) + ' ms');
});

test('a handler does not catch the limit while the script waits', async function () {
  const { runtime, clear } = await start();
  const error = await failure(runtime.call('WaitCarefully', [5000], { maxMs: 50 }));
  clear();
  assert.equal(error.number, 1002);
});

test('a wait that is shorter than the limit goes through, and what the host answers late is dropped', async function () {
  const { runtime } = await start();
  assert.equal(await runtime.call('WaitFor', [20], { maxMs: 2000 }), 'waited 20');
  const error = await failure(runtime.call('WaitFor', [120], { maxMs: 30 }));
  assert.equal(error.number, 1002);
  await new Promise(function (resolve) { setTimeout(resolve, 150); });      // the host answers now, to nobody
  assert.equal(await runtime.call('Count', [10]), 10);
});

test('the Runtime works on after a limit of time', async function () {
  const { runtime } = await start();
  await failure(runtime.call('Busy', [], { maxMs: 30 }));
  assert.equal(await runtime.call('Count', [1000]), 1000);
});

test('the limits of the Runtime hold for every call that brings none of its own', async function () {
  const { runtime } = await start({ maxMs: 40, maxSteps: 5000 });
  assert.equal((await failure(runtime.call('Count', [100000]))).number, 1001);
  assert.equal(await runtime.call('Count', [100000], { maxSteps: 10000000 }), 100000);
  assert.equal((await failure(runtime.call('Busy', [], { maxSteps: Infinity }))).number, 1002);
});

test('each call counts its statements and its time from its own start', async function () {
  const { runtime } = await start({ maxSteps: 5000 });
  for (let i = 0; i < 5; i++) assert.equal(await runtime.call('Count', [1000]), 1000);
  await new Promise(function (resolve) { setTimeout(resolve, 60); });
  assert.equal(await runtime.call('Count', [1000], { maxMs: 50 }), 1000);
});

test('a call may be given fewer statements than the Runtime allows', async function () {
  const { runtime } = await start();
  const error = await failure(runtime.call('Count', [100000], { maxSteps: 2000 }));
  assert.equal(error.number, 1001);
  assert.match(error.message, /more than 2000 statements/);
});

test('the code outside procedures has the limits too', async function () {
  const runtime = new BasicScript.Runtime({ maxMs: 40 });
  runtime.load(BasicScript.compile('Do\nLoop', { name: 'Module.bas' }));
  assert.equal((await failure(runtime.run())).number, 1002);
  const other = new BasicScript.Runtime();
  other.load(BasicScript.compile('Do\nLoop', { name: 'Module.bas' }));
  assert.equal((await failure(other.run({ maxSteps: 3000 }))).number, 1001);
});

test('a script may raise 1002 itself, and catch that', async function () {
  const { runtime } = await start();
  assert.equal(await runtime.call('RaisesItself', []), '1002: Time limit exceeded');
});

test('without a limit of time nothing is timed', async function () {
  const { runtime } = await start();
  assert.equal(runtime.maxMs, Infinity);
  assert.equal(await runtime.call('WaitFor', [30]), 'waited 30');
});
