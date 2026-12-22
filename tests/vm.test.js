'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, failure, raises } = require('./helpers/basic');

function runtimeWith(source, options) {
  const printed = [];
  const o = Object.assign({}, options);
  o.host = Object.assign({ print: function (line) { printed.push(line); } }, o.host);
  const runtime = new BasicScript.Runtime(o);
  runtime.load(BasicScript.compile(source, { name: 'Test.bas' }));
  return { runtime: runtime, printed: printed };
}

function delay(ms, value) {
  return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms); });
}

/* ---- No JavaScript recursion ------------------------------------------ */

test('a BASIC call does not recurse in JavaScript: 200,000 nested calls run on the explicit frame stack', async function () {
  const source = [
    'Function Depth(n)',
    '  If n = 0 Then Depth = 0 Else Depth = 1 + Depth(n - 1)',
    'End Function',
    'Debug.Print Depth(200000)'
  ].join('\n');
  assert.deepEqual(await lines(source, { maxCallDepth: 1000000 }), ['200000']);
});

test('mutual recursion and recursion inside expressions', async function () {
  assert.deepEqual(await lines([
    'Function IsEven(n)',
    '  If n = 0 Then IsEven = True Else IsEven = IsOdd(n - 1)',
    'End Function',
    'Function IsOdd(n)',
    '  If n = 0 Then IsOdd = False Else IsOdd = IsEven(n - 1)',
    'End Function',
    'Function Fib(n)',
    '  If n < 2 Then Fib = n Else Fib = Fib(n - 1) + Fib(n - 2)',
    'End Function',
    'Function Ack(m, n)',
    '  If m = 0 Then',
    '    Ack = n + 1',
    '  ElseIf n = 0 Then',
    '    Ack = Ack(m - 1, 1)',
    '  Else',
    '    Ack = Ack(m - 1, Ack(m, n - 1))',
    '  End If',
    'End Function',
    'Debug.Print IsEven(10001); Fib(20); Ack(2, 3)'
  ].join('\n'), { maxCallDepth: 100000 }), ['False67659']);
});

test('call depth beyond maxCallDepth is error 28, with the whole BASIC stack', async function () {
  const source = 'Sub Down(n)\n  Down n + 1\nEnd Sub\nDown 1';
  let e = await raises(source, 28);
  assert.equal(e.line, 2);
  assert.equal(e.basicStack.length, 500);
  assert.equal(e.basicStack[0].procedure, 'Down');
  assert.equal(e.basicStack[499].procedure, '(module)');
  e = await raises(source, 28, { maxCallDepth: 10 });
  assert.equal(e.basicStack.length, 10);
  assert.deepEqual(await lines('Function D(n)\n  If n > 1 Then D = D(n - 1) + 1 Else D = 1\nEnd Function\nDebug.Print D(9)', { maxCallDepth: 10 }), ['9']);
  await raises('Function D(n)\n  If n > 1 Then D = D(n - 1) + 1 Else D = 1\nEnd Function\nDebug.Print D(10)', 28, { maxCallDepth: 10 });
});

/* ---- Suspension on host promises -------------------------------------- */

test('the program waits for a promise in the middle of an expression', async function () {
  const order = [];
  const host = {
    Slow: function (v) { order.push('start ' + v); return delay(5, v).then(function (x) { order.push('done ' + x); return x; }); }
  };
  const out = await lines('Dim x\nx = 1 + Host.Slow(10) * 2 + Host.Slow(5)\nDebug.Print x', { globals: { Host: host } });
  assert.deepEqual(out, ['26']);
  assert.deepEqual(order, ['start 10', 'done 10', 'start 5', 'done 5'], 'the second call starts only after the first has resolved');
});

test('suspension works inside nested calls, arguments, conditions, loops and With', async function () {
  const host = {
    Next: (function () { let n = 0; return function () { return delay(1, ++n); }; })(),
    Value: function (v) { return Promise.resolve(v); },
    Name: 'host'
  };
  const out = await lines([
    'Function Inner(a)',
    '  Inner = a + Host.Value(100)',
    'End Function',
    'Function Outer(a, b)',
    '  Outer = Inner(a) + Inner(b) + Host.Next',
    'End Function',
    'Debug.Print Outer(Host.Value(1), Inner(Host.Value(2)))',
    'If Host.Value(5) > Host.Value(3) Then Debug.Print "bigger"',
    'Dim i, total',
    'For i = Host.Value(1) To Host.Value(3) Step Host.Value(1)',
    '  total = total + Host.Value(i) * 2',
    'Next',
    'Debug.Print total',
    'Do While Host.Next < 5',
    'Loop',
    'Debug.Print Host.Next',
    'Select Case Host.Value(2)',
    '  Case Host.Value(1): Debug.Print "one"',
    '  Case Host.Value(2): Debug.Print "two"',
    'End Select',
    'With Host',
    '  Debug.Print .Value(7) & .Name & Len(.Value("abc"))',
    'End With',
    'Dim a(3)',
    'a(Host.Value(2)) = Host.Value("x")',
    'Debug.Print a(2); UCase(Host.Value("up")); Host.Value(Host.Value(Host.Value(9)))'
  ].join('\n'), { globals: { Host: host } });
  assert.deepEqual(out, ['304', 'bigger', '12', '6', 'two', '7host3', 'xUP9']);
});

test('a rejected promise becomes error 440 at the statement that was waiting', async function () {
  const boom = new Error('network down');
  const host = { Fetch: function () { return delay(2).then(function () { throw boom; }); } };
  const e = await raises('Sub Load()\n  Dim x\n  x = 1 + Host.Fetch\nEnd Sub\nDebug.Print "before"\nLoad', 440, { globals: { Host: host } });
  assert.equal(e.message, 'network down');
  assert.equal(e.cause, boom);
  assert.deepEqual([e.script, e.line, e.column], ['Test.bas', 3, 3]);
  assert.deepEqual(e.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['Load:3', '(module):6']);
});

test('the event loop keeps running while a script waits', async function () {
  let ticks = 0;
  const timer = setInterval(function () { ticks++; }, 1);
  try {
    const out = await lines('Debug.Print Host.Wait', { globals: { Host: { Wait: function () { return delay(30, 'waited'); } } } });
    assert.deepEqual(out, ['waited']);
    // Windows may fire timers only every 16 ms, so one is all that can be counted on.
    assert.ok(ticks >= 1, 'timers fired during the wait: ' + ticks);
  } finally {
    clearInterval(timer);
  }
});

/* ---- Time slicing ------------------------------------------------------ */

test('a long loop runs in slices and lets other tasks in between', async function () {
  const t = runtimeWith('Dim i, total\nFor i = 1 To 3000000\n  total = total + 1\nNext\nDebug.Print total', { sliceMs: 2 });
  let turns = 0;
  let finished = false;
  function tick() {
    if (finished) return;
    turns++;
    setImmediate(tick);
  }
  setImmediate(tick);
  const started = Date.now();
  const promise = t.runtime.run();
  assert.deepEqual(t.printed, [], 'run() returns before the loop has finished');
  await promise;
  finished = true;
  assert.deepEqual(t.printed, ['3000000']);
  const elapsed = Date.now() - started;
  assert.ok(turns >= 3, 'other tasks ran ' + turns + ' times during ' + elapsed + ' ms');
});

test('with a large slice a short program runs to the end synchronously inside run()', function () {
  const t = runtimeWith('Dim i\nFor i = 1 To 1000: Next\nDebug.Print i', { sliceMs: 10000 });
  t.runtime.run();
  assert.deepEqual(t.printed, ['1001']);
});

test('DoEvents yields to the event loop', async function () {
  const t = runtimeWith('Debug.Print "a"\nDoEvents\nDebug.Print "b"\nx = DoEvents()\nDebug.Print "c"; x', { sliceMs: 10000 });
  const promise = t.runtime.run();
  assert.deepEqual(t.printed, ['a'], 'stopped at DoEvents');
  await promise;
  assert.deepEqual(t.printed, ['a', 'b', 'c0']);
});

/* ---- abort ------------------------------------------------------------- */

test('abort() stops an endless loop at the next slice', async function () {
  const t = runtimeWith('Dim n\nDo\n  n = n + 1\nLoop', { sliceMs: 1 });
  const promise = t.runtime.run();
  setTimeout(function () { t.runtime.abort(); }, 10);
  await assert.rejects(promise, function (e) {
    assert.ok(e instanceof BasicScript.AbortError);
    assert.equal(e.name, 'AbortError');
    return true;
  });
});

test('abort() stops a program that is waiting for the host, at once', async function () {
  const t = runtimeWith('Debug.Print "before"\nx = Host.Never\nDebug.Print "after"', { globals: { Host: { Never: function () { return new Promise(function () {}); } } } });
  const promise = t.runtime.run();
  assert.deepEqual(t.printed, ['before']);
  t.runtime.abort();
  await assert.rejects(promise, BasicScript.AbortError);
  assert.deepEqual(t.printed, ['before']);
});

test('abort() from inside a host call stops the caller', async function () {
  let runtime = null;
  const host = { Stop: function () { runtime.abort(); return 1; } };
  const t = runtimeWith('Dim i\nDebug.Print "a"\nHost.Stop\nFor i = 1 To 100000000: Next\nDebug.Print "never"', { globals: { Host: host }, sliceMs: 5 });
  runtime = t.runtime;
  await assert.rejects(t.runtime.run(), BasicScript.AbortError);
  assert.deepEqual(t.printed, ['a']);
});

test('after abort() the Runtime can be used again, and a late promise is ignored', async function () {
  let release = null;
  const host = { Wait: function () { return new Promise(function (resolve) { release = resolve; }); } };
  const t = runtimeWith('Public total\nSub Slow()\n  total = total + Host.Wait\nEnd Sub\nFunction Quick()\n  total = total + 1\n  Quick = total\nEnd Function', { globals: { Host: host } });
  await t.runtime.run();
  const slow = t.runtime.call('Slow');
  t.runtime.abort();
  await assert.rejects(slow, BasicScript.AbortError);
  release(100);
  await delay(2);
  assert.equal(await t.runtime.call('Quick'), 1, 'the aborted call never resumed');
});

/* ---- maxSteps ---------------------------------------------------------- */

test('maxSteps stops a runaway script with a runtime error', async function () {
  const e = await failure('Dim n\nDo\n  n = n + 1\nLoop', { maxSteps: 10000 });
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.equal(e.number, BasicScript.ERR_STEP_LIMIT);
  assert.match(e.message, /Step limit exceeded/);
  assert.ok(e.line >= 2 && e.line <= 4);
  assert.equal(e.basicStack[0].procedure, '(module)');
});

test('maxSteps counts statements exactly', async function () {
  const source = 'Dim a\na = 1\na = 2\na = 3\na = 4\nDebug.Print a';
  assert.deepEqual(await lines(source, { maxSteps: 5 }), ['4']);
  const e = await failure(source, { maxSteps: 4 });
  assert.equal(e.number, BasicScript.ERR_STEP_LIMIT);
  assert.equal(e.line, 6);
  const loop = 'Dim i\nFor i = 1 To 100\nNext\nDebug.Print "done"';
  assert.deepEqual(await lines(loop, { maxSteps: 102 }), ['done']);
  await raises(loop, BasicScript.ERR_STEP_LIMIT, { maxSteps: 101 });
});

test('maxSteps applies to each run and call separately, across slices and waits', async function () {
  const t = runtimeWith('Sub Work()\n  Dim i\n  For i = 1 To 3000: Next\nEnd Sub\nSub Wait()\n  Dim i\n  For i = 1 To 2000\n    If i Mod 500 = 0 Then DoEvents\n  Next\nEnd Sub', { maxSteps: 10000 });
  await t.runtime.run();
  await t.runtime.call('Work');
  await t.runtime.call('Work');
  await t.runtime.call('Work');
  await t.runtime.call('Work');
  await t.runtime.call('Wait');
  const tight = runtimeWith('Sub Wait()\n  Dim i\n  For i = 1 To 2000\n    If i Mod 500 = 0 Then DoEvents\n  Next\nEnd Sub', { maxSteps: 3000 });
  await tight.runtime.run();
  await assert.rejects(tight.runtime.call('Wait'), function (e) { return e.number === BasicScript.ERR_STEP_LIMIT; });
});

/* ---- Concurrent calls -------------------------------------------------- */

test('several calls may be in flight at once, each with its own frames, sharing module variables', async function () {
  const gates = {};
  const host = { Wait: function (name) { return new Promise(function (resolve) { gates[name] = resolve; }); } };
  const t = runtimeWith([
    'Public Log As String',
    'Function Work(name, n)',
    '  Dim local',
    '  local = n * 10',
    '  Log = Log & name & "<"',
    '  local = local + Host.Wait(name)',
    '  Log = Log & name & ">"',
    '  Work = Deeper(name, local)',
    'End Function',
    'Function Deeper(name, v)',
    '  Deeper = name & ":" & v + Host.Wait(name & "2")',
    'End Function',
    'Function ReadLog()',
    '  ReadLog = Log',
    'End Function'
  ].join('\n'), { globals: { Host: host } });
  await t.runtime.run();
  const a = t.runtime.call('Work', ['A', 1]);
  const b = t.runtime.call('Work', ['B', 2]);
  assert.equal(await t.runtime.call('ReadLog'), 'A<B<', 'a third call runs while two are waiting');
  gates.B(5);
  await delay(1);
  gates.A(7);
  await delay(1);
  assert.equal(await t.runtime.call('ReadLog'), 'A<B<B>A>');
  gates.A2(1000);
  gates.B2(2000);
  assert.deepEqual(await Promise.all([a, b]), ['A:1017', 'B:2025']);
});

test('an event handler can run while another procedure waits on a dialog', async function () {
  let answer = null;
  const host = { msgBox: function () { return new Promise(function (resolve) { answer = resolve; }); } };
  const t = runtimeWith([
    'Dim clicks',
    'Sub Main()',
    '  If MsgBox("Continue?", vbYesNo) = vbYes Then Debug.Print "yes after"; clicks; "clicks"',
    'End Sub',
    'Sub Button_Click()',
    '  clicks = clicks + 1',
    '  Debug.Print "click"; clicks',
    'End Sub'
  ].join('\n'), { host: host });
  await t.runtime.run();
  const main = t.runtime.call('Main');
  await t.runtime.call('Button_Click');
  await t.runtime.call('Button_Click');
  answer(6);
  await main;
  assert.deepEqual(t.printed, ['click1', 'click2', 'yes after2clicks']);
});

test('a host function may call back into the Runtime while a script is running', async function () {
  let runtime = null;
  const host = { Callback: function (n) { return runtime.call('Twice', [n]); } };
  const t = runtimeWith('Function Twice(n)\n  Twice = n * 2\nEnd Function\nSub Main()\n  Debug.Print Host.Callback(21) + 1\nEnd Sub', { globals: { Host: host } });
  runtime = t.runtime;
  await t.runtime.run();
  await t.runtime.call('Main');
  assert.deepEqual(t.printed, ['43']);
});

test('an error in one call does not disturb another that is in flight', async function () {
  let release = null;
  const host = { Wait: function () { return new Promise(function (resolve) { release = resolve; }); } };
  const t = runtimeWith('Function Slow()\n  Slow = Host.Wait + 1\nEnd Function\nSub Bad()\n  x = 1 / 0\nEnd Sub', { globals: { Host: host } });
  await t.runtime.run();
  const slow = t.runtime.call('Slow');
  await assert.rejects(t.runtime.call('Bad'), function (e) { return e.number === 11; });
  release(41);
  assert.equal(await slow, 42);
});

/* ---- End and output ---------------------------------------------------- */

test('End stops the program normally', async function () {
  const result = await run('Sub Quit()\n  Debug.Print "quitting"\n  End\n  Debug.Print "never"\nEnd Sub\nDebug.Print "start"\nQuit\nDebug.Print "never either"');
  assert.equal(result.error, null);
  assert.deepEqual(result.lines, ['start', 'quitting']);
});

test('End in one module stops the modules after it, and everything in flight', async function () {
  const result = await run({ 'A.bas': 'Debug.Print "a"\nEnd', 'B.bas': 'Debug.Print "b"' });
  assert.equal(result.error, null);
  assert.deepEqual(result.lines, ['a']);

  let release = null;
  const t = runtimeWith('Sub Waiter()\n  x = Host.Wait\n  Debug.Print "never"\nEnd Sub\nSub Quit()\n  End\nEnd Sub',
    { globals: { Host: { Wait: function () { return new Promise(function (resolve) { release = resolve; }); } } } });
  await t.runtime.run();
  const waiter = t.runtime.call('Waiter');
  assert.equal(await t.runtime.call('Quit'), undefined);
  assert.equal(await waiter, undefined, 'the waiting call ends normally');
  release(1);
  await delay(2);
  assert.deepEqual(t.printed, []);
});

test('Stop does nothing when no debugger is attached', async function () {
  assert.deepEqual(await lines('Debug.Print "a"\nStop\nDebug.Print "b"'), ['a', 'b']);
});

test('the host is told of End, once, before the call settles', async function () {
  const told = [];
  let release = null;
  const Host = { Wait: function () { return new Promise(function (resolve) { release = resolve; }); } };
  const runtime = new BasicScript.Runtime({ host: { ended: function (info) { told.push(info); } }, globals: { Host: Host } });
  runtime.load(BasicScript.compile('Sub Waiter()\n  x = Host.Wait\nEnd Sub\nSub Quit()\n  End\nEnd Sub\nSub Plain()\nEnd Sub', { name: 'a.bas' }));
  await runtime.run();
  await runtime.call('Plain', []);
  assert.equal(told.length, 0);
  const waiter = runtime.call('Waiter', []);
  await runtime.call('Quit', [], { run: 'r1' }).then(function () { assert.equal(told.length, 1); });
  await waiter;
  release(1);
  assert.deepEqual(told.map(function (i) { return [i.runtime === runtime, i.run, i.script, i.line]; }), [[true, 'r1', 'a.bas', 5]]);
});

test('Debug.Print: separators, open lines and the flush at the end', async function () {
  assert.deepEqual(await lines([
    'Debug.Print "a"; "b"; 1; 2',
    'Debug.Print "a", "b", 3',
    'Debug.Print',
    'Debug.Print "x";',
    'Debug.Print "y",',
    'Debug.Print "z"',
    'Debug.Print Null; "|"; Empty; "|"; True; "|"; #1/2/2026#; "|"; 1.5',
    'Debug.Print , "tab first"',
    'Debug.Print "a";: Debug.Print "b"',
    'Debug.Print "multi" & vbCrLf & "line"',
    'Debug.Print "left open";'
  ].join('\n')), ['ab12', 'a\tb\t3', '', 'xy\tz', 'Null||True|1/2/2026|1.5', '\ttab first', 'ab', 'multi\r\nline', 'left open']);
});

test('a line left open by one module is continued by the next module of the same run', async function () {
  const result = await run({ 'A.bas': 'Debug.Print "from A, ";', 'B.bas': 'Debug.Print "from B";', 'C.bas': 'Debug.Print " and C"\nDebug.Print "tail";' });
  assert.equal(result.error, null);
  assert.deepEqual(result.lines, ['from A, from B and C', 'tail']);
});

test('a line left open by a call is flushed when the call ends', async function () {
  const t = runtimeWith('Sub Part(text)\n  Debug.Print text;\nEnd Sub');
  await t.runtime.run();
  await t.runtime.call('Part', ['one']);
  await t.runtime.call('Part', ['two']);
  assert.deepEqual(t.printed, ['one', 'two']);
});

test('an open line is flushed when the program fails, too', async function () {
  const result = await run('Debug.Print "partial";\nx = 1 / 0');
  assert.equal(result.error.number, 11);
  assert.deepEqual(result.lines, ['partial']);
});

test('an exception in host.print is error 440', async function () {
  const e = await failure('Debug.Print "x"', { host: { print: function () { throw new Error('console closed'); } } });
  assert.equal(e.number, 440);
  assert.equal(e.message, 'console closed');
  assert.equal(e.line, 1);
});

/* ---- Positions and stacks --------------------------------------------- */

test('every statement has its own line and column, also on a shared line', async function () {
  let e = await raises('Dim a, b\na = 1: b = 0: a = a / b: b = 2', 11);
  assert.deepEqual([e.script, e.line, e.column], ['Test.bas', 2, 15]);
  e = await raises('If True Then x = 1: y = x \\ 0', 11);
  assert.deepEqual([e.line, e.column], [1, 21]);
  e = await raises('x = 1 + _\n    "a"', 13);
  assert.deepEqual([e.line, e.column], [1, 1], 'a continued statement is reported where it starts');
  e = await raises('    Debug.Print 1 / 0', 11);
  assert.deepEqual([e.line, e.column], [1, 5]);
});

test('errors in block headers are reported on the header line', async function () {
  assert.equal((await raises('Dim i\ni = 1\n\nIf i / 0 > 1 Then\n  i = 2\nEnd If', 11)).line, 4);
  assert.equal((await raises('If False Then\nElseIf 1 / 0 Then\nEnd If', 11)).line, 2);
  assert.equal((await raises('Dim i\nFor i = 1 To "x"\nNext', 13)).line, 2);
  assert.equal((await raises('Dim i\nDo\n  i = i + 1\nLoop Until i / 0 > 1', 11)).line, 4);
  assert.equal((await raises('Dim i\nDo While 1 / i\nLoop', 11)).line, 2);
  assert.equal((await raises('While "x"\nWend', 13)).line, 1);
  assert.equal((await raises('Select Case 1\n  Case 1 / 0\nEnd Select', 11)).line, 2);
  assert.equal((await raises('Dim i As Integer\nFor i = 32766 To 40000\n  x = i\nNext', 6)).line, 4, 'the overflow happens at Next');
});

test('a runtime error carries the BASIC call stack, innermost first', async function () {
  const e = await failure({
    'Main.bas': 'Sub Main()\n  Dim r\n\n  r = Helper(3)\nEnd Sub\nMain',
    'Lib.bas': 'Function Helper(n)\n  Helper = Inner(n - 3)\nEnd Function\nPrivate Function Inner(d)\n\n\n  Inner = 10 \\ d\nEnd Function'
  });
  assert.equal(e.number, 11);
  assert.equal(e.message, 'Division by zero');
  assert.deepEqual([e.script, e.line, e.column], ['Lib.bas', 7, 3]);
  assert.deepEqual(e.basicStack, [
    { procedure: 'Inner', script: 'Lib.bas', line: 7 },
    { procedure: 'Helper', script: 'Lib.bas', line: 2 },
    { procedure: 'Main', script: 'Main.bas', line: 4 },
    { procedure: '(module)', script: 'Main.bas', line: 6 }
  ]);
});

test('RuntimeError has number, message, script, line, column and basicStack', async function () {
  const e = await failure('Dim a(3)\na(4) = 1');
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.ok(e instanceof Error);
  assert.equal(e.name, 'RuntimeError');
  assert.equal(e.number, 9);
  assert.equal(e.message, 'Subscript out of range');
  assert.deepEqual([e.script, e.line, e.column], ['Test.bas', 2, 1]);
  assert.deepEqual(e.basicStack, [{ procedure: '(module)', script: 'Test.bas', line: 2 }]);
  assert.equal(e.cause, undefined);
});

/* ---- Benchmark --------------------------------------------------------- */

test('benchmark: a million iterations of total = total + i * 2 take well under a second', async function (t) {
  const source = 'For i = 1 To 1000000 : total = total + i * 2 : Next\nDebug.Print total';
  let best = Infinity;
  for (let round = 0; round < 3; round++) {
    const started = performance.now();
    assert.deepEqual(await lines(source), ['1000001000000']);
    best = Math.min(best, performance.now() - started);
  }
  t.diagnostic('benchmark: ' + best.toFixed(0) + ' ms for 1,000,000 iterations (best of 3)');
  assert.ok(best < 1000, 'took ' + best.toFixed(0) + ' ms');
});
