'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { BasicScript } = require('./helpers/basic');

/**
 * Runs sources under a debugger. "steps" says what to do at each pause, in turn: a function that
 * is given the pause and the debugger and answers the name of the method to go on with.
 */
async function debug(sources, points, steps, options) {
  const lines = [];
  const pauses = [];
  const runtime = new BasicScript.Runtime(Object.assign({ host: { print: (l) => lines.push(l) } }, options));
  const dbg = runtime.debug({
    pause(at) {
      pauses.push(at.reason + ' ' + at.script + ':' + at.line);
      const step = steps.shift();
      const next = step ? step(at, dbg) : 'resume';
      if (next) setImmediate(() => dbg[next]());
    }
  });
  const files = typeof sources === 'string' ? { 'a.bas': sources } : sources;
  Object.keys(files).forEach((name) => runtime.load(BasicScript.compile(files[name], { name })));
  runtime.link();
  Object.keys(points || {}).forEach((name) => dbg.breakpoints(name, points[name]));
  let error = null;
  try {
    await runtime.run();
    if (runtime.has('Main')) await runtime.call('Main', []);
  } catch (e) {
    error = e;
  }
  return { lines, pauses, error, dbg, runtime };
}

const go = (method) => () => method;
const PROGRAM = [
  'Function Twice(ByVal n As Long) As Long',   // 1
  '    Twice = n * 2',                          // 2
  'End Function',                               // 3
  'Sub Main()',                                 // 4
  '    Dim x As Long',                          // 5
  '    x = Twice(3)',                           // 6
  "    ' a comment",                            // 7
  '    Debug.Print x',                          // 8
  'End Sub'                                     // 9
].join('\n');

const STOPS = [
  'Sub Main()',                 // 1
  '    Debug.Print 1',          // 2
  '    Stop',                   // 3
  '    Debug.Print 2',          // 4
  'End Sub'                     // 5
].join('\n');

test('Stop holds the program under a debugger, and it goes on or steps from there', async () => {
  const out = await debug(STOPS, {}, [go('stepOver')]);
  assert.deepStrictEqual(out.pauses, ['stop a.bas:3', 'step a.bas:4']);
  assert.deepStrictEqual(out.lines, ['1', '2']);
});

test('a Stop that a breakpoint or a step already holds does not hold twice', async () => {
  const broken = await debug(STOPS, { 'a.bas': [3] }, []);
  assert.deepStrictEqual(broken.pauses, ['breakpoint a.bas:3']);
  const stepped = await debug(STOPS, { 'a.bas': [2] }, [go('stepOver'), go('stepOver')]);
  assert.deepStrictEqual(stepped.pauses, ['breakpoint a.bas:2', 'step a.bas:3', 'step a.bas:4']);
});

test('a Stop in a loop holds each time round', async () => {
  const out = await debug('Sub Main()\n  For i = 1 To 3\n    Stop\n  Next\nEnd Sub', {}, []);
  assert.deepStrictEqual(out.pauses, ['stop a.bas:3', 'stop a.bas:3', 'stop a.bas:3']);
});

test('a breakpoint holds the program, and a line with nothing on it moves down', async () => {
  let moved;
  const out = await debug(PROGRAM, {}, []);
  assert.deepStrictEqual(out.pauses, []);
  assert.deepStrictEqual(out.dbg.lines('a.bas').filter((l) => l === 5 || l === 7), []);
  moved = out.dbg.breakpoints('a.bas', [5, 7, 100]);
  assert.deepStrictEqual(moved, [6, 8, null]);
  const held = await debug(PROGRAM, { 'a.bas': [7] }, []);
  assert.deepStrictEqual(held.pauses, ['breakpoint a.bas:8']);
  assert.deepStrictEqual(held.lines, ['6']);
});

test('step into, over and out follow the calls', async () => {
  const into = await debug(PROGRAM, { 'a.bas': [6] }, [go('stepInto'), go('stepInto'), go('stepInto')]);
  assert.deepStrictEqual(into.pauses.slice(0, 2), ['breakpoint a.bas:6', 'step a.bas:2']);
  assert.ok(into.pauses.includes('step a.bas:8'), into.pauses.join());
  const over = await debug(PROGRAM, { 'a.bas': [6] }, [go('stepOver')]);
  assert.deepStrictEqual(over.pauses, ['breakpoint a.bas:6', 'step a.bas:8']);
  const out = await debug(PROGRAM, { 'a.bas': [2] }, [go('stepOut')]);
  assert.deepStrictEqual(out.pauses, ['breakpoint a.bas:2', 'step a.bas:8']);
});

test('a breakpoint in a loop is met every time round, also in a loop on one line', async () => {
  const long = await debug('Sub Main()\n  For i = 1 To 3\n    x = i\n  Next\nEnd Sub', { 'a.bas': [3] }, []);
  assert.strictEqual(long.pauses.length, 3);
  const short = await debug('Sub Main()\n  i = 0\n  Do While i < 3 : i = i + 1 : Loop\nEnd Sub', { 'a.bas': [3] }, []);
  assert.strictEqual(short.pauses.length, 4);        // the test of the loop is met once more than its body runs
});

test('the stack and the variables are there while it is held, and can be opened', async () => {
  const source = [
    'Dim total As Long',
    'Class Box',
    '    Private items(1 To 2) As String',
    '    Public Sub Fill(ByRef count As Long)',
    '        items(2) = "two"',
    '        count = count + 1',
    '        total = 5',
    '    End Sub',
    'End Class',
    'Sub Main()',
    '    Dim b As New Box, n As Long, d As Object, c As Object',
    '    Set c = New Collection',
    '    c.Add "first"',
    '    b.Fill n',
    'End Sub'
  ].join('\n');
  let seen;
  await debug(source, { 'a.bas': [7] }, [(at) => {
    const groups = at.variables(0);
    const all = Object.fromEntries(groups.map((g) => [g.scope, g.items.map((v) => v.name + '=' + v.value)]));
    const items = at.expand(groups[1].items[0].ref);
    const collection = at.lookup(1, 'C');
    seen = { stack: at.stack.map((f) => f.procedure + ':' + f.line), all, items: items.map((v) => v.name + '=' + v.value), collection: collection.value, first: at.expand(collection.ref)[0].value, box: at.lookup(1, 'b').value, missing: at.lookup(0, 'nothing') };
    return 'resume';
  }]);
  assert.deepStrictEqual(seen.stack, ['Box.Fill:7', 'Main:14']);
  assert.deepStrictEqual(seen.all, { Locals: ['count=1'], Me: ['items=(1 To 2)'], Module: ['total=0'] });
  assert.deepStrictEqual(seen.items, ['(1)=""', '(2)="two"']);
  assert.strictEqual(seen.collection, 'Collection (1)');
  assert.strictEqual(seen.first, '"first"');
  assert.strictEqual(seen.box, 'Box');
  assert.strictEqual(seen.missing, null);
});

test('an error nobody handles is held with its variables, and then fails', async () => {
  let seen;
  const out = await debug('Sub Main()\n  Dim x As Long\n  x = 4\n  x = x / 0\nEnd Sub', {}, [(at) => {
    seen = { number: at.error.number, x: at.lookup(0, 'x').value };
    return 'stepOver';
  }]);
  assert.deepStrictEqual(out.pauses, ['error a.bas:4']);
  assert.deepStrictEqual(seen, { number: 11, x: '4' });
  assert.strictEqual(out.error.number, 11);
});

test('an error that is handled does not hold the program', async () => {
  const out = await debug('Sub Main()\n  On Error Resume Next\n  x = 1 / 0\nEnd Sub', {}, []);
  assert.deepStrictEqual(out.pauses, []);
  assert.strictEqual(out.error, null);
});

test('pause stops a program that does not end, and abort ends a held one', async () => {
  const runtime = new BasicScript.Runtime({ sliceMs: 2 });
  let held;
  const seen = new Promise((resolve) => { held = resolve; });
  const dbg = runtime.debug({ pause: (at) => held(at.reason) });
  runtime.load(BasicScript.compile('Sub Main()\n  Do\n    x = x + 1\n  Loop\nEnd Sub', { name: 'a.bas' }));
  const call = runtime.call('Main', []);
  setTimeout(() => dbg.pause(), 10);
  assert.strictEqual(await seen, 'pause');
  assert.ok(dbg.paused);
  runtime.abort();
  await assert.rejects(call, BasicScript.AbortError);
  assert.ok(!dbg.paused);
});

test('a debugger that is given no pause holds nothing: an error fails, and Stop and a breakpoint pass', async () => {
  const lines = [];
  const runtime = new BasicScript.Runtime({ host: { print: (l) => lines.push(l) } });
  runtime.load(BasicScript.compile('Sub Fails()\n  x = 1 / 0\nEnd Sub\nSub Passes()\n  Stop\n  Debug.Print "on"\nEnd Sub', { name: 'a.bas' }));
  await runtime.run();
  const dbg = runtime.debug();
  dbg.breakpoints('a.bas', [6]);
  await assert.rejects(runtime.call('Fails', []), { number: 11 });
  await runtime.call('Passes', []);
  assert.deepStrictEqual(lines, ['on']);
  assert.ok(!dbg.paused);
});

test('time held does not count against the limit of time, and statements are still counted', async () => {
  const slow = (at, dbg) => { setTimeout(() => dbg.resume(), 120); return null; };
  const out = await debug(PROGRAM, { 'a.bas': [8] }, [slow], { maxMs: 60 });
  assert.strictEqual(out.error, null);
  const limited = await debug('Sub Main()\n  Do\n  Loop\nEnd Sub', { 'a.bas': [1] }, [], { maxSteps: 50 });
  assert.strictEqual(limited.error.number, 1001);
});

test('a call that waits for a held one is not timed out, and has only its time left afterwards', async () => {
  let runtime;
  const Host = { Other: () => runtime.call('Other', []), Wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };
  runtime = new BasicScript.Runtime({ host: {}, globals: { Host } });
  runtime.load(BasicScript.compile('Sub Main()\n  x = Host.Other\nEnd Sub\nSub Late()\n  x = Host.Other\n  x = Host.Wait(400)\nEnd Sub\nSub Other()\n  y = 1\nEnd Sub', { name: 'a.bas' }));
  await runtime.run();
  const dbg = runtime.debug({ pause: (at) => { setTimeout(() => at.resume(), 150); } });
  dbg.breakpoints('a.bas', [9]);
  await runtime.call('Main', [], { maxMs: 60 });
  await assert.rejects(runtime.call('Late', [], { maxMs: 60 }), { number: 1002 });
});

test('the End of a procedure is a place to stop, by stepping and by breakpoint', async () => {
  const stepped = await debug(PROGRAM, { 'a.bas': [2] }, [go('stepOver'), go('stepOver'), go('stepOver'), go('stepOver')]);
  assert.deepStrictEqual(stepped.pauses, ['breakpoint a.bas:2', 'step a.bas:3', 'step a.bas:8', 'step a.bas:9']);
  let result;
  const set = await debug(PROGRAM, { 'a.bas': [3, 9] }, [(at) => { result = at.lookup(0, 'Twice').value; return 'resume'; }]);
  assert.deepStrictEqual(set.pauses, ['breakpoint a.bas:3', 'breakpoint a.bas:9']);
  assert.strictEqual(result, '6');
});

test('Exit leaves by way of the End, which is not counted as a statement', async () => {
  const left = await debug('Sub Main()\n  Exit Sub\n  x = 1\nEnd Sub', { 'a.bas': [2] }, [go('stepOver')]);
  assert.deepStrictEqual(left.pauses, ['breakpoint a.bas:2', 'step a.bas:4']);
  const counted = await debug('Sub A()\nEnd Sub\nSub Main()\n  A\n  A\nEnd Sub', {}, [], { maxSteps: 2 });
  assert.strictEqual(counted.error, null);
});

test('after an error that is passed over, the last statement leads on to the End', async () => {
  const out = await debug('Sub Main()\n  On Error Resume Next\n  x = 1 / 0\nEnd Sub', { 'a.bas': [4] }, []);
  assert.deepStrictEqual(out.pauses, ['breakpoint a.bas:4']);
  assert.strictEqual(out.error, null);
});

test('a pause asked of whatever runs next and of one run by name is one pause, and nothing is held after it', async () => {
  const flag = { done: false };
  const runtime = new BasicScript.Runtime({ sliceMs: 2, globals: { Flag: flag } });
  const pauses = [];
  const dbg = runtime.debug({
    each: true,
    pause(at) {
      pauses.push(at.reason + ' ' + at.run);
      /* The loop ends after this pause; were the asking still there, its next statement would be held too. */
      flag.done = true;
      setImmediate(() => at.resume());
    }
  });
  runtime.load(BasicScript.compile('Sub Main()\n  Do Until Flag.done\n    x = x + 1\n  Loop\n  x = 0\n  x = 1\nEnd Sub', { name: 'a.bas' }));
  const call = runtime.call('Main', [], { run: 'named' });
  setTimeout(() => {
    dbg.pause();
    dbg.pause('named');
  }, 10);
  await call;
  assert.deepStrictEqual(pauses, ['pause named']);
  assert.ok(!dbg.paused);
});

test('a Proxy of the host that throws when it is listed is shown with nothing inside, and the program goes on', async () => {
  const trap = new Proxy({ inside: 1 }, { ownKeys() { throw new Error('not to be listed'); } });
  const half = new Proxy({ inside: 1 }, { getOwnPropertyDescriptor() { throw new Error('not to be described'); } });
  const source = [
    'Sub Main()',
    '    Dim box As Object, other As Object, plain As Object',
    '    Set box = Trap',
    '    Set other = Half',
    '    Set plain = Kept',
    '    Debug.Print "after"',
    'End Sub'
  ].join('\n');
  let seen;
  const out = await debug(source, { 'a.bas': [6] }, [(at) => {
    const items = at.variables(0)[0].items;
    const plain = items.find((v) => v.name === 'plain');
    seen = { shown: items.map((v) => v.name + '=' + v.value + ':' + (v.ref === null ? 'closed' : 'open')), inside: at.expand(plain.ref).map((v) => v.name + '=' + v.value) };
    return 'resume';
  }], { globals: { Trap: trap, Half: half, Kept: { size: 3 } } });
  assert.deepStrictEqual(seen.shown, ['box=(host object):closed', 'other=(host object):closed', 'plain=(host object):open']);
  assert.deepStrictEqual(seen.inside, ['size=3']);
  assert.strictEqual(out.error, null);
  assert.deepStrictEqual(out.lines, ['after']);
});
