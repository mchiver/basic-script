'use strict';

/*
 * Events (docs/specs/basic-spec-objects.md, section 4): Event, RaiseEvent, WithEvents variables at
 * module level and as fields, handlers by name, attach and detach, order, ByRef results,
 * errors in handlers, and the warnings for procedures that only look like handlers.
 * Events that host objects raise are in objects-host.test.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { run, lines, raises, refused, refusedAll } = require('./helpers/basic');

const TIMER = [
  'Class Timer1',
  '    Public Event Tick(ByVal count As Long, ByRef cancel As Boolean)',
  '    Public Event Done()',
  '    Public Sub Run(ByVal times As Long)',
  '        Dim i As Long, cancel As Boolean',
  '        For i = 1 To times',
  '            RaiseEvent Tick(i, cancel)',
  '            If cancel Then Exit For',
  '        Next',
  '        RaiseEvent Done',
  '    End Sub',
  'End Class',
  ''
].join('\n');

test('the example of the specification', async function () {
  const source = TIMER + [
    'Dim WithEvents t As Timer1',
    'Sub t_Tick(ByVal count As Long, ByRef cancel As Boolean)',
    '    Debug.Print "tick " & count',
    '    If count = 3 Then cancel = True',
    'End Sub',
    'Set t = New Timer1',
    't.Run 10'
  ].join('\n');
  assert.deepEqual(await lines(source), ['tick 1', 'tick 2', 'tick 3']);
});

test('RaiseEvent with no listeners does nothing; arguments are still evaluated', async function () {
  const source = 'Class C\n  Public Event E(x)\n  Public Sub Fire()\n    RaiseEvent E(Arg())\n    Debug.Print "fired"\n  End Sub\n  Private Function Arg()\n    Debug.Print "arg"\n  End Function\nEnd Class\nDim c As New C\nc.Fire';
  assert.deepEqual(await lines(source), ['arg', 'fired']);
});

test('handlers attach when an object is Set into the variable and detach when it is replaced or set to Nothing', async function () {
  const source = TIMER + [
    'Dim WithEvents t As Timer1',
    'Dim a As New Timer1, b As New Timer1',
    'Sub t_Done()',
    '  Debug.Print "done"',
    'End Sub',
    'a.Run 0 : Debug.Print "nobody listens yet"',
    'Set t = a',
    'a.Run 0 : b.Run 0',
    'Set t = b',
    'a.Run 0 : Debug.Print "a is silent now"',
    'b.Run 0',
    'Set t = Nothing',
    'b.Run 0 : Debug.Print "and so is b"',
    'Set t = b : Set t = b',
    'b.Run 0'
  ].join('\n');
  assert.deepEqual(await lines(source), ['nobody listens yet', 'done', 'a is silent now', 'done', 'and so is b', 'done']);
});

test('several WithEvents variables may hold the same object; handlers run in the order the variables were attached', async function () {
  const source = TIMER + [
    'Dim WithEvents one As Timer1, WithEvents two As Timer1, WithEvents three As Timer1',
    'Sub one_Done()',
    '  Debug.Print "one";',
    'End Sub',
    'Sub two_Done()',
    '  Debug.Print "two";',
    'End Sub',
    'Sub three_Done()',
    '  Debug.Print "three";',
    'End Sub',
    'Dim t As New Timer1',
    'Set two = t : Set one = t : Set three = t',
    't.Run 0 : Debug.Print',
    'Set two = Nothing : Set two = t',
    't.Run 0 : Debug.Print'
  ].join('\n');
  assert.deepEqual(await lines(source), ['twoonethree', 'onethreetwo']);
});

test('ByRef parameters carry a result from handler to handler and back to the code that raised the event', async function () {
  const source = [
    'Class Vote',
    '  Public Event Ask(ByVal question, ByRef yes As Long, ByRef notes)',
    '  Public Function Poll(q)',
    '    Dim yes As Long, notes(2)',
    '    RaiseEvent Ask(q, yes, notes(1))',
    '    Poll = yes & ":" & notes(1)',
    '  End Function',
    'End Class',
    'Dim WithEvents a As Vote, WithEvents b As Vote',
    'Sub a_Ask(ByVal question, ByRef yes As Long, ByRef notes)',
    '  yes = yes + 1 : notes = notes & "a"',
    'End Sub',
    'Sub b_Ask(ByVal q, y As Long, ByVal notes)',
    '  y = y + 10 : notes = "ignored"',
    'End Sub',
    'Set a = New Vote : Set b = a',
    'Debug.Print a.Poll("?")'
  ].join('\n');
  assert.deepEqual(await lines(source), ['11:a']);
});

test('handlers run synchronously inside RaiseEvent, as nested calls', async function () {
  const source = [
    'Class C',
    '  Public Event E(n)',
    '  Public Sub Fire(n)',
    '    Debug.Print "before " & n',
    '    RaiseEvent E(n)',
    '    Debug.Print "after " & n',
    '  End Sub',
    'End Class',
    'Dim WithEvents c As C',
    'Sub c_E(n)',
    '  Debug.Print "handling " & n',
    '  If n < 2 Then c.Fire n + 1',
    'End Sub',
    'Set c = New C',
    'c.Fire 1'
  ].join('\n');
  assert.deepEqual(await lines(source), ['before 1', 'handling 1', 'before 2', 'handling 2', 'after 2', 'after 1']);
});

test('an error a handler does not deal with reaches the code that raised the event; the remaining handlers do not run', async function () {
  const cls = 'Class S\n  Public Event E()\n  Public Sub Fire()\n    RaiseEvent E\n    Debug.Print "after raise"\n  End Sub\n  Public Sub Careful()\n    On Error GoTo Failed\n    RaiseEvent E\n    Debug.Print "after raise"\n    Exit Sub\nFailed:\n    Debug.Print "raiser caught " & Err.Number & " from line " & Err.Line\n    Resume Next\n  End Sub\nEnd Class\n';
  const listeners = 'Dim WithEvents a As S, WithEvents b As S\nSub a_E()\n  Debug.Print "a"\n  Error 77\nEnd Sub\nSub b_E()\n  Debug.Print "b"\nEnd Sub\nSet a = New S\nSet b = a\n';
  const r = await run(cls + listeners + 'a.Fire');
  assert.deepEqual(r.lines, ['a']);
  assert.equal(r.error.number, 77);
  assert.equal(r.error.line, 20);
  assert.deepEqual(r.error.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['a_E:20', 'S.Fire:4', '(module):27']);
  assert.deepEqual(await lines(cls + listeners + 'a.Careful'), ['a', 'raiser caught 77 from line 20', 'after raise']);
  /* A handler that deals with its own error lets the others run. */
  const quiet = 'Dim WithEvents a As S, WithEvents b As S\nSub a_E()\n  On Error Resume Next\n  Error 77\n  Debug.Print "a saw " & Err.Number\nEnd Sub\nSub b_E()\n  Debug.Print "b"\nEnd Sub\nSet a = New S\nSet b = a\n';
  assert.deepEqual(await lines(cls + quiet + 'a.Fire'), ['a saw 77', 'b', 'after raise']);
});

test('WithEvents as a field: the handlers are the methods of that class, and each instance listens for itself', async function () {
  const source = [
    'Class Button',
    '  Public Event Click(ByVal x)',
    '  Public Sub Press(x)',
    '    RaiseEvent Click(x)',
    '  End Sub',
    'End Class',
    'Class Form',
    '  Private WithEvents ok As Button',
    '  Public WithEvents cancel As Button',
    '  Public log',
    '  Public Sub New()',
    '    Set ok = New Button',
    '    Set cancel = New Button',
    '  End Sub',
    '  Public Property Get OkButton() As Button',
    '    Set OkButton = ok',
    '  End Property',
    '  Private Sub ok_Click(ByVal x)',
    '    log = log & "ok" & x & ";"',
    '  End Sub',
    '  Private Sub cancel_Click(ByVal x)',
    '    log = log & "cancel" & x & ";"',
    '  End Sub',
    'End Class',
    'Dim f As New Form, g As New Form, o As Object',
    'f.OkButton.Press 1',
    'f.cancel.Press 2',
    'g.OkButton.Press 3',
    'Set g.cancel = f.cancel',
    'f.cancel.Press 4',
    'Set o = g',
    'Set o.cancel = New Button',
    'f.cancel.Press 5',
    'o.cancel.Press 6',
    'Debug.Print f.log; " | "; g.log'
  ].join('\n');
  assert.deepEqual(await lines(source), ['ok1;cancel2;cancel4;cancel5; | ok3;cancel4;cancel6;']);
});

test('a handler in a class may be overridden, and a derived class may raise the events of its base', async function () {
  const source = [
    'Class Source',
    '  Public Event Ping(n)',
    '  Protected Sub Send(n)',
    '    RaiseEvent Ping(n)',
    '  End Sub',
    'End Class',
    'Class Louder',
    '  Inherits Source',
    '  Public Sub Shout()',
    '    Send 1',
    '    RaiseEvent Ping(2)',
    '  End Sub',
    'End Class',
    'Class Listener',
    '  Public WithEvents src As Source',
    '  Protected Overridable Sub src_Ping(n)',
    '    Debug.Print "base heard " & n',
    '  End Sub',
    'End Class',
    'Class Keen',
    '  Inherits Listener',
    '  Protected Overrides Sub src_Ping(n)',
    '    Debug.Print "keen heard " & n',
    '  End Sub',
    'End Class',
    'Dim l As New Louder, a As New Listener, b As New Keen',
    'Set a.src = l : Set b.src = l',
    'l.Shout'
  ].join('\n');
  assert.deepEqual(await lines(source), ['base heard 1', 'keen heard 1', 'base heard 2', 'keen heard 2']);
});

test('a WithEvents variable may be declared As an interface or As Object', async function () {
  const source = [
    'Interface INotifier',
    '  Event Changed(what)',
    '  Sub Touch()',
    'End Interface',
    'Class File',
    '  Implements INotifier',
    '  Public Event Changed(what)',
    '  Public Sub Touch()',
    '    RaiseEvent Changed("file")',
    '  End Sub',
    'End Class',
    'Dim WithEvents n As INotifier, WithEvents o As Object',
    'Sub n_Changed(what)',
    '  Debug.Print "n: " & what',
    'End Sub',
    'Sub o_Changed(what)',
    '  Debug.Print "o: " & what',
    'End Sub',
    'Set n = New File : Set o = n',
    'n.Touch'
  ].join('\n');
  assert.deepEqual(await lines(source), ['n: file', 'o: file']);
});

test('a handler must take as many parameters as the event: compile error when the type is known, error 450 when raised otherwise', async function () {
  const cls = 'Class S\n  Public Event E(x)\n  Public Sub Fire()\n    RaiseEvent E(1)\n  End Sub\nEnd Class\n';
  await refused(cls + 'Dim WithEvents s As S\nSub s_E()\nEnd Sub', 8, /The handler 's_E' must take 1 parameter, as the event 'E' of 'S' does/);
  await refused(cls + 'Class L\n  Private WithEvents s As S\n  Private Sub s_E(a, b)\n  End Sub\nEnd Class', 9, /The handler 's_E' must take 1 parameter, as the event 'E' of 'S' does/);
  await refused('Interface I\n  Event E(x, y)\nEnd Interface\nDim WithEvents s As I\nSub s_E(x)\nEnd Sub', 5, /The handler 's_E' must take 2 parameters, as the event 'E' of 'I' does/);
  const e = await raises(cls + 'Dim WithEvents o As Object\nSub o_E()\nEnd Sub\nSet o = New S\no.Fire', 450);
  assert.equal(e.line, 4);
});

test('a procedure that only looks like a handler is an ordinary procedure, and produces a warning', async function () {
  const cls = 'Class S\n  Public Event E()\n  Public Sub Fire()\n    RaiseEvent E\n  End Sub\nEnd Class\n';
  let r = await run(cls + 'Dim WithEvents s As S\nSub s_Typo()\n  Debug.Print "called directly"\nEnd Sub\nSet s = New S\ns.Fire\ns_Typo');
  assert.equal(r.error, null);
  assert.deepEqual(r.lines, ['called directly']);
  assert.deepEqual(r.runtime.warnings, [{ message: '\'s_Typo\' looks like an event handler, but \'S\' has no event \'Typo\'; it is an ordinary procedure', script: 'Test.bas', line: 8, column: 5 }]);
  /* The same for a field, for a Collection (which has no events), and at run time for a variable As Object. */
  r = await run(cls + 'Class L\n  Public WithEvents s As S\n  Sub s_Typo()\n  End Sub\nEnd Class');
  assert.deepEqual(r.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['9: \'s_Typo\' looks like an event handler, but \'S\' has no event \'Typo\'; it is an ordinary procedure']);
  r = await run('Dim WithEvents c As Collection\nSub c_Changed()\nEnd Sub');
  assert.deepEqual(r.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['2: \'c_Changed\' looks like an event handler, but a Collection has no events; it is an ordinary procedure']);
  r = await run(cls + 'Dim WithEvents o As Object\nSub o_E()\n  Debug.Print "E"\nEnd Sub\nSub o_Other()\nEnd Sub\nSet o = New S\nSet o = New S\no.Fire');
  assert.equal(r.error, null);
  assert.deepEqual(r.lines, ['E']);
  assert.deepEqual(r.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['11: \'o_Other\' looks like an event handler, but \'S\' has no event \'Other\'; it is an ordinary procedure']);
  /* host.warn hears of each warning as it is found. */
  const heard = [];
  await run(cls + 'Dim WithEvents s As S\nSub s_Typo()\nEnd Sub', { host: { warn: function (w) { heard.push(w.line); } } });
  assert.deepEqual(heard, [8]);
});

test('an object that cannot raise events in a WithEvents variable with handlers is error 459', async function () {
  await raises('Dim WithEvents o As Object\nSub o_Changed()\nEnd Sub\nSet o = New Collection', 459);
  /* Without handler procedures nothing is asked of the object. */
  assert.deepEqual(await lines('Dim WithEvents o As Object\nSet o = New Collection\nDebug.Print TypeName(o)'), ['Collection']);
});

test('a WithEvents variable is otherwise an ordinary object variable', async function () {
  const source = 'Class S\n  Public n\n  Public Event E()\nEnd Class\nDim WithEvents s As S\nDebug.Print s Is Nothing\nSet s = New S\ns.n = 5\nDebug.Print s.n; TypeName(s)\nSub Take(x As S)\n  Debug.Print x.n\nEnd Sub\nTake s';
  assert.deepEqual(await lines(source), ['True', '5S', '5']);
  await raises('Class S\nEnd Class\nClass T\nEnd Class\nDim WithEvents s As S, v\nSet v = New T\nSet s = v', 13);
  await raises('Dim WithEvents s As Object\nSet s = 5', 424);
});

test('events: the compile errors', async function () {
  const cls = 'Class S\n  Public Event E(x)\n  Public Sub Fire()\n    RaiseEvent E(1)\n  End Sub\nEnd Class\n';
  await refusedAll([
    ['Event Changed()', 1, /Event is only allowed inside a class or an interface/],
    ['Sub S()\n  RaiseEvent Changed\nEnd Sub', 2, /RaiseEvent can only be used inside a class/],
    ['RaiseEvent Changed', 1, /RaiseEvent can only be used inside a class/],
    ['Class C\n  Sub S()\n    RaiseEvent Nope(1)\n  End Sub\nEnd Class', 3, /'Nope' is not an event of the class 'C' or of its base classes/],
    ['Class C\n  Public n\n  Sub S()\n    RaiseEvent n\n  End Sub\nEnd Class', 4, /'n' is not an event of the class 'C'/],
    ['Class C\n  Private Event E()\nEnd Class', 2, /Events are always public/],
    ['Class C\n  Dim Event E()\nEnd Class', 2, /Events are always public/],
    ['Class C\n  Event E(Optional x)\nEnd Class', 2, /An event parameter cannot be Optional or a ParamArray/],
    ['Class C\n  Event E()\n  Event E(x)\nEnd Class', 3, /'E' is already declared in this class/],
    ['Class C\n  Event E()\n  Sub E()\n  End Sub\nEnd Class', 3, /'E' is already declared in this class/],
    [cls + 'Dim s As New S\ns.E 1', 8, /'S\.E' is an event: it can be raised with RaiseEvent and handled through a WithEvents variable, nothing else/],
    [cls + 'Dim s As New S\nx = s.E', 8, /'S\.E' is an event/],
    ['Sub S()\n  Dim WithEvents x As Object\nEnd Sub', 2, /WithEvents is only allowed at module level and for the fields of a class/],
    ['Dim WithEvents x(3) As Object', 1, /A WithEvents variable cannot be an array/],
    ['Dim WithEvents x As New Collection', 1, /A WithEvents variable cannot be declared As New/],
    ['Dim WithEvents x As Long', 1, /A WithEvents variable must be declared As a class, an interface, a host type or Object/],
    ['Dim WithEvents x', 1, /A WithEvents variable must be declared As a class, an interface, a host type or Object/],
    ['Enum Colour\n  Red\nEnd Enum\nDim WithEvents x As Colour', 4, /A WithEvents variable must be declared As a class, an interface, a host type or Object/],
    ['Dim WithEvents x As Nope', 1, /Unknown type 'Nope'/]
  ]);
  await raises(cls.replace('RaiseEvent E(1)', 'RaiseEvent E(1, 2)') + 'Dim s As New S\ns.Fire', 450);
  await raises(cls.replace('RaiseEvent E(1)', 'RaiseEvent E') + 'Dim s As New S\ns.Fire', 449);
});

test('late bound, an event is not a member: error 438', async function () {
  await raises('Class S\n  Public Event E()\nEnd Class\nDim o As Object\nSet o = New S\no.E', 438);
});
