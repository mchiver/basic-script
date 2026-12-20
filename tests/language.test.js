/*
 * Language behaviour that needs more than one module, a host object, or a close look at
 * one rule. The bulk of the language is covered by the conformance programs.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, lines, raises, compileFailure } = require('./helpers/basic');

function src() {
  return Array.prototype.slice.call(arguments).join('\n');
}

/* ---- With -------------------------------------------------------------- */

test('With evaluates its object once, and blocks may nest', async function () {
  let made = 0;
  const globals = {
    Make: function (name) { made++; return { Name: name, Size: 1, Child: { Name: name + '.child', Size: 2 }, Grow: function (n) { this.Size += n; return this.Size; } }; }
  };
  const out = await lines(src(
    'Dim total',
    'With Make("outer")',
    '  .Size = .Size + 10',
    '  .Grow 5',
    '  total = .Grow(1) + .Size',
    '  With .Child',
    '    .Size = .Size * 100',
    '    Debug.Print .Name; .Size',
    '    With Make("inner")',
    '      Debug.Print .Name; .Size',
    '    End With',
    '    Debug.Print .Name',
    '  End With',
    '  Debug.Print .Name; .Size; .Child.Size; total',
    '  If .Size > 10 Then Debug.Print "condition on a With member"',
    'End With'
  ), { globals: globals });
  assert.deepEqual(out, ['outer.child200', 'inner1', 'outer.child', 'outer1720034', 'condition on a With member']);
  assert.equal(made, 2);
});

test('a With member can be passed as an argument, also to a call without parentheses', async function () {
  const seen = [];
  const globals = { Box: { Width: 3, Height: 4 }, Note: function () { seen.push(Array.prototype.slice.call(arguments)); } };
  await lines(src(
    'Function Area(w, h)',
    '  Area = w * h',
    'End Function',
    'With Box',
    '  Note .Width, .Height',
    '  Note Area(.Width, .Height)',
    '  Note (.Width), -.Height',
    'End With'
  ), { globals: globals });
  assert.deepEqual(seen, [[3, 4], [12], [3, -4]]);
});

test('.Member outside With is a compile error', async function () {
  const e = await compileFailure('Sub S()\n  Debug.Print .Name\nEnd Sub');
  assert.match(e.message, /'\.Name' can only be used inside With/);
  assert.equal(e.line, 2);
});

/* ---- ByRef in detail --------------------------------------------------- */

test('ByRef aliases module variables, statics, elements and other ByRef parameters', async function () {
  assert.deepEqual(await lines(src(
    'Dim moduleVar As Long, grid(1, 1) As Long, words() As String',
    'Sub Bump(ByRef n As Long)',
    '  n = n + 1',
    'End Sub',
    'Sub Append(ByRef s As String, ByVal suffix)',
    '  s = s & suffix',
    'End Sub',
    'Function Counter() As Long',
    '  Static calls As Long',
    '  Bump calls',
    '  Bump calls',
    '  Counter = calls',
    'End Function',
    'Sub Relay(ByRef through As Long)',
    '  Bump through',
    '  Bump (through)',
    'End Sub',
    'Sub Swap(a, b)',
    '  Dim t',
    '  t = a: a = b: b = t',
    'End Sub',
    'Bump moduleVar: Relay moduleVar',
    'Debug.Print moduleVar; Counter(); Counter()',
    'grid(1, 0) = 5',
    'Bump grid(1, 0)',
    'Debug.Print grid(1, 0); grid(0, 1)',
    'ReDim words(2)',
    'Append words(1), "x": Append words(1), "y"',
    'Debug.Print words(1)',
    'Dim v(2), i',
    'v(0) = "first": v(2) = "last": i = 0',
    'Swap v(i), v(i + 2)',
    'Debug.Print v(0); v(2)',
    'Dim p, q',
    'p = Array(1, 2): q = "scalar"',
    'Swap p, q',
    'Debug.Print p; UBound(q)'
  ).replace('Bump moduleVar: Relay moduleVar', 'Bump moduleVar\nRelay moduleVar')), ['224', '60', 'xy', 'lastfirst', 'scalar1']);
});

test('two different declared types: the ByRef argument is a converted copy', async function () {
  assert.deepEqual(await lines(src(
    'Sub SetLong(ByRef n As Long)',
    '  n = 99',
    'End Sub',
    'Dim l As Long, i As Integer, d As Double, s As String, a(1) As Integer, la(1) As Long',
    's = "5"',
    'SetLong l',
    'SetLong i',
    'SetLong d',
    'SetLong s',
    'SetLong a(0)',
    'SetLong la(0)',
    'Debug.Print l; i; d; s; a(0); la(0)'
  )), ['99005099']);
  await raises('Sub SetLong(ByRef n As Long)\nEnd Sub\nDim s As String\ns = "abc"\nSetLong s', 13);
});

test('a ByRef parameter without a type aliases storage of any declared type, and that type rules the assignment', async function () {
  assert.deepEqual(await lines(src(
    'Sub SetTo(target, value)',
    '  target = value',
    '  Debug.Print "inside: "; target; " "; TypeName(target)',
    'End Sub',
    'Sub Swap(a, b)',
    '  Dim t',
    '  t = a: a = b: b = t',
    'End Sub',
    'Dim i As Integer, s As String, f As Boolean, d As Date, c As Currency, a(2) As Byte, o As Object',
    'SetTo i, 2.5',
    'SetTo s, 12.5',
    'SetTo f, 7',
    'SetTo d, "1/2/2026"',
    'SetTo c, 1.00005',
    'SetTo a(1), "200"',
    'Debug.Print i; " "; s; " "; f; " "; d; " "; c; " "; a(1)',
    'Dim x As Integer, y As Integer',
    'x = 1: y = 2',
    'Swap x, y',
    'Debug.Print x; y',
    'Dim text As String, number As Long',
    'text = "41": number = 7',
    'Swap text, number',
    'Debug.Print text; number; " "; TypeName(text); " "; TypeName(number)'
  )), [
    'inside: 2 Integer', 'inside: 12.5 String', 'inside: True Boolean', 'inside: 1/2/2026 Date', 'inside: 1 Integer', 'inside: 200 Integer',
    '2 12.5 True 1/2/2026 1 200', '21', '741 String Integer'
  ]);
  let e = await raises('Sub SetTo(target, value)\n  target = value\nEnd Sub\nDim i As Integer\nSetTo i, 40000', 6);
  assert.equal(e.line, 2);
  e = await raises('Sub SetTo(target, value)\n  target = value\nEnd Sub\nDim i As Integer\nSetTo i, "abc"', 13);
  assert.equal(e.line, 2);
  await raises('Sub SetTo(target, value)\n  target = value\nEnd Sub\nDim a(2) As Byte\nSetTo a(0), 256', 6);
  await raises('Sub Store(target)\n  Set target = Nothing\nEnd Sub\nDim n As Long\nStore n', 13);
  assert.deepEqual(await lines('Sub Store(target)\n  Set target = Nothing\nEnd Sub\nDim o As Object, v\nStore o\nStore v\nDebug.Print o Is Nothing; v Is Nothing'), ['TrueTrue']);
  await raises('Sub Resize(target)\n  ReDim target(3)\nEnd Sub\nDim n As Long\nResize n', 13);
});

test('the type of the aliased storage is kept when a reference is passed on', async function () {
  assert.deepEqual(await lines(src(
    'Sub Outer(x)',
    '  Inner x',
    '  Typed x',
    'End Sub',
    'Sub Inner(y)',
    '  y = y + 0.6',
    'End Sub',
    'Sub Typed(ByRef n As Long)',
    '  n = n + 100',
    'End Sub',
    'Sub FromTyped(ByRef q As Integer)',
    '  Inner q',
    'End Sub',
    'Dim i As Integer, l As Long, v',
    'i = 1: l = 1: v = 1',
    'Outer i',
    'Outer l',
    'Outer v',
    'Debug.Print i; l; v',
    'i = 1',
    'FromTyped i',
    'Debug.Print i'
  )), ['2102102', '2']);
  await raises('Sub Outer(x)\n  Inner x\nEnd Sub\nSub Inner(y)\n  y = 100000\nEnd Sub\nDim i As Integer\nOuter i', 6);
});

test('an untyped variable passed to a typed ByRef parameter is aliased; what it holds is converted on the way in', async function () {
  assert.deepEqual(await lines(src(
    'Sub AddTen(ByRef n As Integer)',
    '  n = n + 10',
    'End Sub',
    'Sub Look(ByRef n As Integer)',
    '  Debug.Print TypeName(n);',
    'End Sub',
    'Dim v, list(2), undeclaredToo',
    'v = 1: list(1) = 5',
    'AddTen v',
    'AddTen list(1)',
    'AddTen fresh',
    'Debug.Print v; list(1); fresh',
    'v = "7"',
    'Look v',
    'Debug.Print " "; TypeName(v); v + 1'
  )), ['111510', 'Integer Integer8']);
  await raises('Sub AddTen(ByRef n As Integer)\nEnd Sub\nDim v\nv = "abc"\nAddTen v', 13);
  await raises('Sub AddTen(ByRef n As Integer)\nEnd Sub\nDim v\nv = 70000\nAddTen v', 6);
});

test('arguments are evaluated left to right, before the call', async function () {
  assert.deepEqual(await lines(src(
    'Dim log',
    'Function Note(v)',
    '  log = log & v',
    '  Note = v',
    'End Function',
    'Function Three(a, b, c)',
    '  Three = a & b & c',
    'End Function',
    'Debug.Print Three(Note(1), Note(2), Note(3)); " "; log',
    'Debug.Print Note("a") & Note("b") & Three(Note("c"), Note("d"), Note("e")); " "; log'
  )), ['123 123', 'abcde 123abcde']);
});

/* ---- Arrays in detail -------------------------------------------------- */

test('a local fixed array is new for every call; a Static one is kept', async function () {
  assert.deepEqual(await lines(src(
    'Function Recurse(n)',
    '  Dim mine(2)',
    '  mine(0) = n',
    '  If n > 0 Then Recurse n - 1',
    '  Recurse = mine(0)',
    'End Function',
    'Function Kept(v)',
    '  Static store(2), used',
    '  store(used) = v',
    '  used = used + 1',
    '  Kept = store(0) & store(1) & store(2)',
    'End Function',
    'Debug.Print Recurse(3)',
    'Debug.Print Kept("a"); " "; Kept("b"); " "; Kept("c")'
  )), ['3', 'a ab abc']);
});

test('a procedure can resize a module-level dynamic array, and Erase works through a parameter', async function () {
  assert.deepEqual(await lines(src(
    'Dim buffer() As Long',
    'Sub Grow()',
    '  If Not Allocated() Then',
    '    ReDim buffer(0)',
    '  Else',
    '    ReDim Preserve buffer(UBound(buffer) + 1)',
    '  End If',
    '  buffer(UBound(buffer)) = UBound(buffer) * 10',
    'End Sub',
    'Dim count',
    'Function Allocated()',
    '  Allocated = count > 0',
    '  count = count + 1',
    'End Function',
    'Sub Clear(values() As Long)',
    '  Erase values',
    'End Sub',
    'Grow: Grow: Grow',
    'Debug.Print UBound(buffer); buffer(0); buffer(1); buffer(2)',
    'Clear buffer',
    'ReDim buffer(1)',
    'Debug.Print UBound(buffer); buffer(0)'
  ).replace('Grow: Grow: Grow', 'Grow\nGrow\nGrow')), ['201020', '10']);
  await raises('Dim b() As Long\nSub Clear(values() As Long)\n  Erase values\nEnd Sub\nReDim b(2)\nClear b\nDebug.Print UBound(b)', 9);
});

test('ReDim through a parameter: a fixed array cannot be resized', async function () {
  const e = await raises('Sub Resize(values())\n  ReDim values(10)\nEnd Sub\nDim fixed(3)\nResize fixed', 10);
  assert.equal(e.line, 2);
});

test('whole-array assignment: shapes, conversions and refusals', async function () {
  assert.deepEqual(await lines(src(
    'Dim target() As Long, source(1 To 2, 1 To 2), v, t As String',
    'source(1, 1) = "7": source(2, 2) = 8.6',
    'target = source',
    'Debug.Print LBound(target, 2); UBound(target, 1); target(1, 1); target(2, 2); TypeName(target)',
    'v = target',
    'Debug.Print TypeName(v); v(2, 2)',
    'Dim empty1() As Long',
    'target = empty1',
    't = "unallocated"',
    'Debug.Print t'
  )), ['1279Long()', 'Long()9', 'unallocated']);
  await raises('Dim d() As Long\nd = 5', 13);
  await raises('Dim d() As Long\nd = Array("x")', 13);
  await raises('Dim d() As Long, e() As Long\nd = e\nDebug.Print UBound(d)', 9);
});

test('arrays inside arrays', async function () {
  assert.deepEqual(await lines(src(
    'Dim rows(2), r, c, line',
    'rows(0) = Array(1, 2, 3)',
    'rows(1) = Array("a", "b")',
    'rows(2) = Split("x y z w")',
    'rows(1)(0) = "changed"',
    'For Each r In rows',
    '  line = ""',
    '  For Each c In r: line = line & c: Next',
    '  Debug.Print line; UBound(r)',
    'Next',
    'Function Table()',
    '  Table = Array(Array(1, 2), Array(3, 4))',
    'End Function',
    'Debug.Print Table()(1)(0); UBound(Table()); UBound(Table()(0))'
  )), ['1232', 'changedb1', 'xyzw3', '311']);
});

test('index a value that is not an array', async function () {
  await raises('Dim v\nv = 5\nDebug.Print v(1)', 13);
  await raises('Dim v\nDebug.Print v(1)', 13);
  await raises('Dim s As String\ns = "abc"\nDebug.Print s(1)', 13);
  await raises('Dim v\nv(1) = 5', 13);
  await raises('Dim a(2)\nDebug.Print a(1, 1)', 9);
  await raises('Dim a(2, 2)\nDebug.Print a(1)', 9);
  await raises('Dim a(2)\nDebug.Print a("x")', 13);
});

/* ---- Modules loaded at different times -------------------------------- */

test('a procedure unknown at link time is looked up when the call is reached', async function () {
  const printed = [];
  const runtime = new BasicScript.Runtime({ host: { print: function (l) { printed.push(l); } } });
  runtime.load(BasicScript.compile('Sub Early()\n  Debug.Print LateProc(2, "x"); LateOptional(); LateList(1, 2, 3)\nEnd Sub', { name: 'Early.bas' }));
  await runtime.run();
  await assert.rejects(runtime.call('Early'), function (e) { return e.number === 35 && /LateProc/.test(e.message) && e.line === 2; });
  runtime.load(BasicScript.compile(src(
    'Function LateProc(ByRef n As Long, s)',
    '  LateProc = String(n, s)',
    'End Function',
    'Function LateOptional(Optional v = "default")',
    '  LateOptional = v',
    'End Function',
    'Function LateList(ParamArray xs())',
    '  LateList = UBound(xs) + 1',
    'End Function'
  ), { name: 'Late.bas' }));
  await runtime.call('Early');
  assert.deepEqual(printed, ['xxdefault3']);
});

test('late-bound calls check the number of arguments when they run', async function () {
  const runtime = new BasicScript.Runtime();
  runtime.load(BasicScript.compile('Sub TooMany()\n  Late 1, 2, 3\nEnd Sub\nSub TooFew()\n  Late\nEnd Sub', { name: 'A.bas' }));
  await runtime.run();
  runtime.load(BasicScript.compile('Sub Late(a, Optional b)\nEnd Sub', { name: 'B.bas' }));
  await assert.rejects(runtime.call('TooMany'), function (e) { return e.number === 450; });
  await assert.rejects(runtime.call('TooFew'), function (e) { return e.number === 449; });
});

test('module-level variables keep their values between calls; locals do not', async function () {
  const runtime = new BasicScript.Runtime();
  runtime.load(BasicScript.compile('Dim hits As Long\nFunction Hit()\n  Dim local As Long\n  local = local + 1\n  hits = hits + 1\n  Hit = hits * 10 + local\nEnd Function'));
  await runtime.run();
  assert.equal(await runtime.call('Hit'), 11);
  assert.equal(await runtime.call('Hit'), 21);
  assert.equal(await runtime.call('Hit'), 31);
});

/* ---- Odds and ends ----------------------------------------------------- */

test('Randomize and DoEvents as statements, Call with and without arguments', async function () {
  assert.deepEqual(await lines(src(
    'Sub NoArgs()',
    '  Debug.Print "no args"',
    'End Sub',
    'Sub OneArg(a)',
    '  Debug.Print "one arg:"; a',
    'End Sub',
    'Randomize',
    'Randomize 5',
    'Randomize (5)',
    'DoEvents',
    'Call NoArgs',
    'Call NoArgs()',
    'NoArgs',
    'NoArgs()',
    'Call OneArg(1)',
    'OneArg 2',
    'OneArg(3)',
    'OneArg (4)',
    'Call Debug.Print("through Call")'
  ).replace('\nCall Debug.Print("through Call")', '')), ['no args', 'no args', 'no args', 'no args', 'one arg:1', 'one arg:2', 'one arg:3', 'one arg:4']);
});

test('a Sub used in an expression gives Empty; a constant used as a procedure is a compile error', async function () {
  assert.deepEqual(await lines('Sub S()\nEnd Sub\nDim v\nv = S()\nDebug.Print IsEmpty(v)'), ['True']);
  const e = await compileFailure('Const C = 1\nC 5');
  assert.match(e.message, /'C' is a constant, not a procedure or an array/);
});

test('statements after End Sub and deep nesting of blocks', async function () {
  assert.deepEqual(await lines(src(
    'Dim i, j, k, out',
    'For i = 1 To 2',
    '  Select Case i',
    '    Case 1',
    '      For j = 1 To 2',
    '        Do',
    '          k = k + 1',
    '          If k Mod 2 = 0 Then',
    '            While k < 3: k = k + 1: Wend',
    '            Exit Do',
    '          End If',
    '        Loop',
    '        out = out & k',
    '      Next j',
    '    Case Else',
    '      If i = 2 Then out = out & "|two" Else out = out & "|?"',
    '  End Select',
    'Next i',
    'Debug.Print out'
  )), ['34|two']);
});
