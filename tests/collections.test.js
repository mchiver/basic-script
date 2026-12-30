'use strict';

/*
 * Collection and Dictionary (docs/specs/basic-spec-objects.md, section 5), Enum (section 6),
 * labels and GoTo (section 7).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, lines, raises, refused, refusedAll, table } = require('./helpers/basic');

/** Checks a table of [statement, error number], each run after the prelude. */
async function raisesAll(rows, prelude) {
  for (const row of rows) await raises(prelude + '\n' + row[0], row[1]);
}

/* ---- Collection ------------------------------------------------------------ */

test('Collection: Add, Item, Count, Remove, 1-based', async function () {
  const source = [
    'Dim c As New Collection',
    'Debug.Print c.Count; TypeName(c)',
    'c.Add "a" : c.Add "b" : c.Add "c"',
    'Debug.Print c.Count; c.Item(1); c.Item(3); c(2); c.Item(2.4)',
    'c.Remove 2',
    'Debug.Print c.Count; c(1); c(2)',
    'c.Remove 1 : c.Remove 1',
    'Debug.Print c.Count'
  ].join('\n');
  assert.deepEqual(await lines(source), ['0Collection', '3acbb', '2ac', '0']);
});

test('Collection: keys are text and ignore case', async function () {
  const source = [
    'Dim c As New Collection',
    'c.Add 10, "Ten" : c.Add 20, "twenty" : c.Add 30',
    'Debug.Print c("ten"); c.Item("TWENTY"); c("Ten") + c(2); c(3)',
    'c.Remove "TEN"',
    'Debug.Print c.Count; c(1); c("twenty")',
    'c.Add 11, "ten"',
    'Debug.Print c("Ten")'
  ].join('\n');
  assert.deepEqual(await lines(source), ['10203030', '22020', '11']);
});

test('Collection: before and after, by index or key', async function () {
  const source = [
    'Dim c As New Collection, v, s',
    'c.Add "b", "kb"',
    'c.Add "a", , 1',
    'c.Add "d", "kd", , 2',
    'c.Add "c", , "kd"',
    'c.Add "e", , , "kd"',
    'c.Add "z", before:=1',
    'c.Add item:="y", key:="ky", after:=c.Count',
    'For Each v In c : s = s & v : Next',
    'Debug.Print s; c("kb"); c("kd"); c("ky"); c.Count'
  ].join('\n');
  assert.deepEqual(await lines(source), ['zabcdeybdy7']);
});

test('Collection: the errors of the table', async function () {
  const pre = 'Dim c As New Collection\nc.Add "a", "k"\nc.Add "b"';
  await raisesAll([
    ['c.Add "x", "K"', 457],
    ['c.Add "x", , 1, 2', 5],
    ['x = c("nope")', 5],
    ['x = c(0)', 9],
    ['x = c(3)', 9],
    ['x = c.Item(-1)', 9],
    ['c.Remove 3', 9],
    ['c.Remove "nope"', 5],
    ['c.Add "x", , 9', 9],
    ['c.Add "x", , , "nope"', 5],
    ['c.Add "x", 5', 13],
    ['c.Add', 449],
    ['c.Add 1, 2, 3, 4, 5', 450],
    ['c.Add 1, nope:=2', 448],
    ['x = c.Item()', 449],
    ['x = c.Item(1, 2)', 450],
    ['c.Remove', 449],
    ['x = c.Nope', 438],
    ['c.Nope = 1', 438],
    ['c(1) = "z"', 438],
    ['c.Item(1) = "z"', 438],
    ['c.Count = 5', 438],
    ['x = c(Nothing)', 13],
    ['Debug.Print c', 438],
    ['x = c.Count(1)', 450]
  ], pre);
});

test('Collection: items may be any value, including objects, Nothing, arrays and other collections', async function () {
  const source = [
    'Class P',
    '  Public n',
    'End Class',
    'Dim c As New Collection, p As New P, inner As New Collection, a(2), o As Object',
    'p.n = 7 : a(1) = "arr" : inner.Add "deep"',
    'c.Add p : c.Add Nothing : c.Add a : c.Add inner : c.Add Null : c.Add Empty : c.Add #2026-12-14#',
    'a(1) = "changed"',
    'Debug.Print c(1).n; c(1) Is p; c(2) Is Nothing; c(3)(1); c(4)(1); c(4).Count; IsNull(c(5)); IsEmpty(c(6)); c(7)',
    'Set o = c(1)',
    'o.n = 8',
    'Debug.Print p.n; c.Count'
  ].join('\n');
  assert.deepEqual(await lines(source), ['7TrueTruearrdeep1TrueTrue12/14/2026', '87']);
});

test('Collection: For Each gives the items in order, and sees items added while it runs', async function () {
  const source = 'Dim c As New Collection, v, s\nc.Add 1 : c.Add 2 : c.Add 3\nFor Each v In c\n  s = s & v\n  If v = 2 Then c.Add 4\nNext\nDebug.Print s\nFor Each v In New Collection\n  Debug.Print "never"\nNext\nDim d As Collection\nSet d = c\nd.Add 5\nDebug.Print c.Count';
  assert.deepEqual(await lines(source), ['1234', '5']);
});

test('Collection: typed variables, parameters, TypeOf, and passing through a Variant', async function () {
  const source = 'Function Make() As Collection\n  Set Make = New Collection\n  Make.Add "made"\nEnd Function\nSub Fill(c As Collection, ByVal n)\n  c.Add n\nEnd Sub\nDim c As Collection, v\nSet c = Make()\nFill c, 2\nSet v = c\nv.Add 3\nDebug.Print c.Count; v(1); TypeOf v Is Collection; TypeOf c Is Object; c Is v';
  assert.deepEqual(await lines(source), ['3madeTrueTrueTrue']);
  await raises('Dim c As Collection\nc.Add 1', 91);
  await raises('Dim c As Collection\nSet c = New Dictionary', 13);
  await refused('Set c = New Collection(5)', 1, /New Collection takes no arguments/);
});

/* ---- Dictionary ------------------------------------------------------------ */

test('Dictionary: Add, Item, Exists, Remove, RemoveAll, Count', async function () {
  const source = [
    'Dim d As New Dictionary',
    'Debug.Print d.Count; TypeName(d)',
    'd.Add "a", 1 : d.Add "b", 2',
    'd("c") = 3',
    'd.Item("a") = 10',
    'Debug.Print d.Count; d("a"); d.Item("b"); d("c"); d.Exists("a"); d.Exists("A"); d.Exists("z")',
    'd.Remove "b"',
    'Debug.Print d.Count; d.Exists("b")',
    'd.RemoveAll',
    'Debug.Print d.Count'
  ].join('\n');
  assert.deepEqual(await lines(source), ['0Dictionary', '31023TrueFalseFalse', '2False', '0']);
});

test('Dictionary: reading a missing key adds it with Empty', async function () {
  assert.deepEqual(await lines('Dim d As New Dictionary\nDebug.Print IsEmpty(d("x")); d.Count; d.Exists("x")\nd("n") = d("n") + 1 : d("n") = d("n") + 1\nDebug.Print d("n"); d.Count'), ['True1True', '22']);
});

test('Dictionary: keys may be text or numbers; 1 and "1" are different keys', async function () {
  const source = 'Dim d As New Dictionary\nd(1) = "number" : d("1") = "text" : d(1.5) = "fraction" : d(#2026-12-14#) = "date" : d(True) = "true"\nDebug.Print d(1); d("1"); d(1.5); d(#2026-12-14#); d(-1); d.Count; d.Exists(2); d.Exists("1.5")';
  assert.deepEqual(await lines(source), ['numbertextfractiondatetrue5FalseFalse']);
});

test('Dictionary: Keys and Items are 0-based arrays in insertion order; For Each gives the keys', async function () {
  const source = [
    'Option Base 1',
    'Dim d As New Dictionary, k, s, keys, items',
    'd("z") = 1 : d("a") = 2 : d(5) = 3',
    'd("z") = 9',
    'keys = d.Keys : items = d.Items',
    'Debug.Print LBound(keys); UBound(keys); Join(keys, ","); items(0) + items(1) + items(2); d.Keys(2); d.Items(0); d.Keys()(1)',
    'For Each k In d : s = s & k & "=" & d(k) & " " : Next',
    'Debug.Print s',
    'd.Remove "z" : d("z") = 0',
    'Debug.Print Join(d.Keys, ",")'
  ].join('\n');
  assert.deepEqual(await lines(source), ['02z,a,51459a', 'z=9 a=2 5=3 ', 'a,5,z']);
});

test('Dictionary: CompareMode', async function () {
  const source = 'Dim d As New Dictionary\nDebug.Print d.CompareMode\nd.CompareMode = vbTextCompare\nd("Key") = 1\nd("KEY") = d("key") + 1\nDebug.Print d.Count; d("kEy"); d.Exists("KEY"); d.CompareMode; Join(d.Keys, ",")\nDim b As New Dictionary\nb("Key") = 1 : b("KEY") = 2\nDebug.Print b.Count';
  assert.deepEqual(await lines(source), ['0', '12True1Key', '2']);
  await raises('Dim d As New Dictionary\nd("a") = 1\nd.CompareMode = vbTextCompare', 5);
  await raises('Dim d As New Dictionary\nd.CompareMode = 7', 5);
  assert.deepEqual(await lines('Dim d As New Dictionary\nd("a") = 1\nd.RemoveAll\nd.CompareMode = 1\nDebug.Print d.CompareMode'), ['1']);
});

test('Dictionary: objects as items need Set; values of any kind', async function () {
  const source = [
    'Class P',
    '  Public n',
    'End Class',
    'Dim d As New Dictionary, p As New P, a(1)',
    'p.n = 3 : a(0) = "x"',
    'Set d("p") = p',
    'd.Add "again", p',
    'd("arr") = a',
    'd.Add "nothing", Nothing',
    'Set d("self") = d',
    'a(0) = "changed"',
    'Debug.Print d("p").n; d("again") Is p; d("arr")(0); d("nothing") Is Nothing; d("self").Count; IsObject(d("p")); IsObject(d("arr"))'
  ].join('\n');
  assert.deepEqual(await lines(source), ['3Truex True5TrueFalse'.replace(' ', '')]);
  await raises('Dim d As New Dictionary\nd("p") = New Collection', 13);
  await raises('Dim d As New Dictionary\nSet d("p") = 5', 424);
});

test('Dictionary: the errors of the table', async function () {
  const pre = 'Dim d As New Dictionary\nd.Add "a", 1';
  await raisesAll([
    ['d.Add "a", 2', 457],
    ['d.Remove "zz"', 32811],
    ['d.Add "b"', 449],
    ['d.Add', 449],
    ['d.Add 1, 2, 3', 450],
    ['x = d.Exists()', 449],
    ['x = d.Nope', 438],
    ['d.Count = 1', 438],
    ['d.Keys = 1', 438],
    ['x = d(Null)', 13],
    ['x = d("a", "b")', 450],
    ['Debug.Print d', 438]
  ], pre);
  const e = await raises(pre + '\nd.Remove "zz"', 32811);
  assert.equal(e.message, 'Element not found');
  assert.equal((await raises(pre + '\nd.Add "a", 2', 457)).message, 'This key is already associated with an element of this collection');
});

test('Dictionary: named arguments, typed variables, a Dictionary in a class', async function () {
  const source = 'Dim d As Dictionary\nSet d = New Dictionary\nd.Add item:="v", key:="k"\nDebug.Print d("k"); TypeOf d Is Dictionary; TypeOf d Is Collection\nClass Index\n  Private d As New Dictionary\n  Public Sub Count1(word)\n    d(word) = d(word) + 1\n  End Sub\n  Public Function Report()\n    Dim k\n    For Each k In d : Report = Report & k & d(k) : Next\n  End Function\nEnd Class\nDim i As New Index\ni.Count1 "a" : i.Count1 "b" : i.Count1 "a"\nDebug.Print i.Report()';
  assert.deepEqual(await lines(source), ['vTrueFalse', 'a2b1']);
});

test('For Each over an instance of a user class is error 438', async function () {
  await raises('Class C\nEnd Class\nDim c As New C, v\nFor Each v In c\nNext', 438);
});

test('Collection and Dictionary are names of types, and Err is the error object, unless the script defines them', async function () {
  assert.ok(BasicScript.reservedNames.indexOf('Collection') >= 0);
  assert.ok(BasicScript.reservedNames.indexOf('Dictionary') >= 0);
  assert.ok(BasicScript.reservedNames.indexOf('Err') >= 0);
  ['MyBase', 'MustInherit', 'MustOverride', 'Overridable', 'Overrides', 'Protected', 'Class', 'Interface', 'Enum', 'RaiseEvent', 'WithEvents', 'GoTo', 'Resume'].forEach(function (word) {
    assert.ok(BasicScript.reservedNames.indexOf(word) >= 0, word);
    assert.ok(BasicScript.isKeyword(word), word);
  });
  assert.deepEqual(await lines('Class Collection\n  Public Function Count()\n    Count = "mine"\n  End Function\nEnd Class\nDim c As New Collection\nDebug.Print c.Count()'), ['mine']);
  assert.deepEqual(await lines('Dim collection, dictionary\ncollection = 1 : dictionary = 2\nDebug.Print collection + dictionary'), ['3']);
});

/* ---- Enum ------------------------------------------------------------------- */

const COLOUR = 'Enum Colour\n    Red = 1\n    Green\n    Blue = 10\n    Violet\nEnd Enum\n';

test('Enum: members are Long constants, counting on from the previous one', async function () {
  await table([
    ['Red', '1'], ['Green', '2'], ['Blue', '10'], ['Violet', '11'],
    ['Colour.Red', '1'], ['Colour.Violet', '11'], ['colour.green + BLUE', '12'], ['TypeName(Green)', 'Integer']
  ], COLOUR);
  assert.deepEqual(await lines('Enum Size\n  Small\n  Medium\n  Large\nEnd Enum\nDebug.Print Small; Medium; Large'), ['012']);
});

test('Enum: values are constant expressions and may use earlier members, constants and built-ins', async function () {
  const source = 'Const Base1 = 100\nEnum Flags\n  None\n  A = 1\n  B = A * 2\n  C = B * 2\n  All = A Or B Or C\n  Big = Base1 + Len("abc")\n  Next1\n  Half = 2.5\n  Neg = -A\nEnd Enum\nDebug.Print None; A; B; C; All; Big; Next1; Half; Neg';
  assert.deepEqual(await lines(source), ['01247103104' + '2' + '-1']);
});

test('Enum: a value may use a later member, as long as that does not lead back to itself', async function () {
  assert.deepEqual(await lines('Enum E\n  A = C\n  B\n  C = 5\n  D = A + 1\nEnd Enum\nDebug.Print A; B; C; D'), ['5656']);
});

test('Enum: the name is usable as a type and means Long', async function () {
  const source = COLOUR + 'Dim c As Colour, a(2) As Colour\nc = Green\nDebug.Print c; a(0)\nc = 2.6\nDebug.Print c\nc = 99\nDebug.Print c\nFunction Next1(ByVal x As Colour) As Colour\n  Next1 = x + 1\nEnd Function\nDebug.Print Next1(Blue)\nSelect Case c\n  Case Colour.Red : Debug.Print "red"\n  Case 99 : Debug.Print "not a member, still a Long"\nEnd Select\nClass Pen\n  Public Ink As Colour\nEnd Class\nDim p As New Pen\np.Ink = Violet\nDebug.Print p.Ink';
  assert.deepEqual(await lines(source), ['20', '3', '99', '11', 'not a member, still a Long', '11']);
  await raises(COLOUR + 'Dim c As Colour\nc = "red"', 13);
  await raises(COLOUR + 'Dim c As Colour\nc = 3000000000', 6);
});

test('Enum: Public across modules, Private in its own module', async function () {
  assert.deepEqual(await lines({ 'A.bas': 'Public Enum Level\n  Low = 1\n  High\nEnd Enum\nPrivate Enum Hidden\n  Secret = 7\nEnd Enum\nDebug.Print Secret', 'B.bas': 'Dim l As Level\nl = High\nDebug.Print l; Level.Low' }), ['7', '21']);
  await refused({ 'A.bas': 'Private Enum Hidden\n  Secret = 7\nEnd Enum', 'B.bas': 'Option Explicit\nDebug.Print Secret' }, 2, /Variable not defined: Secret/);
  await refused({ 'A.bas': 'Enum E\n  X\nEnd Enum', 'B.bas': 'Enum E\n  Y\nEnd Enum' }, 1, /The public name 'E' is already defined in A\.bas/);
});

test('Enum: the compile errors', async function () {
  await refusedAll([
    [COLOUR + 'Red = 5', 7, /Cannot assign to 'Red': it is a constant/],
    [COLOUR + 'Colour.Red = 5', 7, /./],
    [COLOUR + 'x = Colour.Pink', 7, /The Enum 'Colour' has no member 'Pink'/],
    [COLOUR + 'x = Colour', 7, /'Colour' is an Enum, not a value; use one of its members/],
    [COLOUR + 'Dim Red', 7, /'Red' is already declared in this module/],
    [COLOUR + 'Enum Other\n  Red\nEnd Enum', 8, /'Red' is already declared in this module/],
    [COLOUR + 'Set x = New Colour', 7, /'Colour' is an Enum and cannot be created with New/],
    ['Enum E\n  A = x\nEnd Enum', 2, /Constant expression required/],
    ['Dim x\nEnum E\n  A = x\nEnd Enum', 3, /Constant expression required/],
    ['Enum E\n  A = "text"\nEnd Enum', 2, /Type mismatch in constant expression/],
    ['Enum E\n  A = B\n  B = A\nEnd Enum', 2, /Circular definition of constant/],
    ['Enum E\n  A = C\n  B\n  C\nEnd Enum', 2, /Circular definition of constant 'A'/],
    ['Enum E\n  A\n  B = E.C\n  C\nEnd Enum', 3, /Circular definition of constant 'B'/],
    ['Enum E\n  A = 2147483647\n  B\nEnd Enum', 3, /Overflow: the value of 'B' does not fit a Long/],
    ['Enum E\n  A = 3000000000\nEnd Enum', 2, /Overflow in constant expression/],
    ['Enum E\n  A\n  A\nEnd Enum', 3, /'A' is already declared in this module/],
    ['Enum E\n  A, B\nEnd Enum', 2, /Expected end of statement/],
    ['Enum E\n  Dim x\nEnd Enum', 2, /reserved word/],
    ['Enum E\n  A', 1, /Enum without End Enum/],
    ['Sub S()\n  Enum E\n    A\n  End Enum\nEnd Sub', 2, /An Enum must be declared at module level, outside any procedure/],
    ['Class C\n  Enum E\n    A\n  End Enum\nEnd Class', 2, /An Enum must be declared at module level, outside any class/],
    ['Enum\n  A\nEnd Enum', 1, /Expected an enum name/]
  ]);
});

/* ---- Labels and GoTo ---------------------------------------------------------- */

test('labels and GoTo in module-level code and in procedures', async function () {
  const source = [
    'Dim i',
    'Again:',
    'i = i + 1',
    'If i < 3 Then GoTo Again',
    'Debug.Print i',
    'Function Count(n)',
    '  Dim k',
    'Top: k = k + 1',
    '  If k < n Then GoTo Top',
    '  GoTo Finish',
    '  k = -1',
    'Finish:',
    '  Count = k',
    'End Function',
    'Debug.Print Count(5)',
    'GoTo Skip',
    'Debug.Print "skipped"',
    'Skip: Debug.Print "landed"'
  ].join('\n');
  assert.deepEqual(await lines(source), ['3', '5', 'landed']);
});

test('labels are local to their procedure, ignore case, and may stand inside blocks', async function () {
  const source = [
    'Sub A()',
    '  GoTo done',
    '  Debug.Print "no"',
    'Done:',
    '  Debug.Print "A done"',
    'End Sub',
    'Sub B()',
    '  Dim i',
    '  For i = 1 To 3',
    '    If i = 2 Then GoTo Skip',
    '    Debug.Print "i " & i',
    'Skip:',
    '  Next',
    '  If True Then',
    '    GoTo Out',
    '  End If',
    '  Debug.Print "no"',
    'Out:',
    'Done:',
    '  Debug.Print "B done"',
    'End Sub',
    'A',
    'B'
  ].join('\n');
  assert.deepEqual(await lines(source), ['A done', 'i 1', 'i 3', 'B done']);
});

test('a label inside a class member', async function () {
  assert.deepEqual(await lines('Class C\n  Public Function F(n)\n    If n > 0 Then GoTo Positive\n    F = "not positive"\n    Exit Function\nPositive:\n    F = "positive"\n  End Function\nEnd Class\nDim c As New C\nDebug.Print c.F(1); "/"; c.F(0)'), ['positive/not positive']);
});

test('labels and GoTo: the compile errors', async function () {
  await refusedAll([
    ['Sub S()\nA:\n  x = 1\nA:\nEnd Sub', 4, /The label 'A' is already defined in this procedure/],
    ['A:\nx = 1\na:', 3, /The label 'a' is already defined in this procedure/],
    ['Sub S()\n  GoTo Nowhere\nEnd Sub', 2, /The label 'Nowhere' is not defined in this procedure/],
    ['GoTo Nowhere', 1, /The label 'Nowhere' is not defined in this module-level code/],
    ['Sub S()\nHere:\nEnd Sub\nSub T()\n  GoTo Here\nEnd Sub', 5, /The label 'Here' is not defined in this procedure/],
    ['Here:\nSub T()\n  GoTo Here\nEnd Sub', 3, /The label 'Here' is not defined in this procedure/],
    ['GoTo 10', 1, /Line numbers are not supported yet/],
    ['10 x = 1', 1, /Line numbers are not supported yet/],
    ['GoSub Work', 1, /GoSub is not supported yet/],
    ['Return', 1, /Return \(GoSub\) is not supported yet/],
    ['On x GoTo A, B', 1, /On \.\.\. GoTo \/ GoSub is not supported yet/],
    ['On x GoSub A, B', 1, /On \.\.\. GoTo \/ GoSub is not supported yet/],
    ['GoTo', 1, /Expected a label/],
    ['Class C\nHere:\nEnd Class', 2, /Expected a declaration/]
  ]);
});

test('a name followed by a colon at the start of a line is always a label', async function () {
  assert.deepEqual(await lines('Sub Init()\n  Debug.Print "init"\nEnd Sub\nSub Run1()\n  Debug.Print "run"\nEnd Sub\nInit: Run1\nx = 1 : Init'), ['run', 'init']);
});
