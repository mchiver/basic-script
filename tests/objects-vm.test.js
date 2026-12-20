'use strict';

/*
 * The hard requirements of the virtual machine, with objects and error handling in play:
 * no JavaScript recursion per BASIC call, suspension on host promises anywhere, time slicing,
 * positions and the BASIC call stack of errors, Err per thread.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, FIXED_NOW } = require('./helpers/basic');

function make(source, options) {
  const printed = [];
  const o = Object.assign({}, options);
  o.host = Object.assign({ print: function (line) { printed.push(line); }, now: function () { return FIXED_NOW; } }, o.host);
  const runtime = new BasicScript.Runtime(o);
  runtime.load(BasicScript.compile(source, { name: 'Test.bas' }));
  return { runtime: runtime, printed: printed };
}

function later(value, ms) {
  return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms || 1); });
}

function rejection(promise) {
  return promise.then(function (value) { throw new Error('expected a rejection, got ' + JSON.stringify(value)); }, function (e) { return e; });
}

/* ---- No JavaScript recursion ------------------------------------------------------------ */

test('method calls, property accessors, constructors and Default members are frames, not JavaScript recursion', async function () {
  const source = [
    'Class Node',
    '  Public Depth As Long, Child As Node',
    '  Public Sub New(ByVal d As Long)',
    '    Depth = d',
    '    If d > 1 Then Set Child = New Node(d - 1)',
    '  End Sub',
    '  Public Function Count() As Long',
    '    If Child Is Nothing Then Count = 1 Else Count = 1 + Child.Count()',
    '  End Function',
    '  Public Property Get Deepest() As Long',
    '    If Child Is Nothing Then Deepest = Depth Else Deepest = Child.Deepest',
    '  End Property',
    '  Public Default Property Get At(ByVal n As Long) As Node',
    '    If n = 0 Then Set At = Me Else Set At = Child(n - 1)',
    '  End Property',
    'End Class',
    'Dim root As New Node(20000), o As Object',
    'Set o = root',
    'Debug.Print root.Count(); root.Deepest; root(19999).Depth; o.Count(); o.Deepest'
  ].join('\n');
  assert.deepEqual(await lines(source, { maxCallDepth: 100000 }), ['20000' + '1' + '1' + '20000' + '1']);
});

test('event handlers and error handling are frames too', async function () {
  const source = [
    'Class Chain',
    '  Public Event Hop(ByVal n As Long, ByRef total As Long)',
    '  Public Sub Go(ByVal n As Long, ByRef total As Long)',
    '    RaiseEvent Hop(n, total)',
    '  End Sub',
    'End Class',
    'Dim WithEvents c As Chain',
    'Sub c_Hop(ByVal n As Long, ByRef total As Long)',
    '  total = total + 1',
    '  If n > 1 Then c.Go n - 1, total',
    'End Sub',
    'Function Unwind(ByVal n As Long) As Long',
    '  On Error GoTo Caught',
    '  If n = 0 Then Error 5',
    '  Unwind = Unwind(n - 1) + 1',
    '  Exit Function',
    'Caught:',
    '  Unwind = 1000000',
    'End Function',
    'Function Rethrow(ByVal n As Long) As Long',
    '  On Error GoTo Caught',
    '  If n = 0 Then Error 5',
    '  Rethrow = Rethrow(n - 1)',
    '  Exit Function',
    'Caught:',
    '  Err.Raise Err.Number + 1',
    'End Function',
    'Dim total As Long',
    'Set c = New Chain',
    'c.Go 10000, total',
    'Debug.Print total; Unwind(20000)',
    'On Error Resume Next',
    'x = Rethrow(20000)',
    'Debug.Print Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source, { maxCallDepth: 100000 }), ['10000' + '1020000', '20006']);
});

test('call depth beyond maxCallDepth is error 28 for methods, constructors and handlers alike', async function () {
  const cls = 'Class R\n  Public Function F(n)\n    F = F(n + 1)\n  End Function\n  Public Property Get P()\n    P = Me.P\n  End Property\n  Public Sub New(Optional again = False)\n    Dim r As R\n    If again Then Set r = New R(True)\n  End Sub\n  Public Event E()\n  Public Sub Fire()\n    RaiseEvent E\n  End Sub\nEnd Class\nDim WithEvents w As R\nSub w_E()\n  w.Fire\nEnd Sub\nDim r As New R\n';
  for (const statement of ['x = r.F(1)', 'x = r.P', 'Set x = New R(True)', 'Set w = r\nw.Fire']) {
    const result = await run(cls + statement, { maxCallDepth: 40 });
    assert.equal(result.error.number, 28, statement);
    assert.ok(result.error.basicStack.length <= 40);
  }
});

/* ---- Suspension --------------------------------------------------------------------------- */

test('a host promise suspends the script inside a constructor, a property, a method, a Default member and a field initialiser', async function () {
  const source = [
    'Class Loader',
    '  Private first As New Part("field")',
    '  Public Data',
    '  Public Sub New(ByVal key)',
    '    Data = Host.Load(key)',
    '  End Sub',
    '  Public Property Get Twice()',
    '    Twice = Host.Load(Data) & Host.Load(Data)',
    '  End Property',
    '  Public Property Let Stored(ByVal v)',
    '    Data = Host.Load(v)',
    '  End Property',
    '  Public Function Both(ByVal a, ByVal b)',
    '    Both = Host.Load(a) & "+" & Host.Load(b)',
    '  End Function',
    '  Public Default Property Get Item(ByVal i)',
    '    Item = Host.Load("item" & i)',
    '  End Property',
    'End Class',
    'Class Part',
    '  Public Sub New(tag)',
    '    Debug.Print "part " & Host.Load(tag)',
    '  End Sub',
    'End Class',
    'Dim l As New Loader("k")',
    'Debug.Print l.Data & " | " & l.Twice & " | " & l.Both(1, 2) & " | " & l(7) & l(8)',
    'l.Stored = "s"',
    'n = Len(l.Twice) + Len(New Loader("zz").Data)',
    'Debug.Print l.Data; n'
  ].join('\n');
  let calls = 0;
  const t = make(source, { globals: { Host: { Load: function (key) { calls++; return later('<' + key + '>', 1); } } } });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['part <field>', '<k> | <<k>><<k>> | <1>+<2> | <item7><item8>', 'part <field>', '<s>' + String(10 + 4)]);
  assert.equal(calls, 13);
});

test('a host promise suspends the script inside an event handler and inside an error handler', async function () {
  const source = [
    'Class Bell',
    '  Public Event Ring(ByRef answer)',
    '  Public Function Ask()',
    '    Dim answer',
    '    RaiseEvent Ring(answer)',
    '    Ask = answer',
    '  End Function',
    'End Class',
    'Dim WithEvents b As Bell',
    'Sub b_Ring(ByRef answer)',
    '  answer = Host.Load("ring")',
    'End Sub',
    'Function Guarded()',
    '  On Error GoTo Trap',
    '  Guarded = Host.Fail("first")',
    '  Guarded = Guarded & " then " & Host.Load("after resume")',
    '  Exit Function',
    'Trap:',
    '  Guarded = Host.Load("in handler: " & Err.Number & " " & Err.Description)',
    '  Resume Next',
    'End Function',
    'Set b = New Bell',
    'Debug.Print b.Ask()',
    'Debug.Print Guarded()'
  ].join('\n');
  const host = {
    Load: function (key) { return later('<' + key + '>', 1); },
    Fail: function (what) { return later(0, 1).then(function () { throw new Error(what + ' failed'); }); }
  };
  const t = make(source, { globals: { Host: host } });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['<ring>', '<in handler: 440 first failed> then <after resume>']);
});

test('a rejected host promise is an error at the statement that waited, and can be resumed', async function () {
  const source = 'Class C\n  Public Function Risky()\n    Risky = "before"\n    Risky = Host.Fail()\n  End Function\nEnd Class\nDim c As New C, v\nOn Error Resume Next\nv = c.Risky()\nDebug.Print "["; v; "]"; Err.Number; Err.Line; Err.Description\nOn Error GoTo 0\nv = c.Risky()';
  const t = make(source, { globals: { Host: { Fail: function () { return later(0, 1).then(function () { throw new Error('down'); }); } } } });
  const e = await rejection(t.runtime.run());
  assert.deepEqual(t.printed, ['[]4404down']);
  assert.deepEqual([e.number, e.message, e.line], [440, 'down', 4]);
  assert.deepEqual(e.basicStack, [{ procedure: 'C.Risky', script: 'Test.bas', line: 4 }, { procedure: '(module)', script: 'Test.bas', line: 12 }]);
  assert.equal(e.cause.message, 'down');
});

test('long work inside methods is sliced, and abort stops it', async function () {
  const source = 'Class W\n  Public n\n  Public Sub Spin()\n    Do\n      n = n + 1\n      Touch\n    Loop\n  End Sub\n  Private Sub Touch()\n  End Sub\nEnd Class\nDim w As New W\nw.Spin';
  const t = make(source, { sliceMs: 2 });
  let ticks = 0;
  const timer = setInterval(function () { ticks++; }, 1);
  const running = t.runtime.run();
  await later(0, 30);
  t.runtime.abort();
  await assert.rejects(running, BasicScript.AbortError);
  clearInterval(timer);
  assert.ok(ticks >= 3, 'the event loop kept turning: ' + ticks);
});

test('threads keep their own Err and their own error handling', async function () {
  let release;
  const gate = new Promise(function (resolve) { release = resolve; });
  const source = 'Function Slow()\n  On Error Resume Next\n  Error 5\n  x = Host.Wait()\n  Slow = Err.Number\nEnd Function\nFunction Quick()\n  On Error Resume Next\n  Quick = Err.Number\n  Error 9\n  Quick = Quick & "," & Err.Number\nEnd Function';
  const t = make(source, { globals: { Host: { Wait: function () { return gate; } } } });
  const slow = t.runtime.call('Slow', []);
  assert.equal(await t.runtime.call('Quick', []), '0,9');
  release(1);
  assert.equal(await slow, 5);
});

/* ---- Positions and stacks ------------------------------------------------------------------- */

test('stack entries show Class.Member for methods, property accessors, constructors and Class_Initialize', async function () {
  const source = [
    'Class Inner',
    '  Public Sub New(ByVal fail)',
    '    If fail = "new" Then Error 101',
    '  End Sub',
    '  Private Sub Class_Initialize()',
    '    If Mode = "init" Then Error 102',
    '  End Sub',
    '  Public Property Get Value()',
    '    Error 103',
    '  End Property',
    '  Public Property Let Value(v)',
    '    Error 104',
    '  End Property',
    '  Public Sub Work()',
    '    Error 105',
    '  End Sub',
    'End Class',
    'Class Outer',
    '  Private part As Inner',
    '  Public Sub Run(ByVal what)',
    '    Select Case what',
    '      Case "new", "init" : Set part = New Inner(what)',
    '      Case "get" : Set part = New Inner("") : x = part.Value',
    '      Case "let" : Set part = New Inner("") : part.Value = 1',
    '      Case "work" : Set part = New Inner("") : part.Work',
    '    End Select',
    '  End Sub',
    'End Class',
    'Public Mode',
    'Sub Try1(ByVal what)',
    '  Dim o As New Outer',
    '  Mode = what',
    '  o.Run what',
    'End Sub'
  ].join('\n');
  const expected = {
    'new': [101, 3, ['Inner.New:3', 'Outer.Run:22', 'Try1:33']],
    'init': [102, 6, ['Inner.Class_Initialize:6', 'Inner.New:2', 'Outer.Run:22', 'Try1:33']],
    'get': [103, 9, ['Inner.Value:9', 'Outer.Run:23', 'Try1:33']],
    'let': [104, 12, ['Inner.Value:12', 'Outer.Run:24', 'Try1:33']],
    'work': [105, 15, ['Inner.Work:15', 'Outer.Run:25', 'Try1:33']]
  };
  for (const what of Object.keys(expected)) {
    const t = make(source);
    const e = await rejection(t.runtime.call('Try1', [what]));
    assert.deepEqual([e.number, e.line, e.basicStack.map(function (f) { return f.procedure + ':' + f.line; })], expected[what], what);
    assert.equal(e.script, 'Test.bas');
    assert.ok(e.column >= 1);
  }
});

test('errors in field initialisers and in classes without Sub New are placed at the code that failed', async function () {
  let r = await run('Class Part\n  Public Sub New()\n    Error 77\n  End Sub\nEnd Class\nClass Whole\n  Public Name\n  Private p As New Part\nEnd Class\nClass Derived\n  Inherits Whole\nEnd Class\n\nDim d As New Derived');
  assert.deepEqual([r.error.number, r.error.line], [77, 3]);
  assert.deepEqual(r.error.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['Part.New:3', 'Whole.(fields):8', '(module):14']);
  r = await run('Class A\n  Public Sub New(x)\n  End Sub\nEnd Class\nClass B\n  Public a As New A\nEnd Class\nx = 1\nSet x = New B');
  assert.deepEqual([r.error.number, r.error.line], [449, 6]);
});

test('an error while an argument list is indexed after a call is placed at the statement', async function () {
  const r = await run('Class C\n  Public Function Items()\n    Items = Array(1, 2)\n  End Function\n  Public Function Num()\n    Num = 5\n  End Function\nEnd Class\nDim c As New C\nDebug.Print c.Items(1)\nDebug.Print c.Items(5)');
  assert.deepEqual(r.lines, ['2']);
  assert.deepEqual([r.error.number, r.error.line], [9, 11]);
  assert.deepEqual(r.error.basicStack, [{ procedure: '(module)', script: 'Test.bas', line: 11 }]);
  assert.equal((await run('Class C\n  Public Function Num()\n    Num = 5\n  End Function\nEnd Class\nDim c As New C\nDebug.Print c.Num(1)')).error.number, 450);
});

test('the step limit counts statements in methods and handlers, and names where it stopped', async function () {
  const r = await run('Class C\n  Public Sub Spin()\n    Do\n    Loop\n  End Sub\nEnd Class\nDim c As New C\nc.Spin', { maxSteps: 1000 });
  assert.equal(r.error.number, BasicScript.ERR_STEP_LIMIT);
  assert.deepEqual(r.error.basicStack.map(function (f) { return f.procedure; }), ['C.Spin', '(module)']);
});

test('End inside a method stops the program', async function () {
  assert.deepEqual(await lines('Class C\n  Public Sub Quit()\n    Debug.Print "quitting"\n    End\n  End Sub\nEnd Class\nDim c As New C\nc.Quit\nDebug.Print "never"'), ['quitting']);
});

test('the engine files need nothing from Node or the DOM, and load in the documented order', function () {
  const fs = require('fs');
  const path = require('path');
  const vm = require('vm');
  const { ROOT, FILES } = require('./helpers/basic');
  const header = fs.readFileSync(path.join(ROOT, 'engine', 'basic.js'), 'utf8').split('*/')[0];
  const documented = header.match(/engine\/(\w+\.js)/g).map(function (s) { return s.replace('engine/', ''); });
  assert.deepEqual(documented, FILES);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'engine')).filter(function (f) { return /\.js$/.test(f); }).sort(), FILES.slice().sort());
  const context = vm.createContext({});
  FILES.forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', file), 'utf8'), context, { filename: file });
  });
  const result = vm.runInContext('var out = []; var rt = new BasicScript.Runtime({ host: { print: function (l) { out.push(l); } } });' +
    'rt.load(BasicScript.compile("Class C\\n Public n\\nEnd Class\\nDim c As New C\\nc.n = 2\\nOn Error Resume Next\\nError 5\\nDebug.Print c.n; Err.Number")); rt.run().then(function () { return out; });', context);
  return result.then(function (out) { assert.deepEqual(Array.from(out), ['25']); });
});

/* ---- Damaged programs ----------------------------------------------------------------------- */

test('mutated phase 4 programs fail cleanly or run', async function () {
  /* As robustness.test.js, over the object programs, with the phase 4 words among the scraps and a generator whose low bits are random too. */
  const fs = require('fs');
  const path = require('path');
  const ROUNDS = 3000;
  const SCRAPS = ['If', 'Then', 'Else', 'End', 'Sub', 'Function', 'For', 'Each', 'Next', 'Do', 'Loop', 'Select', 'Case', 'With', 'Dim', 'Const', 'Public', 'Private', 'Exit',
    'Set', 'ByRef', 'Optional', 'As', 'Is', 'New', 'Me', 'Class', 'Property', 'Enum', 'Page', 'Control', 'Nothing', 'Debug.Print', 'End If', 'End Sub', '(', ')', ',', '.', ':', '=', '"', '&', '\n',
    'Inherits', 'Implements', 'Interface', 'End Class', 'End Property', 'Property Get', 'Property Let', 'Property Set', 'Overrides', 'Overridable', 'MustOverride', 'MustInherit', 'MyBase',
    'MyBase.New', 'Protected', 'Default', 'Event', 'RaiseEvent', 'WithEvents', 'On Error Resume Next', 'On Error GoTo 0', 'On Error GoTo', 'Resume', 'Resume Next', 'GoTo', 'Err',
    'Err.Raise', 'Error', 'Collection', 'Dictionary', 'TypeOf', 'Object', 'Exit Property', 'End Enum', 'End Interface', 'As New', 'Shared', 'x'];
  function findPrograms(folder) {
    let found = [];
    fs.readdirSync(folder, { withFileTypes: true }).forEach(function (entry) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) found = found.concat(findPrograms(full));
      else if (/\.bas$/i.test(entry.name)) found.push(full);
    });
    return found.sort();
  }
  function generator(a) {
    return function (n) {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
    };
  }
  function mutate(source, pick) {
    const all = source.split('\n');
    for (let k = 1 + pick(3); k > 0; k--) {
      const i = pick(all.length);
      const line = all[i];
      const at = pick(line.length + 1);
      switch (pick(6)) {
        case 0: all.splice(i, 1); break;
        case 1: all.splice(i, 0, all[pick(all.length)] || ''); break;
        case 2: all[i] = line.slice(0, at) + line.slice(at + 1 + pick(6)); break;
        case 3: all[i] = line.slice(0, at) + ' ' + SCRAPS[pick(SCRAPS.length)] + ' ' + line.slice(at); break;
        case 4: all[i] = line.slice(0, at); break;
        default: {
          const j = pick(all.length);
          all[i] = all[j];
          all[j] = line;
        }
      }
      if (!all.length) all.push('');
    }
    return all.join('\n');
  }
  const folder = path.join(__dirname, 'conformance');
  const programs = findPrograms(path.join(folder, 'objects')).concat(findPrograms(path.join(folder, 'independent-objects'))).map(function (file) { return fs.readFileSync(file, 'utf8'); });
  const pick = generator(20261214);
  let compiled = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const source = mutate(programs[pick(programs.length)], pick);
    const context = 'round ' + round + ':\n' + source;
    let program = null;
    try {
      program = BasicScript.compile(source, { name: 'Mutant.bas' });
    } catch (e) {
      assert.ok(e instanceof BasicScript.CompileError, 'compile threw something else: ' + (e && e.stack) + '\n' + context);
      e.errors.forEach(function (x) {
        assert.ok(typeof x.message === 'string' && x.message !== '' && x.line >= 1 && x.column >= 1 && x.script === 'Mutant.bas', JSON.stringify(x) + '\n' + context);
      });
      continue;
    }
    compiled++;
    const runtime = new BasicScript.Runtime({ maxSteps: 20000, sliceMs: 100000, host: { print: function () {}, now: function () { return FIXED_NOW; } } });
    try {
      runtime.load(program);
      await runtime.run();
    } catch (e) {
      assert.ok(e instanceof BasicScript.CompileError || e instanceof BasicScript.RuntimeError, 'run threw something else: ' + (e && e.stack) + '\n' + context);
      if (e instanceof BasicScript.RuntimeError) {
        assert.notEqual(e.number, 51, 'internal error: ' + e.message + '\n' + (e.cause && e.cause.stack) + '\n' + context);
        assert.ok(e.line >= 1 && e.column >= 1 && e.basicStack.length >= 1, 'no position on ' + e.message + '\n' + context);
      }
    }
  }
  assert.ok(compiled > ROUNDS / 10, 'enough mutants still compile to exercise the virtual machine: ' + compiled);
});
