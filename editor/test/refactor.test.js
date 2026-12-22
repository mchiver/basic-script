'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { loadLanguageService } = require('./helpers.js');

const B = loadLanguageService();

/** A project of the files, with "|" in one of them marking where the cursor is. */
function project(files) {
  const p = new B.Project(null);
  let at = null;
  Object.keys(files).forEach((name) => {
    const cut = files[name].indexOf('|');
    if (cut >= 0) at = [name, cut];
    p.set(name, files[name].replace('|', ''));
  });
  return { p, at };
}

/** The files after a rename, or the message that refused it. The result must still link. */
function renamed(files, to) {
  const { p, at } = project(files);
  const result = p.rename(at[0], at[1], to);
  if (result.error) return result.error;
  const out = {};
  p.names().forEach((name) => {
    out[name] = result.edits.filter((e) => e.file === name).reverse().reduce((text, e) => text.slice(0, e.from) + e.insert + text.slice(e.to), p.text(name));
  });
  const runtime = new B.Runtime({});
  Object.keys(out).forEach((name) => runtime.load(B.compile(out[name], { name })));
  runtime.link();
  return out;
}

test('a procedure is renamed in every file, and its own result with it', () => {
  const out = renamed({
    'a.bas': 'Public Function |Area(r As Double) As Double\n  Area = r * r\nEnd Function\n',
    'b.bas': 'Sub Main()\n  Debug.Print area(2) & "Area"   \' Area\nEnd Sub\n'
  }, 'Square');
  assert.strictEqual(out['a.bas'], 'Public Function Square(r As Double) As Double\n  Square = r * r\nEnd Function\n');
  assert.strictEqual(out['b.bas'], 'Sub Main()\n  Debug.Print Square(2) & "Area"   \' Area\nEnd Sub\n');
});

test('a local name stays in its procedure', () => {
  const out = renamed({ 'a.bas': 'Dim x As Long\nSub A()\n  Dim |x As Long\n  x = 1\nEnd Sub\nSub B()\n  x = 2\nEnd Sub\n' }, 'y');
  assert.strictEqual(out['a.bas'], 'Dim x As Long\nSub A()\n  Dim y As Long\n  y = 1\nEnd Sub\nSub B()\n  x = 2\nEnd Sub\n');
});

// The engine takes named arguments only in calls within the same file.
test('a parameter takes named arguments with it', () => {
  const out = renamed({ 'a.bas': 'Sub Announce(|text As String)\n  Debug.Print text\nEnd Sub\nSub Main()\n  Announce text:="a"\n  Call Announce(text:="b")\nEnd Sub\n' }, 'what');
  assert.match(out['a.bas'], /Sub Announce\(what As String\)\n  Debug.Print what[^]*Announce what:="a"\n  Call Announce\(what:="b"\)/);
});

test('a class is renamed where it is named as a type', () => {
  const out = renamed({
    'a.bas': 'Class |Account\nEnd Class\n',
    'b.bas': 'Sub Main()\n  Dim a As Account\n  Set a = New Account\nEnd Sub\n'
  }, 'Ledger');
  assert.strictEqual(out['b.bas'], 'Sub Main()\n  Dim a As Ledger\n  Set a = New Ledger\nEnd Sub\n');
});

test('a member of an interface is renamed with what implements it', () => {
  const out = renamed({
    'a.bas': 'Interface IShape\n  Function Area() As Double\nEnd Interface\nClass Box\n  Implements IShape\n  Public Function Area() As Double\n    Area = 1\n  End Function\nEnd Class\n',
    'b.bas': 'Sub Main()\n  Dim s As IShape\n  Set s = New Box\n  Debug.Print s.|Area()\nEnd Sub\n'
  }, 'Size');
  assert.match(out['a.bas'], /Function Size\(\) As Double\nEnd Interface/);
  assert.match(out['a.bas'], /Public Function Size\(\) As Double\n    Size = 1/);
  assert.match(out['b.bas'], /s\.Size\(\)/);
});

test('the handlers of an event follow the object and the event', () => {
  const source = 'Class Clock\n  Event Tick()\nEnd Class\nClass Watcher\n  Private WithEvents c As Clock\n  Private Sub c_Tick()\n  End Sub\nEnd Class\n';
  assert.match(renamed({ 'a.bas': source.replace('WithEvents c', 'WithEvents |c') }, 'clock1')['a.bas'], /WithEvents clock1 As Clock\n  Private Sub clock1_Tick/);
  assert.match(renamed({ 'a.bas': source.replace('Event Tick', 'Event |Tick') }, 'Beat')['a.bas'], /Event Beat\(\)[^]*Sub c_Beat\(\)/);
});

test('both halves of a property are renamed', () => {
  const out = renamed({ 'a.bas': 'Class A\n  Private m As Long\n  Public Property Get |Size() As Long\n    Size = m\n  End Property\n  Public Property Let Size(v As Long)\n    m = v\n  End Property\nEnd Class\n' }, 'Count');
  assert.match(out['a.bas'], /Get Count\(\) As Long\n    Count = m[^]*Let Count\(v As Long\)/);
});

test('a rename that would change what the program means is refused', () => {
  assert.match(renamed({ 'a.bas': 'Dim total As Long\nSub A()\n  Dim |x As Long\n  x = total\nEnd Sub\n' }, 'total'), /already means something else/);
  assert.match(renamed({ 'a.bas': 'Class A\n  Public |x As Long\n  Public y As Long\nEnd Class\n' }, 'y'), /already has a member/);
  assert.match(renamed({ 'a.bas': 'Sub |A()\nEnd Sub\n' }, 'End'), /cannot be used/);
  assert.match(renamed({ 'a.bas': 'Sub |A()\nEnd Sub\n' }, 'Len'), /cannot be used/);
  assert.match(renamed({ 'a.bas': 'Sub A()\n  |Debug.Print 1\nEnd Sub\n' }, 'x'), /not declared in the program/);
});

test('a member written after an unknown type is not renamed, and is listed as unsure', () => {
  const files = { 'a.bas': 'Class A\n  Public |Size As Long\nEnd Class\nSub Main()\n  Dim o As Object\n  Set o = New A\n  Debug.Print o.Size\nEnd Sub\n' };
  assert.match(renamed(files, 'Count'), /type is not known.*line 7/);
  const { p, at } = project(files);
  const found = p.references(at[0], at[1]);
  assert.strictEqual(found.uses.length, 1);
  assert.deepStrictEqual(found.unsure.map((u) => u.line), [7]);
});
