'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, failure, compileFailure } = require('./helpers/basic');

function runtimeWith(sources, options) {
  const printed = [];
  const o = Object.assign({}, options);
  o.host = Object.assign({ print: function (line) { printed.push(line); } }, o.host);
  const runtime = new BasicScript.Runtime(o);
  const named = typeof sources === 'string' ? { 'Test.bas': sources } : sources;
  Object.keys(named).forEach(function (name) { runtime.load(BasicScript.compile(named[name], { name: name })); });
  return { runtime: runtime, printed: printed };
}

/* ---- compile ----------------------------------------------------------- */

test('compile returns a program that carries its name', function () {
  const program = BasicScript.compile('x = 1', { name: 'Main.bas' });
  assert.ok(program instanceof BasicScript.Program);
  assert.equal(program.name, 'Main.bas');
  assert.equal(BasicScript.compile('x = 1').name, 'Script');
});

test('CompileError has message, script, line, column and all errors', function () {
  assert.throws(function () { BasicScript.compile('x = 1\ny = (2\nz = 3 +\n', { name: 'Bad.bas' }); }, function (e) {
    assert.ok(e instanceof BasicScript.CompileError);
    assert.ok(e instanceof Error);
    assert.equal(e.name, 'CompileError');
    assert.deepEqual([e.script, e.line, e.column], ['Bad.bas', 2, 7]);
    assert.match(e.message, /^Expected '\)' but found end of line \(and 1 more\)$/);
    assert.deepEqual(e.errors, [
      { message: 'Expected \')\' but found end of line', script: 'Bad.bas', line: 2, column: 7 },
      { message: 'Expected an expression but found end of line', script: 'Bad.bas', line: 3, column: 8 }
    ]);
    return true;
  });
});

test('compile reports what can be known without the other modules', function () {
  const cases = [
    ['Dim a\nDim a', /'a' is already declared in this module/, 2],
    ['Sub S()\n  Dim a\n  Dim A As Long\nEnd Sub', /'A' is already declared in this procedure/, 3],
    ['Sub S(a)\n  Dim a\nEnd Sub', /'a' is already declared in this procedure/, 2],
    ['Function F()\n  Dim F\nEnd Function', /'F' is already declared in this procedure/, 2],
    ['Sub S()\nEnd Sub\nSub s()\nEnd Sub', /'s' is already declared in this module/, 3],
    ['Dim S\nSub S()\nEnd Sub', /'S' is already declared in this module/, 1],
    ['Const A = 1\nA = 2', /Cannot assign to 'A': it is a constant/, 2],
    ['vbCrLf = "x"', /Cannot assign to 'vbCrLf': it is a constant/, 1],
    ['Sub S()\nEnd Sub\nS = 1', /Cannot assign to 'S': it is a procedure/, 3],
    ['Len = 1', /Cannot assign to 'Len': it is a built-in function/, 1],
    ['Exit For', /Exit For is only allowed inside For ... Next/, 1],
    ['Do\n  Exit For\nLoop', /Exit For is only allowed inside For ... Next/, 2],
    ['For i = 1 To 2\n  Exit Do\nNext', /Exit Do is only allowed inside Do ... Loop/, 2],
    ['Exit Sub', /Exit Sub is only allowed inside a Sub/, 1],
    ['Function F()\n  Exit Sub\nEnd Function', /Exit Sub is only allowed inside a Sub/, 2],
    ['Sub S()\n  Exit Function\nEnd Sub', /Exit Function is only allowed inside a Function/, 2],
    ['x = .Name', /'.Name' can only be used inside With ... End With/, 1],
    ['Dim n\nDim a(n)', /Constant expression required/, 2],
    ['Const C = Now', /Constant expression required/, 1],
    ['Dim x\nConst C = x + 1', /Constant expression required/, 2],
    ['Const A = B\nConst B = A', /Circular definition of constant/, 1],
    ['Const Z = 1 / 0', /Division by zero in constant expression/, 1],
    ['Dim a(5 To 1)', /upper bound of 'a' is below its lower bound/, 1],
    ['Dim a(3)\nReDim a(5)', /'a' was declared with fixed bounds and cannot be resized/, 2],
    ['Dim n As Long\nReDim n(5)', /ReDim needs a dynamic array or a Variant/, 2],
    ['Dim n As Long\nErase n', /Erase needs an array/, 2],
    ['Dim a(3), b(3)\na = b', /Cannot assign to the fixed-size array 'a'/, 2],
    ['Dim s As String\nFor Each s In Array(1)\nNext', /The variable of For Each must be a Variant or an Object/, 2],
    ['Dim a(2)\nFor a = 1 To 2\nNext', /The loop variable 'a' is an array/, 2],
    ['Mid(s, 1, 1) = "x"', /The Mid statement is not supported/, 1],
    ['Sub S(a)\nEnd Sub\nS b:=1, 2', /A positional argument cannot follow a named argument/, 3],
    ['x = Len(s:="a")', /Len does not take named arguments/, 1]
  ];
  cases.forEach(function (c) {
    assert.throws(function () { BasicScript.compile(c[0], { name: 'T.bas' }); }, function (e) {
      assert.ok(e instanceof BasicScript.CompileError, c[0] + ' -> ' + e);
      assert.match(e.errors[0].message, c[1], c[0]);
      assert.equal(e.errors[0].line, c[2], c[0]);
      return true;
    }, c[0]);
  });
});

test('what depends on other modules or on host globals is left to linking', async function () {
  BasicScript.compile('Option Explicit\nx = FromElsewhere + 1\ny = 2\nDim a(SizeFromElsewhere)\nConst C = OtherConst * 2\nDoSomething a, C');
  let e = await compileFailure('Option Explicit\nx = 1');
  assert.deepEqual(e.errors, [{ message: 'Variable not defined: x', script: 'Test.bas', line: 2, column: 1 }]);
  e = await compileFailure('Dim a(n)');
  assert.deepEqual(e.errors, [{ message: 'Constant expression required', script: 'Test.bas', line: 1, column: 7 }]);
  e = await compileFailure('Const C = Unknown1 * 2');
  assert.match(e.message, /Constant expression required/);
  assert.deepEqual(await lines({ 'A.bas': 'Public Const Size = 3', 'B.bas': 'Dim a(Size)\nConst Twice = Size * 2\nDebug.Print UBound(a); Twice' }), ['36']);
});

test('Kill, MkDir and the other file procedures are refused by name unless something defines them', async function () {
  for (const call of ['Kill "old.txt"', 'MkDir "data"', 'RmDir "data"', 'ChDir "data"', 'ChDrive "C"', 'FileCopy "a", "b"']) {
    const name = call.split(' ')[0];
    BasicScript.compile(call);
    const e = await compileFailure('Debug.Print "nothing runs"\n' + call);
    assert.deepEqual(e.errors, [{ message: name + ' is not supported yet (file statements)', script: 'Test.bas', line: 2, column: 1 }]);
  }
  const seen = [];
  assert.deepEqual(await lines('Kill "old.txt"\nDebug.Print "host Kill ran"', { globals: { Kill: function (path) { seen.push(path); } } }), ['host Kill ran']);
  assert.deepEqual(seen, ['old.txt']);
  assert.deepEqual(await lines('Sub MkDir(path)\n  Debug.Print "my MkDir "; path\nEnd Sub\nMkDir "x"'), ['my MkDir x']);
});

test('compile collects syntax problems from the whole module', function () {
  assert.throws(function () {
    BasicScript.compile('Sub A()\n  x = \nEnd Sub\nSub B()\n  If y Then\nEnd Sub\nType C\nEnd Type\nz = 1 +', { name: 'T.bas' });
  }, function (e) {
    assert.deepEqual(e.errors.map(function (x) { return x.line; }), [2, 5, 7, 9]);
    return true;
  });
});

/* ---- load, run --------------------------------------------------------- */

test('run links, then runs the module-level code of each module once, in load order', async function () {
  const t = runtimeWith({ 'A.bas': 'Debug.Print "A"; Helper()', 'B.bas': 'Debug.Print "B"\nFunction Helper()\n  Helper = " (helped)"\nEnd Function' });
  assert.equal(await t.runtime.run(), undefined);
  assert.deepEqual(t.printed, ['A (helped)', 'B']);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['A (helped)', 'B'], 'nothing runs twice');
  t.runtime.load(BasicScript.compile('Debug.Print "C"; Helper()', { name: 'C.bas' }));
  await t.runtime.run();
  assert.deepEqual(t.printed, ['A (helped)', 'B', 'C (helped)'], 'a module loaded later is linked against the earlier ones');
});

test('load accepts only compiled programs', function () {
  const runtime = new BasicScript.Runtime();
  assert.throws(function () { runtime.load('x = 1'); }, TypeError);
  assert.throws(function () { runtime.load({ name: 'x' }); }, TypeError);
});

test('a program can be loaded into several runtimes; each has its own variables', async function () {
  const program = BasicScript.compile('Public n\nFunction Bump()\n  n = n + 1\n  Bump = n\nEnd Function');
  const a = new BasicScript.Runtime();
  const b = new BasicScript.Runtime();
  a.load(program);
  b.load(program);
  await a.run();
  await b.run();
  await a.call('Bump');
  assert.equal(await a.call('Bump'), 2);
  assert.equal(await b.call('Bump'), 1);
});

test('a runtime error in module-level code rejects run()', async function () {
  const t = runtimeWith({ 'A.bas': 'Debug.Print "a"\nx = 1 / 0\nDebug.Print "not reached"', 'B.bas': 'Debug.Print "b"' });
  await assert.rejects(t.runtime.run(), function (e) { return e instanceof BasicScript.RuntimeError && e.number === 11 && e.script === 'A.bas'; });
  assert.deepEqual(t.printed, ['a']);
});

/* ---- call, has --------------------------------------------------------- */

test('call runs a public Sub or Function and resolves to its result as a JavaScript value', async function () {
  const t = runtimeWith([
    'Public total',
    'Sub Add(n)',
    '  total = total + n',
    'End Sub',
    'Function GetTotal()',
    '  GetTotal = total',
    'End Function',
    'Function Describe(name As String, Optional times As Integer = 1, Optional tag)',
    '  Describe = String(times, name)',
    '  If Not IsMissing(tag) Then Describe = Describe & "#" & tag',
    'End Function',
    'Function Kinds(ParamArray xs())',
    '  Dim x, s',
    '  For Each x In xs: s = s & TypeName(x) & " ": Next',
    '  Kinds = s',
    'End Function',
    'Function Values()',
    '  Values = Array(1, "two", #1/2/2026#, Null, Empty, True, Array(3, 4))',
    'End Function',
    'Function NoValue()',
    'End Function',
    'Function Obj() As Object',
    'End Function',
    'Function Echo(v)',
    '  If IsObject(v) Then Set Echo = v Else Echo = v',
    'End Function',
    'Function SumAll(a)',
    '  Dim x, t',
    '  For Each x In a: t = t + x: Next',
    '  SumAll = t',
    'End Function'
  ].join('\n'));
  const rt = t.runtime;
  await rt.run();
  assert.equal(await rt.call('Add', [5]), undefined);
  assert.equal(await rt.call('add', [2.5]), undefined);
  assert.equal(await rt.call('GETTOTAL'), 7.5);
  assert.equal(await rt.call('Describe', ['ab']), 'a');
  assert.equal(await rt.call('Describe', ['x', 3, 'T']), 'xxx#T');
  assert.equal(await rt.call('Describe', [5, '2']), '55', 'arguments are converted to the parameter types');
  assert.equal(await rt.call('Kinds', [1, 'a', true, null, undefined, new Date(), [1], {}]), 'Integer String Boolean Nothing Empty Date Variant() Object ');
  const values = await rt.call('Values');
  assert.deepEqual(values.slice(0, 2), [1, 'two']);
  assert.equal(values[2].getTime(), new Date(2026, 0, 2).getTime());
  assert.deepEqual(values.slice(3), [null, undefined, true, [3, 4]]);
  assert.equal(await rt.call('NoValue'), undefined);
  assert.equal(await rt.call('Obj'), null);
  const object = { any: 1 };
  assert.equal(await rt.call('Echo', [object]), object);
  assert.equal(await rt.call('SumAll', [[1, 2, 3.5]]), 6.5);
});

test('call rejects for unknown or private procedures and wrong argument counts', async function () {
  const t = runtimeWith('Private Sub Hidden()\nEnd Sub\nSub One(a)\nEnd Sub\nSub Opt(a, Optional b)\nEnd Sub\nPublic v');
  await t.runtime.run();
  await assert.rejects(t.runtime.call('Nope'), function (e) { return e instanceof BasicScript.RuntimeError && e.number === 35; });
  await assert.rejects(t.runtime.call('Hidden'), function (e) { return e.number === 35; });
  await assert.rejects(t.runtime.call('v'), function (e) { return e.number === 35; });
  await assert.rejects(t.runtime.call('One', []), function (e) { return e.number === 449; });
  await assert.rejects(t.runtime.call('One', [1, 2]), function (e) { return e.number === 450; });
  await assert.rejects(t.runtime.call('Opt', []), function (e) { return e.number === 449; });
  await t.runtime.call('Opt', [1]);
  await t.runtime.call('Opt', [1, 2]);
});

test('call links modules that were loaded but not yet run, without running their module code', async function () {
  const t = runtimeWith('Debug.Print "module code"\nFunction Five()\n  Five = 5\nEnd Function');
  assert.equal(await t.runtime.call('Five'), 5);
  assert.deepEqual(t.printed, []);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['module code']);
});

test('a runtime error inside call rejects with position and stack', async function () {
  const t = runtimeWith('Sub Outer()\n  Inner 0\nEnd Sub\nSub Inner(n)\n  Debug.Print 1 \\ n\nEnd Sub');
  await t.runtime.run();
  await assert.rejects(t.runtime.call('Outer'), function (e) {
    assert.equal(e.number, 11);
    assert.deepEqual(e.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['Inner:5', 'Outer:2']);
    return true;
  });
});

test('has tells whether there is a public procedure of that name', async function () {
  const t = runtimeWith('Sub Main()\nEnd Sub\nPrivate Sub Hidden()\nEnd Sub\nFunction Calc()\nEnd Function\nPublic v');
  assert.equal(t.runtime.has('Main'), true, 'known before linking');
  await t.runtime.run();
  assert.equal(t.runtime.has('Main'), true);
  assert.equal(t.runtime.has('MAIN'), true);
  assert.equal(t.runtime.has('calc'), true);
  assert.equal(t.runtime.has('Hidden'), false);
  assert.equal(t.runtime.has('v'), false);
  assert.equal(t.runtime.has('Len'), false);
  assert.equal(t.runtime.has('Other'), false);
});

/* ---- Modules and linking ---------------------------------------------- */

test('Public names are shared between modules; Private and Dim stay in their module', async function () {
  const out = await lines({
    'A.bas': [
      'Public Shared As Long',
      'Public Const Limit = 10',
      'Dim mine',
      'Private Const Secret = "a-secret"',
      'mine = "A"',
      'Shared = 5',
      'Sub ShowA()',
      '  Debug.Print "A sees"; mine; Shared; Secret; Name2()',
      'End Sub',
      'Private Function Helper()',
      '  Helper = "A.Helper"',
      'End Function',
      'Function UseHelper()',
      '  UseHelper = Helper()',
      'End Function'
    ].join('\n'),
    'B.bas': [
      'Dim mine',
      'Const Secret = "b-secret"',
      'mine = "B"',
      'Shared = Shared + Limit',
      'Function Name2()',
      '  Name2 = "/" & mine',
      'End Function',
      'Private Function Helper()',
      '  Helper = "B.Helper"',
      'End Function',
      'ShowA',
      'Debug.Print "B sees"; mine; Shared; Secret; " "; Helper(); " "; UseHelper()'
    ].join('\n')
  });
  assert.deepEqual(out, ['A sees' + 'A' + '15' + 'a-secret' + '/B', 'B sees' + 'B' + '15' + 'b-secret B.Helper A.Helper']);
});

test('the same public name in two modules is a link-time error', async function () {
  let e = await compileFailure({ 'A.bas': 'Sub Run()\nEnd Sub', 'B.bas': 'x = 1\nSub run()\nEnd Sub' });
  assert.match(e.message, /The public name 'run' is already defined in A.bas/);
  assert.deepEqual([e.script, e.line, e.column], ['B.bas', 2, 5]);
  e = await compileFailure({ 'A.bas': 'Public Count', 'B.bas': 'Public Const Count = 1' });
  assert.match(e.message, /The public name 'Count' is already defined in A.bas/);
  assert.deepEqual(await lines({ 'A.bas': 'Private Sub Run()\nEnd Sub\nDim n', 'B.bas': 'Private Sub Run()\nEnd Sub\nDim n\nDebug.Print "ok"' }), ['ok']);
});

test('a link error drops the modules that were being linked and leaves the Runtime usable', async function () {
  const t = runtimeWith('Public Sub First()\n  Debug.Print "first"\nEnd Sub');
  await t.runtime.run();
  t.runtime.load(BasicScript.compile('Option Explicit\nSub Second()\n  Debug.Print Missing1\nEnd Sub\nSub Third()\nEnd Sub', { name: 'Bad.bas' }));
  await assert.rejects(t.runtime.run(), BasicScript.CompileError);
  assert.equal(t.runtime.has('Third'), false);
  await t.runtime.run();
  await t.runtime.call('First');
  t.runtime.load(BasicScript.compile('Sub Third()\n  First\nEnd Sub', { name: 'Good.bas' }));
  await t.runtime.call('Third');
  assert.deepEqual(t.printed, ['first', 'first']);
});

test('name lookup order: locals, the module, public names of other modules, built-ins, host globals', async function () {
  const out = await lines({
    'A.bas': [
      'Public Function Len(s)',
      '  Len = "A.Len"',
      'End Function',
      'Public Who',
      'Who = "A.Who"',
      'Public Function Storage()',
      '  Storage = "A.Storage"',
      'End Function'
    ].join('\n'),
    'B.bas': [
      'Dim Who',
      'Who = "B.Who"',
      'Sub Test(Who)',
      '  Dim UCase',
      '  UCase = "local"',
      '  Debug.Print Who; " "; UCase; " "; Len("x"); " "; Storage; " "; LCase("X"); " "; Other.Name',
      'End Sub',
      'Test "param"',
      'Debug.Print Who'
    ].join('\n')
  }, { globals: { Storage: { Name: 'host storage' }, Other: { Name: 'host other' } } });
  assert.deepEqual(out, ['param local A.Len A.Storage x host other', 'B.Who']);
});

/* ---- Option Explicit --------------------------------------------------- */

test('Option Explicit is enforced at link time, with line and column, across modules and host globals', async function () {
  const e = await compileFailure({
    'A.bas': 'Option Explicit\nPublic Known\nSub S()\n  Dim local\n  local = Known + FromB + Storage.Count + Len("x")\n  Typo = 1\n  x = Undefined1 + 1\nEnd Sub',
    'B.bas': 'Option Explicit\nPublic FromB\nDebug.Print Known; AlsoMissing\nNotAProc 1'
  }, { globals: { Storage: { Count: 1 } } });
  assert.deepEqual(e.errors, [
    { message: 'Variable not defined: Typo', script: 'A.bas', line: 6, column: 3 },
    { message: 'Variable not defined: x', script: 'A.bas', line: 7, column: 3 },
    { message: 'Variable not defined: Undefined1', script: 'A.bas', line: 7, column: 7 },
    { message: 'Variable not defined: AlsoMissing', script: 'B.bas', line: 3, column: 20 },
    { message: 'Sub or Function not defined: NotAProc', script: 'B.bas', line: 4, column: 1 }
  ]);
});

test('Option Explicit: nothing runs when a name is undeclared', async function () {
  const result = await run('Option Explicit\nDebug.Print "should not print"\nDim a\na = b');
  assert.ok(result.error instanceof BasicScript.CompileError);
  assert.deepEqual(result.lines, []);
});

test('Option Explicit is per module', async function () {
  assert.deepEqual(await lines({ 'Strict.bas': 'Option Explicit\nDim a\na = 1', 'Loose.bas': 'b = 2\nDebug.Print b' }), ['2']);
});

test('without Option Explicit an unknown name is a Variant variable; calling an unknown procedure is error 35', async function () {
  assert.deepEqual(await lines([
    'Sub S()',
    '  Debug.Print IsEmpty(fresh); TypeName(fresh)',
    '  fresh = fresh + 5',
    '  Debug.Print fresh',
    'End Sub',
    'S',
    'S',
    'atModule = 7',
    'Sub T()',
    '  Debug.Print atModule',
    '  atModule = atModule + 1',
    'End Sub',
    'T',
    'Debug.Print atModule'
  ].join('\n')), ['TrueEmpty', '5', 'TrueEmpty', '5', '7', '8'], 'a name first used in a procedure is local to it; one used in module-level code belongs to the module');
  let e = await failure('Debug.Print "a"\nNoSuchProc 1, 2');
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.deepEqual([e.number, e.line], [35, 2]);
  assert.match(e.message, /Sub or Function not defined: NoSuchProc/);
  e = await failure('x = NoSuchFunction(1)');
  assert.equal(e.number, 35);
  e = await failure('NoSuchProc');
  assert.equal(e.number, 35);
  e = await failure('Call NoSuchProc()');
  assert.equal(e.number, 35);
});

test('a procedure may be used before the line that defines it, and from a module loaded earlier', async function () {
  assert.deepEqual(await lines({ 'A.bas': 'Debug.Print Later(2); FromB(3)\nFunction Later(n)\n  Later = n * 2\nEnd Function', 'B.bas': 'Function FromB(n)\n  FromB = n * 3\nEnd Function' }), ['49']);
});

/* ---- Options of the Runtime ------------------------------------------- */

test('the Runtime works without any options and without a print function', async function () {
  const runtime = new BasicScript.Runtime();
  runtime.load(BasicScript.compile('Debug.Print "nowhere"\nFunction F()\n  F = 1\nEnd Function'));
  await runtime.run();
  assert.equal(await runtime.call('F'), 1);
  assert.equal(runtime.sliceMs, 12);
  assert.equal(runtime.maxSteps, Infinity);
  assert.equal(runtime.maxCallDepth, 500);
});

test('the engine files are plain scripts that need nothing from Node or the DOM', function () {
  const fs = require('fs');
  const path = require('path');
  const vm = require('vm');
  const { ROOT, FILES } = require('./helpers/basic');
  const sandbox = vm.createContext({});
  FILES.forEach(function (file) {
    const full = path.join(ROOT, 'engine', file);
    vm.runInContext(fs.readFileSync(full, 'utf8'), sandbox, { filename: full });
  });
  const result = vm.runInContext([
    'var out = [];',
    'var rt = new BasicScript.Runtime({ host: { print: function (l) { out.push(l); } }, sliceMs: 100000 });',
    'rt.load(BasicScript.compile("For i = 1 To 3: Debug.Print i * i: Next"));',
    'rt.run();',
    'out.join(",")'
  ].join('\n'), sandbox);
  assert.equal(result, '1,4,9');
});
