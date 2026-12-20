'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript } = require('./helpers/basic');

const T = BasicScript.T;

function parse(source) {
  const parsed = BasicScript.parse(source, 'Test.bas');
  assert.deepEqual(parsed.errors, [], 'unexpected syntax errors');
  return parsed.module;
}

/** An expression as a fully parenthesised string, so that precedence and associativity show. */
function show(node) {
  switch (node.kind) {
    case 'Literal':
      if (node.value === null) return 'Nothing';
      if (node.value === undefined) return 'Empty';
      if (node.value === BasicScript.Null) return 'Null';
      if (node.value instanceof BasicScript.DateValue) return '#' + node.value.v + '#';
      return typeof node.value === 'string' ? JSON.stringify(node.value) : String(node.value);
    case 'Paren': return '[' + show(node.value) + ']';
    case 'Unary': return '(' + node.op + ' ' + show(node.operand) + ')';
    case 'Binary': return '(' + show(node.left) + ' ' + node.op + ' ' + show(node.right) + ')';
    case 'Name': return node.name + args(node.args);
    case 'Member': return (node.object ? show(node.object) : '') + '.' + node.name + args(node.args);
    case 'Index': return show(node.object) + args(node.args);
  }
  return '?' + node.kind;
}

function args(list) {
  if (list === null) return '';
  return '{' + list.map(function (a) { return (a.name ? a.name + ':=' : '') + (a.value ? show(a.value) : '_'); }).join(', ') + '}';
}

function expr(source) {
  return show(parse('x = ' + source).body[0].value);
}

function statement(source) {
  return parse(source).body[0];
}

function errors(source) {
  return BasicScript.parse(source, 'Test.bas').errors.map(function (e) { return e.line + ':' + e.column + ' ' + e.message; });
}

test('operator precedence follows the specification', function () {
  assert.equal(expr('-2 ^ 2'), '(- (2 ^ 2))');
  assert.equal(expr('2 ^ -3'), '(2 ^ -3)');
  assert.equal(expr('2 ^ 3 ^ 2'), '((2 ^ 3) ^ 2)');
  assert.equal(expr('-a * b'), '((- a) * b)');
  assert.equal(expr('1 + 2 * 3'), '(1 + (2 * 3))');
  assert.equal(expr('a * b \\ c * d'), '((a * b) \\ (c * d))');
  assert.equal(expr('a \\ b Mod c \\ d'), '((a \\ b) mod (c \\ d))');
  assert.equal(expr('a Mod b + c Mod d'), '((a mod b) + (c mod d))');
  assert.equal(expr('a + b & c - d'), '((a + b) & (c - d))');
  assert.equal(expr('a & b = c & d'), '((a & b) = (c & d))');
  assert.equal(expr('Not a = b'), '(not (a = b))');
  assert.equal(expr('Not a And b'), '((not a) and b)');
  assert.equal(expr('a Or b And c'), '(a or (b and c))');
  assert.equal(expr('a Xor b Or c'), '(a xor (b or c))');
  assert.equal(expr('a Eqv b Xor c'), '(a eqv (b xor c))');
  assert.equal(expr('a Imp b Eqv c'), '(a imp (b eqv c))');
  assert.equal(expr('a < b Like c Is d'), '(((a < b) like c) is d)');
});

test('binary operators associate left to right', function () {
  assert.equal(expr('10 - 2 - 3'), '((10 - 2) - 3)');
  assert.equal(expr('a / b / c'), '((a / b) / c)');
  assert.equal(expr('a = b = c'), '((a = b) = c)');
  assert.equal(expr('a And b And c'), '((a and b) and c)');
});

test('unary operators are accepted wherever an operand is', function () {
  assert.equal(expr('a * -b'), '(a * (- b))');
  assert.equal(expr('a = Not b'), '(a = (not b))');
  assert.equal(expr('a And Not b Or c'), '((a and (not b)) or c)');
  assert.equal(expr('- -a'), '(- (- a))');
  assert.equal(expr('+a'), '(+ a)');
});

test('literals', function () {
  assert.equal(expr('True And False'), '(true and false)');
  assert.equal(expr('Nothing'), 'Nothing');
  assert.equal(expr('Empty'), 'Empty');
  assert.equal(expr('Null'), 'Null');
  assert.equal(expr('"a" & 1.5'), '("a" & 1.5)');
  assert.equal(expr('#12/14/2026#'), '#' + BasicScript.daysFromCivil(2026, 12, 14) + '#');
  assert.equal(expr('-5'), '-5');
});

test('names, members, calls and indexes', function () {
  assert.equal(expr('a'), 'a');
  assert.equal(expr('f()'), 'f{}');
  assert.equal(expr('f(1, b)'), 'f{1, b}');
  assert.equal(expr('f(1, , 3)'), 'f{1, _, 3}');
  assert.equal(expr('f(count:=3, text:="x")'), 'f{count:=3, text:="x"}');
  assert.equal(expr('a.b.c'), 'a.b.c');
  assert.equal(expr('a.b(1).c(2, 3)'), 'a.b{1}.c{2, 3}');
  assert.equal(expr('f(1)(2)'), 'f{1}{2}');
  assert.equal(expr('(a)'), '[a]');
  assert.equal(expr('(a + b) * c'), '([(a + b)] * c)');
  assert.equal(expr('String(3, "x") & Date'), '(String{3, "x"} & Date)');
  assert.equal(expr('obj.End.Next'), 'obj.End.Next', 'a keyword may be a member name');
});

test('assignment statements', function () {
  let s = statement('x = 1');
  assert.deepEqual([s.kind, s.isSet, show(s.target), show(s.value)], ['Assign', false, 'x', '1']);
  s = statement('Let x = 1');
  assert.deepEqual([s.kind, s.isSet], ['Assign', false]);
  s = statement('Set obj.Owner = other');
  assert.deepEqual([s.kind, s.isSet, show(s.target)], ['Assign', true, 'obj.Owner']);
  s = statement('a(1, 2) = 5');
  assert.deepEqual([s.kind, show(s.target)], ['Assign', 'a{1, 2}']);
  s = statement('a(i).b(j) = 5');
  assert.equal(show(s.target), 'a{i}.b{j}');
  s = statement('f(1)(2) = 5');
  assert.equal(show(s.target), 'f{1}{2}');
  s = statement('x = y = z');
  assert.equal(show(s.value), '(y = z)');
});

test('call statements', function () {
  const call = function (source) {
    const s = statement(source);
    assert.equal(s.kind, 'CallStatement');
    return show(s.call);
  };
  assert.equal(call('Foo'), 'Foo');
  assert.equal(call('Foo a, b'), 'Foo{a, b}');
  assert.equal(call('Foo -1'), 'Foo{-1}');
  assert.equal(call('Foo "x" & y'), 'Foo{("x" & y)}');
  assert.equal(call('Call Foo(a, b)'), 'Foo{a, b}');
  assert.equal(call('Call Foo'), 'Foo');
  assert.equal(call('obj.Method a, b'), 'obj.Method{a, b}');
  assert.equal(call('obj.Items(1).Remove'), 'obj.Items{1}.Remove');
  assert.equal(call('Foo count:=3, text:="x"'), 'Foo{count:=3, text:="x"}');
  assert.equal(call('Foo , 2'), 'Foo{_, 2}');
  assert.equal(call('Foo(a, b)'), 'Foo{a, b}');
  assert.equal(call('Foo()'), 'Foo{}');
});

test('in a call statement, parentheses around the first argument belong to the argument', function () {
  const call = function (source) { return show(statement(source).call); };
  assert.equal(call('Foo (a), b'), 'Foo{[a], b}');
  assert.equal(call('Foo(a), b'), 'Foo{[a], b}');
  assert.equal(call('Foo (a)'), 'Foo{[a]}');
  assert.equal(call('Foo(a)'), 'Foo{[a]}');
  assert.equal(call('Foo (a) + 1, b'), 'Foo{([a] + 1), b}');
  assert.equal(call('obj.Method (a), b'), 'obj.Method{[a], b}');
  assert.equal(call('Foo(1).Bar 2'), 'Foo{1}.Bar{2}');
});

test('Dim, Public, Private, Static, Const', function () {
  let s = statement('Dim a, b As Integer, c As String');
  assert.deepEqual(s.vars.map(function (v) { return [v.name, v.type, v.dims]; }),
    [['a', T.VARIANT, null], ['b', T.INTEGER, null], ['c', T.STRING, null]]);
  s = statement('Dim a(5), b(1 To 5, 0 To 2) As Long, c() As String');
  assert.equal(s.vars[0].dims.length, 1);
  assert.equal(s.vars[0].dims[0].lower, null);
  assert.equal(show(s.vars[0].dims[0].upper), '5');
  assert.deepEqual(s.vars[1].dims.map(function (d) { return show(d.lower) + '..' + show(d.upper); }), ['1..5', '0..2']);
  assert.equal(s.vars[1].type, T.LONG);
  assert.deepEqual(s.vars[2].dims, []);
  assert.equal(statement('Public total As Double').scope, 'public');
  assert.equal(statement('Private total As Double').scope, 'private');
  assert.equal(statement('Dim total').scope, 'dim');
  s = statement('Const Pi = 3.14159, Max As Integer = 10');
  assert.deepEqual(s.items.map(function (i) { return [i.name, i.type, show(i.value)]; }), [['Pi', T.VARIANT, '3.14159'], ['Max', T.INTEGER, '10']]);
  assert.equal(statement('Public Const A = 1').scope, 'public');
  const proc = parse('Sub S()\nStatic n As Long\nConst K = 2\nEnd Sub').procs[0];
  assert.deepEqual(proc.body.map(function (b) { return b.kind + ':' + b.scope; }), ['Dim:static', 'Const:local']);
});

test('every declared type is known', function () {
  const s = statement('Dim a As Byte, b As Integer, c As Long, d As Single, e As Double, f As Currency, g As Boolean, h As String, i As Date, j As Object, k As Variant');
  assert.deepEqual(s.vars.map(function (v) { return v.type; }),
    [T.BYTE, T.INTEGER, T.LONG, T.SINGLE, T.DOUBLE, T.CURRENCY, T.BOOLEAN, T.STRING, T.DATE, T.OBJECT, T.VARIANT]);
});

test('If: block form with ElseIf and Else', function () {
  const s = statement('If a Then\nx = 1\nElseIf b Then\nx = 2\nElseIf c Then\nx = 3\nElse\nx = 4\nEnd If');
  assert.equal(s.kind, 'If');
  assert.deepEqual(s.branches.map(function (b) { return show(b.condition) + ':' + b.body.length + '@' + b.line; }), ['a:1@1', 'b:1@3', 'c:1@5']);
  assert.equal(s.otherwise.length, 1);
});

test('If: single-line form', function () {
  let s = statement('If a Then x = 1');
  assert.deepEqual([s.branches.length, s.branches[0].body.length, s.otherwise], [1, 1, null]);
  s = statement('If a Then x = 1: y = 2 Else x = 3: y = 4: z = 5');
  assert.deepEqual([s.branches[0].body.length, s.otherwise.length], [2, 3]);
  s = statement('If a Then If b Then x = 1 Else x = 2');
  assert.equal(s.otherwise, null, 'Else belongs to the inner If');
  assert.equal(s.branches[0].body[0].otherwise.length, 1);
  const m = parse('If a Then Foo 1, 2 Else Bar\ny = 1');
  assert.equal(m.body.length, 2, 'the single-line If ends with its line');
});

test('Select Case', function () {
  const s = statement('Select Case n\nCase 1, 2\nx = 1\nCase 3 To 5\nCase Is >= 6, 0\nCase Else\nx = 9\nEnd Select');
  assert.equal(show(s.value), 'n');
  assert.deepEqual(s.cases.map(function (c) {
    return c.tests.map(function (t) {
      return t.kind === 'value' ? show(t.value) : t.kind === 'range' ? show(t.lower) + '..' + show(t.upper) : 'is' + t.op + show(t.value);
    }).join('|') + ':' + c.body.length;
  }), ['1|2:1', '3..5:0', 'is>=6|0:0']);
  assert.equal(s.otherwise.length, 1);
});

test('For, For Each, Do, While', function () {
  let s = statement('For i = 1 To 10 Step 2\nx = i\nNext i');
  assert.deepEqual([s.kind, s.variable.name, show(s.from), show(s.to), show(s.step), s.body.length, s.endLine], ['For', 'i', '1', '10', '2', 1, 3]);
  s = statement('For i = a To b\nNext');
  assert.equal(s.step, null);
  s = statement('For Each item In list.Items\nNext item');
  assert.deepEqual([s.kind, s.variable.name, show(s.collection)], ['ForEach', 'item', 'list.Items']);
  s = statement('Do While a\nLoop');
  assert.deepEqual([s.kind, s.pre.until, show(s.pre.condition), s.post], ['Do', false, 'a', null]);
  s = statement('Do Until a\nLoop');
  assert.equal(s.pre.until, true);
  s = statement('Do\nLoop While a');
  assert.deepEqual([s.pre, s.post.until], [null, false]);
  s = statement('Do\nLoop Until a');
  assert.equal(s.post.until, true);
  s = statement('Do\nLoop');
  assert.deepEqual([s.pre, s.post], [null, null]);
  s = statement('While a\nx = 1\nWend');
  assert.deepEqual([s.kind, show(s.condition), s.body.length], ['While', 'a', 1]);
  s = statement('For i = 1 To 3: x = i: Next');
  assert.equal(s.body.length, 1);
});

test('Exit, With, End, ReDim, Erase, Debug.Print', function () {
  const proc = parse('Function F()\nExit Function\nExit For\nExit Do\nEnd Function\nSub S()\nExit Sub\nEnd Sub').procs;
  assert.deepEqual(proc[0].body.map(function (s) { return s.what; }), ['function', 'for', 'do']);
  assert.equal(proc[1].body[0].what, 'sub');
  let s = statement('With a.b\n.c = 1\n.d 2\nx = .e\nEnd With');
  assert.deepEqual([s.kind, show(s.object), s.body.length, show(s.body[0].target), show(s.body[1].call), show(s.body[2].value)],
    ['With', 'a.b', 3, '.c', '.d{2}', '.e']);
  assert.equal(statement('End').kind, 'End');
  s = statement('ReDim Preserve a(1 To n), b(5) As Long');
  assert.deepEqual([s.kind, s.preserve, s.vars.length, s.vars[1].type], ['ReDim', true, 2, T.LONG]);
  assert.equal(statement('ReDim a(5)').preserve, false);
  s = statement('Erase a, b');
  assert.deepEqual(s.targets.map(function (t) { return t.name; }), ['a', 'b']);
  s = statement('Debug.Print a; b, c;');
  assert.deepEqual([s.kind, s.items.map(function (i) { return i.tab ? 'TAB' : show(i.value); }), s.open], ['Print', ['a', 'b', 'TAB', 'c'], true]);
  s = statement('Debug.Print');
  assert.deepEqual([s.items.length, s.open], [0, false]);
  s = statement('debug.print x');
  assert.equal(s.kind, 'Print');
});

test('procedures and parameters', function () {
  const m = parse([
    'Sub Plain()',
    'End Sub',
    'Private Function F(a, ByVal b As Long, ByRef c As String, d(), Optional e, Optional ByVal f As Integer = 5) As Double',
    '  F = 1',
    'End Function',
    'Public Sub P(ParamArray xs())',
    'End Sub'
  ].join('\n'));
  assert.deepEqual(m.procs.map(function (p) { return [p.name, p.isFunction, p.isPrivate]; }), [['Plain', false, false], ['F', true, true], ['P', false, false]]);
  const f = m.procs[1];
  assert.equal(f.returnType, T.DOUBLE);
  assert.deepEqual(f.params.map(function (p) {
    return [p.name, p.byRef, p.type, p.isArray, p.optional, p.paramArray, p.defaultValue ? show(p.defaultValue) : null];
  }), [
    ['a', true, T.VARIANT, false, false, false, null],
    ['b', false, T.LONG, false, false, false, null],
    ['c', true, T.STRING, false, false, false, null],
    ['d', true, T.VARIANT, true, false, false, null],
    ['e', true, T.VARIANT, false, true, false, null],
    ['f', false, T.INTEGER, false, true, false, '5']
  ]);
  assert.deepEqual(m.procs[2].params.map(function (p) { return [p.name, p.byRef, p.isArray, p.paramArray]; }), [['xs', false, true, true]]);
  assert.deepEqual([f.line, f.endLine], [3, 5]);
});

test('Option statements', function () {
  assert.deepEqual(parse('').options, { explicit: false, base: 0, compareText: false });
  assert.deepEqual(parse('Option Explicit\nOption Base 1\nOption Compare Text').options, { explicit: true, base: 1, compareText: true });
  assert.deepEqual(parse('Option Compare Binary\nOption Base 0').options, { explicit: false, base: 0, compareText: false });
  assert.deepEqual(errors('Option Base 2'), ['1:13 Option Base must be 0 or 1']);
  assert.deepEqual(errors('Option Strict On'), ['1:1 Unknown option: Option Strict']);
});

test('statements on one line are separated by colons', function () {
  const m = parse('a = 1: b = 2 : c = 3\n:\nd = 4');
  assert.equal(m.body.length, 4);
});

test('module-level statements and procedures may be mixed', function () {
  const m = parse('x = 1\nSub A()\nEnd Sub\ny = 2\nFunction B()\nEnd Function\nA');
  assert.deepEqual([m.body.length, m.procs.length], [3, 2]);
});

/* ---- Features the language does not have ------------------------------ */

const NOT_YET = [
  ['GoSub Helper', 'GoSub is not supported yet', 1],
  ['Sub S()\n  Return\nEnd Sub', 'Return (GoSub) is not supported yet', 2],
  ['On x GoTo First, Second', 'On ... GoTo / GoSub is not supported yet', 1],
  ['On x GoSub First, Second', 'On ... GoTo / GoSub is not supported yet', 1],
  ['Type Point\n  X As Long\n  Y As Long\nEnd Type', 'Type ... End Type is not supported yet', 1],
  ['Private Type Point\n  X As Long\nEnd Type', 'Type ... End Type is not supported yet', 1],
  ['Declare Function GetTickCount Lib "kernel32" () As Long', 'Declare is not supported yet', 1],
  ['Private Declare Sub Sleep Lib "kernel32" (ByVal ms As Long)', 'Declare is not supported yet', 1],
  ['Open "data.txt" For Input As #1', 'Open is not supported yet', 1],
  ['Open path For Output As #n', 'Open is not supported yet', 1],
  ['Close #1', 'Close is not supported yet', 1],
  ['Close', 'Close is not supported yet', 1],
  ['Print #1, "text"', 'Print # is not supported yet', 1],
  ['Write #1, a, b', 'Write # is not supported yet', 1],
  ['Input #1, a', 'Input # is not supported yet', 1],
  ['Line Input #1, s', 'Line Input # is not supported yet', 1],
  ['Get #1, , rec', 'Get # is not supported yet', 1],
  ['Put #1, , rec', 'Put # is not supported yet', 1],
  ['Seek #1, 10', 'Seek is not supported yet', 1],
  ['Lock #1', 'Lock is not supported yet', 1],
  ['Unlock #1', 'Unlock is not supported yet', 1],
  ['10 x = 1', 'Line numbers are not supported yet', 1],
  ['GoTo 100', 'Line numbers are not supported yet', 1],
  ['On Error GoTo 100', 'line numbers and On Error GoTo -1 are not supported', 1],
  ['Resume 10', 'Line numbers are not supported yet', 1],
  ['Stop', 'Stop is not supported yet', 1],
  ['Dim s As String * 10', 'fixed-length string (String * n) is not supported yet', 1],
  ['Static Sub S()\nEnd Sub', 'Static procedures are not supported yet', 1],
  ['Friend Sub S()\nEnd Sub', 'Friend is not supported yet', 1]
];

NOT_YET.forEach(function (entry) {
  test('not supported yet: ' + entry[0].split('\n')[entry[2] - 1].trim(), function () {
    const found = BasicScript.parse(entry[0], 'Test.bas').errors;
    assert.equal(found.length, 1, 'exactly one error expected, got: ' + JSON.stringify(found));
    assert.ok(found[0].message.indexOf(entry[1]) >= 0, 'message was: ' + found[0].message);
    assert.equal(found[0].line, entry[2]);
  });
});

/* What phase 3 refused and phase 4 brought: each of these now parses without an error. */
const PHASE_4 = [
  'Class Foo\n  Public x\nEnd Class',
  'x = 1\nPublic Class Foo\nEnd Class',
  'Class Foo\n  Inherits Bar\nEnd Class',
  'Interface IShape\n  Function Area()\nEnd Interface',
  'Class Foo\n  Implements IShape\nEnd Class',
  'Class Foo\n  Property Get Name() As String\n    Name = "x"\n  End Property\nEnd Class',
  'Class Foo\n  Public Property Let Name(v)\n  End Property\nEnd Class',
  'Class Foo\n  Event Changed(ByVal path As String)\nEnd Class',
  'Class Foo\n  Public Event Changed()\nEnd Class',
  'Class Foo\n  Sub S()\n    RaiseEvent Changed("x")\n  End Sub\nEnd Class',
  'Dim WithEvents btn As Object',
  'Private WithEvents btn As Object',
  'Set c = New Collection',
  'Dim c As New Collection',
  'x = 1\nOn Error GoTo Failed\nFailed:',
  'On Error Resume Next',
  'On Error GoTo 0',
  'Resume Next',
  'Sub S()\n  GoTo Done\nDone:\nEnd Sub',
  'If x Then GoTo Done\nDone:',
  'Enum Colour\n  Red\n  Green\nEnd Enum',
  'x = Me.Name',
  'Me.Name = "x"',
  'If TypeOf x Is Foo Then y = 1',
  'Start:\nx = 1',
  /* and what phase 5 brought: Page and Control blocks (tests/designer.test.js) */
  'Page Home\n  Title = "Notes"\n  Sub btnSave_Click()\n  End Sub\nEnd Page',
  'Control Counter\n  Label lblCount\n  End Label\nEnd Control'
];

PHASE_4.forEach(function (source) {
  test('phase 4 syntax: ' + source.replace(/\n\s*/g, ' : '), function () {
    assert.deepEqual(BasicScript.parse(source, 'Test.bas').errors, []);
  });
});

/* Declarations that belong in a class, met somewhere else: one error each, naming the rule. */
const MISPLACED = [
  ['x = 1\nInherits Bar', 'Inherits is only allowed as the first statement of a class or an interface', 2],
  ['Implements IShape', 'Implements is only allowed at the start of a class', 1],
  ['Property Get Name() As String\n  Name = "x"\nEnd Property', 'Property procedures are only allowed inside a class', 1],
  ['Public Property Let Name(v)\nEnd Property', 'Property procedures are only allowed inside a class', 1],
  ['Event Changed(ByVal path As String)', 'Event is only allowed inside a class or an interface', 1],
  ['Public Event Changed()', 'Event is only allowed inside a class or an interface', 1],
  ['Sub S()\n  Class Foo\n  End Class\nEnd Sub', 'A class must be declared at module level, outside any procedure', 2],
  ['Sub S()\n  Enum Colour\n    Red\n  End Enum\nEnd Sub', 'An Enum must be declared at module level, outside any procedure', 2],
  ['Sub S()\n  Interface IShape\n  End Interface\nEnd Sub', 'An interface must be declared at module level, outside any procedure', 2],
  ['Class Outer\n  Class Inner\n  End Class\nEnd Class', 'Nested classes are not supported', 2],
  ['Sub S()\n  Dim WithEvents btn As Object\nEnd Sub', 'WithEvents is only allowed at module level and for the fields of a class', 2],
  ['Protected x As Long', 'Protected is only allowed inside a class', 1],
  ['Overridable Sub S()\nEnd Sub', 'Overridable is only allowed inside a class', 1]
];

MISPLACED.forEach(function (entry) {
  test('misplaced: ' + entry[0].split('\n')[entry[2] - 1].trim(), function () {
    const found = BasicScript.parse(entry[0], 'Test.bas').errors;
    assert.equal(found.length, 1, 'exactly one error expected, got: ' + JSON.stringify(found));
    assert.ok(found[0].message.indexOf(entry[1]) >= 0, 'message was: ' + found[0].message);
    assert.equal(found[0].line, entry[2]);
  });
});

test('BasicScript.compile reports an unsupported feature as a CompileError naming it', function () {
  assert.throws(function () { BasicScript.compile('x = 1\nType Point\nEnd Type', { name: 'Main.bas' }); }, function (e) {
    assert.ok(e instanceof BasicScript.CompileError);
    assert.equal(e.message, 'Type ... End Type is not supported yet');
    assert.deepEqual([e.script, e.line, e.column], ['Main.bas', 2, 1]);
    return true;
  });
});

test('names that only start a later-phase statement in a certain shape stay usable otherwise', function () {
  parse('Page.Home.Show\nx = Page.Title\nControl = 5\nOpen = 1\nfile.Close\nx = Print + Input');
  parse('Sub Print(x)\nEnd Sub\nPrint 5\nSub Close()\nEnd Sub\nClose\nGet 1, 2\nLock door\nLine = 3\nInput "x"');
});

/* ---- Errors and recovery ---------------------------------------------- */

test('syntax errors name what was found and where', function () {
  assert.deepEqual(errors('x = 1 +'), ['1:8 Expected an expression but found end of line']);
  assert.deepEqual(errors('x = (1 + 2'), ['1:11 Expected \')\' but found end of line']);
  assert.deepEqual(errors('If x = 1\ny = 2\nEnd If'), ['1:9 Expected Then but found end of line', '3:1 End If without If']);
  assert.deepEqual(errors('x = 1 2'), ['1:7 Expected end of statement but found number 2']);
  assert.deepEqual(errors('Dim 5'), ['1:5 Expected a variable name but found number 5']);
  assert.deepEqual(errors('Dim For'), ['1:5 \'For\' is a reserved word and cannot be used as a variable name']);
  assert.deepEqual(errors('For i = 1\nNext'), ['1:10 Expected To but found end of line', '2:1 Next without For']);
  assert.deepEqual(errors('Dim x As Widget'), [], 'a type name that is not built in is resolved when linking: a class, an interface, an enum or a host type');
  assert.deepEqual(errors('Dim x As For'), ['1:10 Expected a type name but found \'For\'']);
  assert.deepEqual(errors('Dim x As Integer = 5'), ['1:18 A variable cannot be given a value where it is declared; assign it on its own line']);
  assert.deepEqual(errors('Exit While'), ['1:6 Expected For, Do, Sub or Function after Exit']);
  assert.deepEqual(errors('Debug.Assert x'), ['1:7 Debug.Assert is not supported; only Debug.Print is']);
  assert.deepEqual(errors('Print "x"'), ['1:1 Print is not supported; use Debug.Print']);
  assert.deepEqual(errors('? x'), ['1:1 \'?\' is not supported; use Debug.Print']);
});

test('one error per bad statement, and parsing resumes at the next line', function () {
  const found = errors('x = 1 +\ny = 2\nz = * 3\nDim 7\nw = 4\nFoo(');
  assert.deepEqual(found.map(function (e) { return e.split(' ')[0]; }), ['1:8', '3:5', '4:5', '6:5']);
  const parsed = BasicScript.parse('x = 1 +\ny = 2\nz = * 3\nw = 4', 'Test.bas');
  assert.deepEqual(parsed.module.body.map(function (s) { return s.target.name; }), ['y', 'w'], 'the good statements are still parsed');
});

test('blocks that are not closed, and closers without a block', function () {
  assert.deepEqual(errors('If a Then\nx = 1'), ['1:1 If without End If']);
  assert.deepEqual(errors('Sub S()\nFor i = 1 To 3\nEnd Sub'), ['2:1 For without Next']);
  assert.deepEqual(errors('Sub S()\nDo\nIf a Then\nLoop\nEnd Sub'), ['3:1 If without End If']);
  assert.deepEqual(errors('Sub S()\nx = 1'), ['1:1 Sub without End Sub']);
  assert.deepEqual(errors('Sub A()\nSub B()\nEnd Sub'), ['1:1 Sub without End Sub']);
  assert.deepEqual(errors('Function F()\nEnd Sub'), ['1:1 Function without End Function', '2:1 End Sub without Sub']);
  assert.deepEqual(errors('Loop'), ['1:1 Loop without Do']);
  assert.deepEqual(errors('Wend'), ['1:1 Wend without While']);
  assert.deepEqual(errors('End With'), ['1:1 End With without With']);
  assert.deepEqual(errors('Else'), ['1:1 Else without If']);
  assert.deepEqual(errors('Select Case x\nCase 1\nx = 2'), ['1:1 Select Case without End Select']);
  assert.deepEqual(errors('Select Case x\ny = 1\nCase 1\nEnd Select'), ['2:1 Expected Case or End Select but found \'y\'']);
  assert.deepEqual(errors('While a\nx = 1'), ['1:1 While without Wend']);
  assert.deepEqual(errors('With a\n.b = 1'), ['1:1 With without End With']);
});

test('declaration mistakes', function () {
  assert.deepEqual(errors('Sub S(Optional a, b)\nEnd Sub'), ['1:19 A parameter after an Optional one must be Optional too']);
  assert.deepEqual(errors('Sub S(a = 5)\nEnd Sub'), ['1:7 Only an Optional parameter can have a default value']);
  assert.deepEqual(errors('Sub S(ParamArray a(), b)\nEnd Sub'), ['1:23 ParamArray must be the last parameter']);
  assert.deepEqual(errors('Sub S(Optional a, ParamArray b())\nEnd Sub'), ['1:30 ParamArray cannot be combined with Optional parameters']);
  assert.deepEqual(errors('Sub S(ParamArray a)\nEnd Sub'), ['1:18 A ParamArray parameter must be declared as a Variant array: ParamArray a()']);
  assert.deepEqual(errors('Sub S() As Long\nEnd Sub'), ['1:12 A Sub cannot have a return type']);
  assert.deepEqual(errors('Sub S()\nPublic x\nEnd Sub'), ['2:1 Public is only allowed at module level']);
  assert.deepEqual(errors('Static n'), ['1:1 Static is only allowed inside a procedure']);
  assert.deepEqual(errors('Sub S()\nOption Explicit\nEnd Sub'), ['2:1 Option statements must come before any procedure, at module level']);
  assert.deepEqual(errors('For i = 1 To 2\nNext j'), ['2:6 Next j does not match For i']);
  assert.deepEqual(errors('For i = 1 To 2\nFor j = 1 To 2\nNext j, i'), ['3:7 Next with several variables is not supported yet', '1:1 For without Next'].sort());
  assert.deepEqual(errors('Do While a\nLoop Until b'), ['2:6 A loop cannot have a condition on both Do and Loop']);
});

test('a broken procedure header does not hide the body or cascade', function () {
  const found = errors('Sub S(a b)\n  x = 1 +\nEnd Sub\ny = 2');
  assert.deepEqual(found.map(function (e) { return e.split(' ')[0]; }), ['1:9', '2:10']);
});
