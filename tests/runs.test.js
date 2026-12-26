/* One call among several: stopped on its own, and its printing told apart. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const BasicScript = require('..');

/* A Runtime whose script can wait on the host; `printed` holds the arguments of each host.print. */
function make(source, options) {
  const printed = [];
  const gates = {};
  const runtime = new BasicScript.Runtime(Object.assign({
    host: { print: function (...args) { printed.push(args); } },
    globals: {
      Host: {
        Wait: function (name) { return new Promise(function (resolve) { gates[name] = resolve; }); },
        Do: function (name) { options.actions[name](); return 0; }
      }
    }
  }, options));
  runtime.load(BasicScript.compile(source, { name: 'Runs.bas' }));
  return { runtime, printed, open: function (name) { gates[name](0); } };
}

const TWO = [
  'Public total',
  'Sub Job(name)',
  '  total = total + 1',
  '  Debug.Print name; " ";',
  '  x = Host.Wait(name)',
  '  Debug.Print "done"',
  'End Sub',
  'Sub Forever()',
  '  Do',
  '  Loop',
  'End Sub',
  'Function Count()',
  '  Count = total + 0',
  'End Function'
].join('\n');

test('a signal stops its own call and leaves the others', async () => {
  const t = make(TWO);
  const stop = new AbortController();
  const a = t.runtime.call('Job', ['a'], { signal: stop.signal, run: 'a' });
  const b = t.runtime.call('Job', ['b'], { run: 'b' });
  stop.abort();
  await assert.rejects(a, BasicScript.AbortError);
  t.open('b');
  await b;
  assert.deepEqual(t.printed, [['a ', 'a'], ['b done', 'b']]);
  assert.equal(await t.runtime.call('Count'), 2);
});

test('a signal stops a call that does not end', async () => {
  const t = make(TWO, { sliceMs: 1 });
  const stop = new AbortController();
  const promise = t.runtime.call('Forever', [], { signal: stop.signal });
  setTimeout(() => stop.abort(), 10);
  await assert.rejects(promise, BasicScript.AbortError);
});

test('a call given a signal that is already aborted runs nothing', async () => {
  const t = make(TWO);
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(t.runtime.call('Job', ['a'], { signal: stop.signal }), BasicScript.AbortError);
  assert.deepEqual(t.printed, []);
  assert.equal(await t.runtime.call('Count'), 0);
});

test('a signal stops run(), the modules not yet run included', async () => {
  const t = make('x = Host.Wait("first")\nDebug.Print "after"');
  t.runtime.load(BasicScript.compile('Debug.Print "second"', { name: 'Second.bas' }));
  const stop = new AbortController();
  const promise = t.runtime.run({ signal: stop.signal, run: 1 });
  stop.abort();
  await assert.rejects(promise, BasicScript.AbortError);
  assert.deepEqual(t.printed, []);
});

test('a signal stops a call held by the debugger, and the next held one is shown', async () => {
  const t = make('Sub Job(name)\n  Debug.Print name\nEnd Sub');
  const paused = [];
  const debug = t.runtime.debug({ pause: (at) => paused.push(at.variables(0)[0].items[0].value) });
  t.runtime.link();
  debug.breakpoints('Runs.bas', [2]);
  const stop = new AbortController();
  const a = t.runtime.call('Job', ['a'], { signal: stop.signal });
  const b = t.runtime.call('Job', ['b']);
  stop.abort();
  await assert.rejects(a, BasicScript.AbortError);
  assert.deepEqual(paused, ['"a"', '"b"']);
  debug.resume();
  await b;
  assert.deepEqual(t.printed, [['b']]);
});

test('what a call starts while it executes is stopped with it and prints as it does', async () => {
  let inner = null;
  const stop = new AbortController();
  const t = make([
    'Sub Outer()',
    '  Debug.Print "outer ";',
    '  x = Host.Do("start")',
    '  x = Host.Wait("outer")',
    'End Sub',
    'Sub Inner()',
    '  Debug.Print "inner"',
    '  x = Host.Wait("inner")',
    'End Sub'
  ].join('\n'), { actions: { start: () => { inner = t.runtime.call('Inner'); } } });
  const outer = t.runtime.call('Outer', [], { signal: stop.signal, run: 7 });
  stop.abort();
  await assert.rejects(outer, BasicScript.AbortError);
  await assert.rejects(inner, BasicScript.AbortError);
  assert.deepEqual(t.printed, [['outer inner', 7]]);
});

test('with an observer that names the runs, a call started inside a run still shares its print line', async () => {
  const t = make([
    'Sub Outer()',
    '  Debug.Print "outer ";',
    '  x = Host.Do("start")',
    '  Debug.Print "end"',
    'End Sub',
    'Sub Inner()',
    '  Debug.Print "inner ";',
    'End Sub'
  ].join('\n'), { actions: { start: () => { t.runtime.call('Inner'); } } });
  await t.runtime.run();
  t.runtime.observer = function (what, limits, start) { return start({ run: 7 }); };
  await t.runtime.call('Outer');
  assert.deepEqual(t.printed, [['outer inner end', 7]]);
});

test('calls that are not named print as before: one line between them, one argument', async () => {
  const t = make(TWO);
  const a = t.runtime.call('Job', ['a']);
  const b = t.runtime.call('Job', ['b']);
  t.open('a');
  await a;
  t.open('b');
  await b;
  assert.deepEqual(t.printed, [['a b done'], ['done']]);
});

test('a line left open by a named call is printed when that call ends, others still going', async () => {
  const t = make(TWO + '\nSub Open()\n  Debug.Print "open";\nEnd Sub');
  const waiting = t.runtime.call('Job', ['a']);
  await t.runtime.call('Open', [], { run: 2 });
  assert.deepEqual(t.printed, [['open', 2]]);
  t.open('a');
  await waiting;
});

const STEPS = 'Sub Job(name)\n  x = 1\n  Debug.Print name; x\nEnd Sub';
/* A held thread goes on by setImmediate: one asked for afterwards comes after it, however busy the machine. */
const turn = () => new Promise((resolve) => setImmediate(resolve));

test('with each, every held call is reported, and resumed and stepped on its own', async () => {
  const t = make(STEPS);
  const paused = [];
  const over = [];
  t.runtime.debug({ each: true, pause: (at) => paused.push(at), resume: (at) => over.push(at.run) }).breakpoints('Runs.bas', [2]);
  const a = t.runtime.call('Job', ['a'], { run: 'a' });
  const b = t.runtime.call('Job', ['b'], { run: 'b' });
  assert.deepEqual(paused.map((at) => at.run), ['a', 'b']);
  paused[1].stepOver();
  await turn();
  assert.deepEqual(over, ['b']);
  assert.deepEqual(paused.map((at) => [at.run, at.reason, at.line]), [['a', 'breakpoint', 2], ['b', 'breakpoint', 2], ['b', 'step', 3]]);
  paused[1].resume();                       // over already: nothing happens
  await turn();
  assert.deepEqual(over, ['b']);
  assert.equal(paused[0].lookup(0, 'name').value, '"a"');
  assert.equal(paused[2].lookup(0, 'x').value, '1');
  paused[0].resume();
  await a;
  paused[2].resume();
  await b;
  assert.deepEqual(t.printed, [['a1', 'a'], ['b1', 'b']]);
});

test('two steps under way do not cancel one another', async () => {
  const t = make('Sub Job()\n  x = Host.Wait("w")\n  y = 2\nEnd Sub\nSub Other()\n  y = 2\nEnd Sub');
  const paused = [];
  const debug = t.runtime.debug({ each: true, pause: (at) => paused.push(at) });
  debug.breakpoints('Runs.bas', [2, 6]);
  const a = t.runtime.call('Job', [], { run: 'a' });
  paused[0].stepOver();                     // waits on the host with the step under way
  await turn();
  const b = t.runtime.call('Other', [], { run: 'b' });
  paused[1].stepOver();
  await turn();
  paused[2].resume();
  await b;
  t.open('w');
  await turn();
  assert.deepEqual(paused.map((at) => [at.run, at.line]), [['a', 2], ['b', 6], ['b', 7], ['a', 3]]);
  paused[3].resume();
  await a;
});

test('a held call that is stopped ends its pause', async () => {
  const t = make(STEPS);
  const paused = [];
  const over = [];
  t.runtime.debug({ each: true, pause: (at) => paused.push(at), resume: (at) => over.push(at.run) }).breakpoints('Runs.bas', [2]);
  const stop = new AbortController();
  const a = t.runtime.call('Job', ['a'], { run: 'a' });
  const b = t.runtime.call('Job', ['b'], { run: 'b', signal: stop.signal });
  stop.abort();
  await assert.rejects(b, BasicScript.AbortError);
  assert.deepEqual(over, ['b']);
  paused[0].resume();
  await a;
});

test('pause with a run holds that one only', async () => {
  const t = make('Sub Job()\n  Do\n    x = x + 1\n  Loop\nEnd Sub', { sliceMs: 1 });
  const paused = [];
  const debug = t.runtime.debug({ each: true, pause: (at) => paused.push(at.run) });
  const stop = new AbortController();
  const a = t.runtime.call('Job', [], { run: 'a', signal: stop.signal });
  const b = t.runtime.call('Job', [], { run: 'b', signal: stop.signal });
  debug.pause('nobody');
  debug.pause('b');
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.deepEqual(paused, ['b']);
  stop.abort();
  await assert.rejects(a, BasicScript.AbortError);
  await assert.rejects(b, BasicScript.AbortError);
});
