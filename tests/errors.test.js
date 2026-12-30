'use strict';

/*
 * Error handling (docs/specs/basic-spec-objects.md, section 8): On Error GoTo, On Error Resume Next,
 * On Error GoTo 0, Resume in its three forms, the Err object and when it is cleared,
 * Err.Raise and the Error statement, and what cannot be caught.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, raises, refused, refusedAll } = require('./helpers/basic');

test('the example of the specification', async function () {
  const source = [
    'Function ReadNumber(ByVal text As String) As Long',
    '    On Error GoTo Failed',
    '    ReadNumber = CLng(text)',
    '    Exit Function',
    'Failed:',
    '    Debug.Print "Error " & Err.Number & ": " & Err.Description',
    '    ReadNumber = -1',
    'End Function',
    'Debug.Print ReadNumber("12")',
    'Debug.Print ReadNumber("twelve"); Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), ['12', 'Error 13: Type mismatch', '-10']);
});

/* ---- On Error ---------------------------------------------------------------- */

test('On Error takes effect when it runs, and lasts until the procedure ends or another On Error runs', async function () {
  let r = await run('Sub S()\n  Debug.Print 1 / 0\n  On Error Resume Next\nEnd Sub\nS');
  assert.equal(r.error.number, 11);
  r = await run('Sub S(guard)\n  If guard Then On Error Resume Next\n  Debug.Print 1 / 0\n  Debug.Print "guarded"\nEnd Sub\nS True\nS False');
  assert.deepEqual(r.lines, ['guarded']);
  assert.deepEqual([r.error.number, r.error.line], [11, 3]);
  r = await run('Sub S()\n  On Error Resume Next\n  Debug.Print 1 / 0\n  Debug.Print "skipped one"\n  On Error GoTo 0\n  Debug.Print 1 / 0\n  Debug.Print "never"\nEnd Sub\nS');
  assert.deepEqual(r.lines, ['skipped one']);
  assert.deepEqual([r.error.number, r.error.line], [11, 6]);
  r = await run('Sub S()\n  On Error GoTo First\n  On Error GoTo Second\n  Error 5\n  Exit Sub\nFirst:\n  Debug.Print "first"\n  Exit Sub\nSecond:\n  Debug.Print "second"\nEnd Sub\nS');
  assert.deepEqual(r.lines, ['second']);
});

test('error handling belongs to one call of one procedure', async function () {
  /* The handler of a procedure that has returned is gone; a callee does not inherit its caller's On Error for its own statements. */
  let r = await run('Sub Quiet()\n  On Error Resume Next\n  Error 5\nEnd Sub\nQuiet\nDebug.Print "back"\nError 6');
  assert.deepEqual(r.lines, ['back']);
  assert.equal(r.error.number, 6);
  r = await run('Function Depth(n)\n  If n = 1 Then On Error Resume Next\n  If n < 3 Then Depth = Depth(n + 1) : Exit Function\n  Error 9\n  Debug.Print "not reached: the innermost call has no handler"\nEnd Function\nDebug.Print Depth(1); Err.Number');
  assert.deepEqual(r.lines, ['9']);
  assert.equal(r.error, null);
});

test('with Resume Next in force, execution continues with the statement after the one that failed', async function () {
  const source = 'On Error Resume Next\nDim a(2), x\nx = 1\nx = a(5)\nDebug.Print "x is still"; x; " Err"; Err.Number\nx = CInt("z") : Debug.Print "same line"; Err.Number\nDebug.Print "expression stack is clean: "; 1 + 2 * Len("ab")';
  assert.deepEqual(await lines(source), ['x is still1 Err9', 'same line13', 'expression stack is clean: 5']);
});

test('an error in a procedure without handling passes to the caller, where the call is the statement that failed', async function () {
  const source = [
    'Sub Inner()',
    '  Debug.Print "inner start"',
    '  Error 7',
    '  Debug.Print "inner end"',
    'End Sub',
    'Function Middle()',
    '  Inner',
    '  Middle = "middle end"',
    'End Function',
    'Sub Outer()',
    '  Dim v',
    '  On Error Resume Next',
    '  v = "before"',
    '  v = Middle() & "!"',
    '  Debug.Print "v = " & v & ", Err " & Err.Number & " raised at line " & Err.Line',
    'End Sub',
    'Outer'
  ].join('\n');
  assert.deepEqual(await lines(source), ['inner start', 'v = before, Err 7 raised at line 3']);
});

test('On Error GoTo: the handler runs, and an uncaught error carries the stack', async function () {
  const source = 'Sub A()\n  B\nEnd Sub\nSub B()\n  Error 53\nEnd Sub\nSub Main()\n  On Error GoTo Trap\n  A\n  Debug.Print "resumed"\n  Exit Sub\nTrap:\n  Debug.Print "trapped " & Err.Number\n  Resume Next\nEnd Sub\nMain\nA';
  const r = await run(source);
  assert.deepEqual(r.lines, ['trapped 53', 'resumed']);
  assert.deepEqual([r.error.number, r.error.line], [53, 5]);
  assert.deepEqual(r.error.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['B:5', 'A:2', '(module):17']);
});

/* ---- Resume -------------------------------------------------------------------- */

test('Resume runs the failed statement again', async function () {
  const source = 'Function Safe(ByRef tries)\n  Dim d\n  On Error GoTo Fix\n  Safe = 10 / d\n  Exit Function\nFix:\n  tries = tries + 1\n  d = d + 5\n  Resume\nEnd Function\nDim t\nDebug.Print Safe(t); t; Err.Number';
  assert.deepEqual(await lines(source), ['210']);
});

test('Resume runs the failed statement again when it is a call into a procedure that failed', async function () {
  const source = 'Dim attempts\nSub Flaky()\n  attempts = attempts + 1\n  If attempts < 3 Then Err.Raise 1000 + attempts\n  Debug.Print "worked on attempt " & attempts\nEnd Sub\nSub Main()\n  On Error GoTo Again\n  Flaky\n  Exit Sub\nAgain:\n  Debug.Print "failed with " & Err.Number\n  Resume\nEnd Sub\nMain';
  assert.deepEqual(await lines(source), ['failed with 1001', 'failed with 1002', 'worked on attempt 3']);
});

test('Resume Next and Resume label', async function () {
  const source = [
    'Sub Main()',
    '  Dim i',
    '  On Error GoTo Trap',
    '  For i = 1 To 5',
    '    If i = 2 Then Error 5',
    '    If i = 4 Then Error 6',
    '    Debug.Print "i " & i',
    '  Next',
    'Finish:',
    '  Debug.Print "finish, Err " & Err.Number',
    '  Exit Sub',
    'Trap:',
    '  Debug.Print "trap " & Err.Number',
    '  If Err.Number = 5 Then Resume Next',
    '  Resume Finish',
    'End Sub',
    'Main'
  ].join('\n');
  assert.deepEqual(await lines(source), ['i 1', 'trap 5', 'i 2', 'i 3', 'trap 6', 'finish, Err 0']);
});

test('Resume when not handling is error 20', async function () {
  await raises('Resume', 20);
  await raises('Resume Next', 20);
  await raises('Sub S()\n  On Error GoTo H\n  Exit Sub\nH:\n  Resume Next\nEnd Sub\nSub T()\n  Resume Out\nOut:\nEnd Sub\nS\nT', 20);
  /* Falling into the handler without an error is the classic way to meet it. */
  const e = await raises('Sub S()\n  On Error GoTo H\n  x = 1\nH:\n  Resume Next\nEnd Sub\nS', 20);
  assert.equal(e.line, 5);
  assert.equal(e.message, 'Resume without error');
  /* The handler the Resume stands in is not sent this error, so a plain Resume cannot go round for ever. */
  assert.equal((await raises('Sub S()\n  On Error GoTo H\n  x = 1\nH:\n  Resume\nEnd Sub\nS', 20)).line, 5);
  assert.equal((await raises('Sub S()\n  On Error GoTo H\n  x = 1\nH:\n  Resume H\nEnd Sub\nS', 20)).line, 5);
  /* Otherwise it is an error like any other: skipped under Resume Next, and caught by a caller. */
  assert.deepEqual(await lines('On Error Resume Next\nResume\nDebug.Print Err.Number\nResume Next\nDebug.Print Err.Number'), ['20', '20']);
  assert.deepEqual(await lines('Sub S()\n  On Error GoTo H\n  x = 1\nH:\n  Resume\nEnd Sub\nSub Main()\n  On Error GoTo Caught\n  S\n  Exit Sub\nCaught:\n  Debug.Print Err.Number; Err.Line\nEnd Sub\nMain'), ['205']);
});

test('every Resume form inside nested blocks', async function () {
  const source = [
    'Sub Main()',
    '  Dim i, n, log, c As New Collection',
    '  On Error GoTo Trap',
    '  For i = 1 To 3',
    '    If i = 2 Then',
    '      With c',
    '        n = .Item(5)',
    '        log = log & "[after item]"',
    '      End With',
    '    End If',
    '    Select Case i',
    '      Case 3',
    '        Do',
    '          n = n + 1',
    '          If n = 1 Then Error 9',
    '          log = log & (10 / (n - 1))',
    '          Exit Do',
    '        Loop',
    '        log = log & "[after do]"',
    '    End Select',
    '  Next',
    '  Debug.Print log & " n=" & n',
    '  Exit Sub',
    'Trap:',
    '  log = log & "<" & Err.Number & "@" & Err.Line & ">"',
    '  If Err.Number = 11 Then n = 5 : Resume',
    '  Resume Next',
    'End Sub',
    'Main'
  ].join('\n');
  /* Item(5) fails (9) and is skipped; Error 9 is skipped; the division fails (11) and is run again with n = 5. */
  assert.deepEqual(await lines(source), ['<9@7>[after item]<9@15><11@16>2.5[after do] n=5']);
});

test('the next statement after the last statement of a loop body is the Next or Loop', async function () {
  const source = 'On Error Resume Next\nDim i, n\nFor i = 1 To 3\n  n = n + 1\n  Error 5\nNext\nDo\n  n = n + 10\n  Error 5\nLoop Until n > 30\nDo While n < 100\n  n = n + 100\n  Error 5\nLoop\nWhile n < 1000\n  n = n + 1000\n  Error 5\nWend\nFor Each i In Array(1, 2)\n  n = n + 10000\n  Error 5\nNext\nDebug.Print n';
  assert.deepEqual(await lines(source), ['21133']);
});

test('a failed block header continues with the first statement inside the block', async function () {
  const source = [
    'On Error Resume Next',
    'Dim z, nope As Object, i, e',
    'If 1 / z = 1 Then',
    '  Debug.Print "If: the Then part runs"',
    'Else',
    '  Debug.Print "not the Else part"',
    'End If',
    'If False Then',
    '  Debug.Print "no"',
    'ElseIf 1 / z = 1 Then',
    '  Debug.Print "ElseIf: its part runs"',
    'Else',
    '  Debug.Print "not the Else part"',
    'End If',
    'Do While 1 / z',
    '  Debug.Print "Do While: the body runs"',
    '  Exit Do',
    'Loop',
    'Do Until 1 / z',
    '  Debug.Print "Do Until: the body runs"',
    '  Exit Do',
    'Loop',
    'While 1 / z',
    '  Debug.Print "While: the body runs"',
    '  GoTo Out',
    'Wend',
    'Out:',
    'For i = 1 To 1 / z',
    '  Debug.Print "For: the body runs once"',
    'Next',
    'For Each e In nope',
    '  Debug.Print "For Each: the body runs once"',
    'Next',
    'With nope.Child',
    '  Debug.Print "With: the body runs"',
    'End With',
    'Debug.Print "Err " & Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), [
    'If: the Then part runs', 'ElseIf: its part runs', 'Do While: the body runs', 'Do Until: the body runs', 'While: the body runs',
    'For: the body runs once', 'For Each: the body runs once', 'With: the body runs', 'Err 91'
  ]);
});

test('a failed Select Case header continues with the first statement of the first Case, then after End Select', async function () {
  const source = 'On Error Resume Next\nDim z\nSelect Case 1 / z\n  Case 1\n    Debug.Print "first case"\n  Case 2\n    Debug.Print "second case"\n  Case Else\n    Debug.Print "case else"\nEnd Select\nDebug.Print "after"\nSelect Case 1 / z\n  Case Else\n    Debug.Print "only else"\nEnd Select\nSelect Case 1 / z\nEnd Select\nSelect Case 2\n  Case 1 / z\n    Debug.Print "a failed Case test runs its statements"\n  Case 2\n    Debug.Print "not this"\nEnd Select';
  assert.deepEqual(await lines(source), ['first case', 'after', 'only else', 'a failed Case test runs its statements']);
});

test('a single-line If behaves like the block form written on one line', async function () {
  const source = 'On Error Resume Next\nDim z, x\nIf 1 / z Then Debug.Print "failed condition runs the Then part" Else Debug.Print "not the Else part"\nIf True Then x = 1 / z : Debug.Print "the next statement on the line" Else Debug.Print "not the Else part"\nIf False Then x = 1 Else x = 1 / z : Debug.Print "and in the Else part"\nDebug.Print "after"';
  assert.deepEqual(await lines(source), ['failed condition runs the Then part', 'the next statement on the line', 'and in the Else part', 'after']);
});

test('Resume with a handler, for failed headers and loop ends', async function () {
  const source = [
    'Sub Main()',
    '  Dim z, i, n',
    '  On Error GoTo Trap',
    '  If 1 / z = 1 Then',
    '    Debug.Print "Then part"',
    '  End If',
    '  For i = 1 To 2',
    '    n = n + 1',
    '    Error 5',
    '  Next',
    '  Debug.Print "n=" & n & " z=" & z',
    '  Do',
    '    n = n + 10',
    '  Loop While 1 / (25 - n) > 0',
    '  Debug.Print "n=" & n',
    '  Exit Sub',
    'Trap:',
    '  z = z + 1',
    '  Resume Next',
    'End Sub',
    'Main'
  ].join('\n');
  /* The loop condition fails when n is 25; Resume Next then leaves the loop. */
  assert.deepEqual(await lines(source.replace('n = n + 10', 'n = n + 11.5')), ['Then part', 'n=2 z=3', 'n=25']);
});

/* ---- Handling -------------------------------------------------------------------- */

test('while a procedure is handling, a new error in it passes to the caller, whatever On Error has run since', async function () {
  const source = [
    'Sub Worker()',
    '  On Error GoTo Trap',
    '  Error 5',
    '  Exit Sub',
    'Trap:',
    '  Debug.Print "handling " & Err.Number',
    '  On Error Resume Next',
    '  Debug.Print "Err after On Error: " & Err.Number',
    '  Error 6',
    '  Debug.Print "not reached"',
    'End Sub',
    'Sub Main()',
    '  On Error GoTo Trap',
    '  Worker',
    '  Debug.Print "Main goes on"',
    '  Exit Sub',
    'Trap:',
    '  Debug.Print "Main caught " & Err.Number & " from line " & Err.Line',
    '  Resume Next',
    'End Sub',
    'Main'
  ].join('\n');
  assert.deepEqual(await lines(source), ['handling 5', 'Err after On Error: 0', 'Main caught 6 from line 9', 'Main goes on']);
  const r = await run('Sub S()\n  On Error GoTo H\n  Error 5\nH:\n  Error 6\nEnd Sub\nS');
  assert.deepEqual([r.error.number, r.error.line], [6, 5]);
});

test('an On Error inside a handler takes effect once handling has ended', async function () {
  const source = 'Sub S()\n  On Error GoTo H\n  Error 5\n  Debug.Print "resumed"\n  Error 6\n  Debug.Print "skipped by Resume Next mode, Err " & Err.Number\n  Exit Sub\nH:\n  On Error Resume Next\n  Resume Next\nEnd Sub\nS';
  assert.deepEqual(await lines(source), ['resumed', 'skipped by Resume Next mode, Err 6']);
});

test('handling ends only with Resume or by leaving the procedure: a GoTo out of the handler does not end it', async function () {
  const r = await run('Sub S()\n  On Error GoTo H\n  Error 5\nBack:\n  Debug.Print "back in the body"\n  Error 6\n  Exit Sub\nH:\n  GoTo Back\nEnd Sub\nS');
  assert.deepEqual(r.lines, ['back in the body']);
  assert.deepEqual([r.error.number, r.error.line], [6, 6]);
});

test('a handler may call procedures, which may handle errors of their own', async function () {
  const source = 'Function Logged(text)\n  On Error Resume Next\n  Error 99\n  Logged = "[" & text & ", inner Err " & Err.Number & "]"\nEnd Function\nSub S()\n  On Error GoTo H\n  Error 5\n  Exit Sub\nH:\n  Debug.Print Logged("note"); " outer Err "; Err.Number\nEnd Sub\nS';
  /* There is one Err per thread: the helper's own error replaced the one being handled. */
  assert.deepEqual(await lines(source), ['[note, inner Err 99] outer Err 99']);
});

/* ---- Err ------------------------------------------------------------------------- */

test('the Err object: Number is the default member; Description, Source, Line', async function () {
  const source = [
    'On Error Resume Next',
    'Debug.Print Err.Number; Err; "["; Err.Description; "]["; Err.Source; "]"; Err.Line',
    'If Err Then Debug.Print "no error yet"',
    'x = 1 / 0',
    'If Err Then Debug.Print "Err is " & Err',
    'Debug.Print Err.Number; Err.Description; " "; Err.Source; Err.Line; Err = 11; Err + 1',
    'Err = 0',
    'Debug.Print Err.Number; Err.Description',
    'Err.Number = 7 : Err.Description = "mine" : Err.Source = "me"',
    'Debug.Print Err.Number; Err.Description; Err.Source',
    'Err.Clear',
    'Debug.Print Err.Number; "["; Err.Description; Err.Source; "]"; Err.Line'
  ].join('\n');
  assert.deepEqual(await lines(source), ['00[][]0', 'Err is 11', '11Division by zero Test.bas4True12', '0Division by zero', '7mineme', '0[]0']);
});

test('Err with Set, With, and as a value', async function () {
  const source = 'On Error Resume Next\nDim e, n\nError 5\nSet e = Err\nn = Err\nWith Err\n  Debug.Print .Number; .Description\nEnd With\nDebug.Print e.Number; n; TypeName(e); TypeName(n); IsObject(e)\nErr.Clear\nDebug.Print e.Number';
  assert.deepEqual(await lines(source), ['5Invalid procedure call or argument', '55ErrObjectIntegerTrue', '0']);
  await raises('Err.Line = 5', 438);
  await raises('Err.Nope', 438);
  await raises('Err.Clear 1', 450);
  await refused('Err(1) = 2', 1, /Err is an object|Cannot assign/);
});

test('Err.Source and Err.Line say where the error was raised, in whichever procedure and module', async function () {
  const r = await run({
    'Main.bas': 'Sub Main()\n  On Error GoTo H\n  LibWork\n  Exit Sub\nH:\n  Debug.Print Err.Number; " "; Err.Source; Err.Line\n  Resume Next\nEnd Sub\nMain',
    'Lib.bas': 'Sub LibWork()\n\n\n  Deeper\nEnd Sub\nSub Deeper()\n  Error 71\nEnd Sub'
  });
  assert.deepEqual(r.lines, ['71 Lib.bas7']);
});

test('engine errors: Description begins with the standard text and may add detail after a colon', async function () {
  const source = 'On Error Resume Next\nDim o As Object\nSet o = New Collection\nx = 1 / 0 : Debug.Print Err.Description\no.Nope : Debug.Print Err.Description\nx = CInt("a") : Debug.Print Err.Description\nNoSuchProc\nDebug.Print Err.Description';
  assert.deepEqual(await lines(source), ['Division by zero', 'Object doesn\'t support this property or method: Nope', 'Type mismatch', 'Sub or Function not defined: NoSuchProc']);
});

test('Err is cleared by Err.Clear, any Resume, any On Error, and by leaving a procedure that is handling', async function () {
  const source = [
    'Sub ByResume()',
    '  On Error GoTo H',
    '  Error 5',
    '  Debug.Print "after Resume Next: " & Err.Number',
    '  Exit Sub',
    'H:',
    '  Resume Next',
    'End Sub',
    'Sub ByExit()',
    '  On Error GoTo H',
    '  Error 5',
    '  Exit Sub',
    'H:',
    '  Exit Sub',
    'End Sub',
    'Sub ByEnd()',
    '  On Error GoTo H',
    '  Error 5',
    'H:',
    'End Sub',
    'Function ByExitFunction()',
    '  On Error GoTo H',
    '  Error 5',
    'H:',
    '  ByExitFunction = Err.Number',
    '  Exit Function',
    'End Function',
    'On Error Resume Next',
    'Error 5 : Err.Clear : Debug.Print "Err.Clear: " & Err.Number',
    'Error 5 : On Error Resume Next : Debug.Print "On Error Resume Next: " & Err.Number',
    'Error 5 : On Error GoTo 0 : Debug.Print "On Error GoTo 0: " & Err.Number',
    'On Error Resume Next',
    'ByResume',
    'Error 5 : ByExit : Debug.Print "Exit Sub while handling: " & Err.Number',
    'Error 5 : ByEnd : Debug.Print "End Sub while handling: " & Err.Number',
    'Debug.Print "Exit Function while handling: " & ByExitFunction() & " then " & Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), [
    'Err.Clear: 0', 'On Error Resume Next: 0', 'On Error GoTo 0: 0', 'after Resume Next: 0',
    'Exit Sub while handling: 0', 'End Sub while handling: 0', 'Exit Function while handling: 5 then 0'
  ]);
});

test('leaving a procedure that is not handling does not touch Err', async function () {
  const source = [
    'Sub Quiet()',
    '  On Error Resume Next',
    '  Error 11',
    'End Sub',
    'Sub Helper()',
    '  Debug.Print "helper sees " & Err.Number',
    'End Sub',
    'Function Innocent()',
    '  Innocent = 1',
    'End Function',
    'Sub Main()',
    '  On Error GoTo H',
    '  Quiet',
    '  Debug.Print "after Quiet: " & Err.Number',
    '  x = Innocent()',
    '  Debug.Print "a successful call leaves it: " & Err.Number',
    '  Error 13',
    '  Debug.Print "resumed: " & Err.Number',
    '  Exit Sub',
    'H:',
    '  Helper',
    '  Debug.Print "still handling " & Err.Number',
    '  Resume Next',
    'End Sub',
    'Main',
    'Debug.Print "end: " & Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), ['after Quiet: 11', 'a successful call leaves it: 11', 'helper sees 13', 'still handling 13', 'resumed: 0', 'end: 0']);
});

/* ---- Err.Raise and Error ------------------------------------------------------------ */

test('Err.Raise: number, source, description, and their defaults', async function () {
  const source = [
    'On Error Resume Next',
    'Err.Raise 11',
    'Debug.Print Err.Number; Err.Description; " "; Err.Source; Err.Line',
    'Err.Raise 4321',
    'Debug.Print Err.Number; Err.Description',
    'Err.Raise vbObjectError + 7, "MyApp", "It broke"',
    'Debug.Print Err.Number; Err.Description; Err.Source; Err.Line; vbObjectError',
    'Err.Raise 5, , "only a description"',
    'Debug.Print Err.Number; Err.Description; " "; Err.Source',
    'Err.Raise description:="named", number:=77, source:="S"',
    'Debug.Print Err.Number; Err.Description; Err.Source',
    'Err.Raise 2.5',
    'Debug.Print Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), [
    '11Division by zero Test.bas2', '4321Application-defined or object-defined error', '-2147221497It brokeMyApp6-2147221504',
    '5only a description Test.bas', '77namedS', '2'
  ]);
});

test('Err.Raise: the number must be a non-zero Long, else error 5', async function () {
  await raises('Err.Raise 0', 5);
  await raises('Err.Raise 3000000000', 5);
  await raises('Err.Raise -3000000000', 5);
  await raises('Err.Raise', 449);
  await raises('Err.Raise "abc"', 13);
  await raises('Err.Raise 1, 2, 3, 4, 5, 6', 450);
  assert.equal((await raises('Err.Raise -5', -5)).message, 'Application-defined or object-defined error');
  assert.equal((await raises('Err.Raise 65535', 65535)).message, 'Application-defined or object-defined error');
});

test('the Error statement is Err.Raise', async function () {
  const e = await raises('x = 1\nError 9', 9);
  assert.deepEqual([e.message, e.line], ['Subscript out of range', 2]);
  await raises('Error 0', 5);
  assert.deepEqual(await lines('On Error Resume Next\nError 6 + 1\nDebug.Print Err.Number; Err.Description'), ['7Out of memory']);
  /* Error stays usable as a name. */
  assert.deepEqual(await lines('Dim error\nerror = 5\nDebug.Print error + 1\nSub T(error)\n  Debug.Print error\nEnd Sub\nT 9'), ['6', '9']);
});

test('a RuntimeError that leaves the script carries number, message, source and the position of the statement that raised it', async function () {
  const r = await run({ 'Main.bas': 'Sub Fail()\n  Err.Raise vbObjectError + 1, "Billing", "No such customer"\nEnd Sub\n\nFail' });
  const e = r.error;
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.deepEqual([e.number, e.message, e.source, e.script, e.line, e.column], [-2147221503, 'No such customer', 'Billing', 'Main.bas', 2, 3]);
  assert.deepEqual(e.basicStack, [{ procedure: 'Fail', script: 'Main.bas', line: 2 }, { procedure: '(module)', script: 'Main.bas', line: 5 }]);
  assert.equal((await run('Err.Raise 5')).error.source, undefined);
  assert.equal((await run('x = 1 / 0')).error.source, undefined);
});

test('raising the error again from a handler passes it to the caller', async function () {
  const source = 'Sub Inner()\n  On Error GoTo H\n  x = 1 / 0\n  Exit Sub\nH:\n  Debug.Print "inner logs " & Err.Number\n  Err.Raise Err.Number, "Inner", Err.Description & " (seen by Inner)"\nEnd Sub\nSub Outer()\n  On Error GoTo H\n  Inner\n  Exit Sub\nH:\n  Debug.Print Err.Number & " " & Err.Source & ": " & Err.Description & " @" & Err.Line\nEnd Sub\nOuter';
  assert.deepEqual(await lines(source), ['inner logs 11', '11 Inner: Division by zero (seen by Inner) @7']);
});

/* ---- Together with the rest of the language -------------------------------------------- */

test('function results and ByRef arguments survive error handling', async function () {
  const source = [
    'Function Parse(ByVal s, ByRef ok As Boolean) As Long',
    '  On Error GoTo Bad',
    '  ok = True',
    '  Parse = 1',
    '  Parse = CLng(s)',
    '  Exit Function',
    'Bad:',
    '  ok = False',
    '  Resume Next',
    'End Function',
    'Function Half(n)',
    '  Half = "partial"',
    '  Error 5',
    'End Function',
    'Dim ok As Boolean, v',
    'Debug.Print Parse("12", ok); ok; Parse("x", ok); ok',
    'On Error Resume Next',
    'v = "before"',
    'v = Half(1)',
    'Debug.Print v; Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), ['12True1False', 'before5']);
});

test('errors in With blocks, nested calls in expressions, and array elements', async function () {
  const source = [
    'Class Node',
    '  Public Value, Child As Node',
    'End Class',
    'Function Boom(n)',
    '  If n > 1 Then Err.Raise 500 + n',
    '  Boom = n',
    'End Function',
    'Dim a(3), n As New Node, total',
    'On Error Resume Next',
    'With n',
    '  .Value = 1',
    '  .Child.Value = 2',
    '  Debug.Print "in With, Err " & Err.Number & ", Value " & .Value',
    '  Set .Child = New Node',
    '  With .Child',
    '    .Value = Boom(1) + Boom(2) + Boom(3)',
    '    Debug.Print "inner With, Err " & Err.Number & ", Value [" & .Value & "]"',
    '  End With',
    'End With',
    'a(Boom(1)) = Boom(1) * 10 + Boom(5)',
    'total = a(1) + a(Boom(9))',
    'Debug.Print "a(1) [" & a(1) & "] total [" & total & "] Err " & Err.Number'
  ].join('\n');
  assert.deepEqual(await lines(source), ['in With, Err 91, Value 1', 'inner With, Err 502, Value []', 'a(1) [] total [] Err 509']);
});

test('errors in constructors, property procedures and methods are handled in the caller like any call', async function () {
  const source = [
    'Class Strict',
    '  Private mV',
    '  Public Sub New(Optional v = 1)',
    '    If v < 0 Then Err.Raise 5, "Strict.New", "negative"',
    '    mV = v',
    '  End Sub',
    '  Public Property Get Value()',
    '    If mV = 13 Then Err.Raise 1013, "Strict.Value"',
    '    Value = mV',
    '  End Property',
    '  Public Property Let Value(v)',
    '    If v > 100 Then Err.Raise 6',
    '    mV = v',
    '  End Property',
    '  Public Function Safe()',
    '    On Error Resume Next',
    '    Safe = "safe"',
    '    Safe = Value',
    '  End Function',
    'End Class',
    'Dim s As Strict, t As New Strict',
    'On Error Resume Next',
    'Set s = New Strict(-1)',
    'Debug.Print s Is Nothing; Err.Number; Err.Source',
    't.Value = 500',
    'Debug.Print t.Value; Err.Number',
    't.Value = 13',
    'Debug.Print "a failed item skips the whole statement" & t.Value',
    'Debug.Print Err.Number; Err.Source; " "; t.Safe()'
  ].join('\n');
  assert.deepEqual(await lines(source), ['True5Strict.New', '16', '1013Strict.Value safe']);
});

test('On Error in a class member, with Exit Property ending the handling', async function () {
  const source = 'Class C\n  Public Property Get Risky()\n    On Error GoTo H\n    Risky = 1 / 0\n    Exit Property\nH:\n    Risky = "recovered from " & Err.Number\n    Exit Property\n  End Property\nEnd Class\nDim c As New C\nDebug.Print c.Risky; Err.Number';
  assert.deepEqual(await lines(source), ['recovered from 110']);
});

/* ---- What cannot be caught ---------------------------------------------------------------- */

test('a script may raise the number of the step limit itself; that is an ordinary error', async function () {
  assert.deepEqual(await lines('On Error Resume Next\nErr.Raise 1001\nDebug.Print Err.Number; Err.Description'), ['1001Step limit exceeded']);
});

test('the step limit cannot be caught', async function () {
  const r = await run('Sub S()\n  On Error Resume Next\n  Do\n  Loop\nEnd Sub\nOn Error GoTo H\nS\nDebug.Print "never"\nEnd\nH:\nDebug.Print "never either"\nResume Next', { maxSteps: 5000 });
  assert.deepEqual(r.lines, []);
  assert.equal(r.error.number, BasicScript.ERR_STEP_LIMIT);
  assert.deepEqual(r.error.basicStack.map(function (f) { return f.procedure; }), ['S', '(module)']);
});

test('abort cannot be caught', async function () {
  const printed = [];
  const runtime = new BasicScript.Runtime({ host: { print: function (line) { printed.push(line); } }, sliceMs: 2 });
  runtime.load(BasicScript.compile('On Error Resume Next\nDim n\nDo\n  n = n + 1\n  Error 5\nLoop\nDebug.Print "never"'));
  const running = runtime.run();
  setTimeout(function () { runtime.abort(); }, 20);
  await assert.rejects(running, BasicScript.AbortError);
  assert.deepEqual(printed, []);
});

test('error 28 (out of stack space) can be caught in a caller once the stack has unwound', async function () {
  const source = 'Function Deep(n)\n  Deep = Deep(n + 1)\nEnd Function\nSub Try1()\n  On Error GoTo H\n  Debug.Print Deep(1)\n  Exit Sub\nH:\n  Debug.Print "caught " & Err.Number & ": " & Err.Description\n  Resume Next\nEnd Sub\nTry1\nDebug.Print "fine"';
  assert.deepEqual(await lines(source, { maxCallDepth: 50 }), ['caught 28: Out of stack space', 'fine']);
});

/* ---- Compile errors ------------------------------------------------------------------------- */

test('On Error and Resume: the compile errors', async function () {
  await refusedAll([
    ['Sub S()\n  On Error GoTo Nowhere\nEnd Sub', 2, /The label 'Nowhere' is not defined in this procedure/],
    ['Sub S()\n  Resume Nowhere\nEnd Sub', 2, /The label 'Nowhere' is not defined in this procedure/],
    ['Sub S()\nH:\nEnd Sub\nSub T()\n  On Error GoTo H\nEnd Sub', 5, /The label 'H' is not defined in this procedure/],
    ['On Error GoTo 5', 1, /On Error GoTo needs a label or 0/],
    ['On Error GoTo -1', 1, /On Error GoTo needs a label or 0/],
    ['On Error', 1, /Expected GoTo/],
    ['On Error Resume', 1, /Expected Next/],
    ['On Error Resume Label1', 1, /Expected Next/],
    ['On Error GoTo', 1, /Expected a label/],
    ['Resume 5', 1, /Line numbers are not supported yet/],
    ['On Local Error GoTo 0', 1, /On \.\.\. GoTo \/ GoSub is not supported yet/]
  ]);
  /* Resume 0 is Resume. */
  assert.deepEqual(await lines('Dim d\nOn Error GoTo H\nDebug.Print 10 / d\nEnd\nH:\nd = 2\nResume 0'), ['5']);
});
