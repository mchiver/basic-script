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
