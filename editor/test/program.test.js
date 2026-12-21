'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { loadLanguageService, loadModule } = require('./helpers.js');

const { EditorState } = require('@codemirror/state');

const B = loadLanguageService();
const { Program } = loadModule('program');

test('the program knows the files it is given, and forgets them', () => {
  const program = new Program(B);
  program.set('a.bas', 'Sub A()\nEnd Sub\n');
  program.set('b.bas', 'Sub B()\nEnd Sub\n');
  assert.deepStrictEqual(program.names().sort(), ['a.bas', 'b.bas']);
  program.rename('a.bas', 'c.bas');
  assert.deepStrictEqual(program.names().sort(), ['b.bas', 'c.bas']);
  program.remove('b.bas');
  assert.deepStrictEqual(program.names(), ['c.bas']);
});

test('a file alone shows its own mistakes', () => {
  const program = new Program(B);
  program.set('a.bas', 'Sub A()\n  x = (1 +\nEnd Sub\n');
  const list = program.mistakes('a.bas');
  assert.ok(list.length >= 1);
  assert.strictEqual(list[0].line, 2);
});

test('linking shows what one file does not: a name that only another file can lack', () => {
  const program = new Program(B);
  program.set('a.bas', 'Class A\n  Inherits Nope\nEnd Class\n');
  program.set('b.bas', 'Sub Main()\nEnd Sub\n');
  assert.deepStrictEqual(program.mistakes('a.bas'), []);
  const errors = program.check();
  assert.strictEqual(errors.length, 1);
  const list = program.mistakes('a.bas');
  assert.strictEqual(list.length, 1);
  assert.match(list[0].message, /Nope/);
  assert.deepStrictEqual(program.mistakes('b.bas'), []);
});

test('what linking found is dropped when the text changes', () => {
  const program = new Program(B);
  program.set('a.bas', 'Class A\n  Inherits Nope\nEnd Class\n');
  program.check();
  program.set('a.bas', 'Class A\nEnd Class\n');
  assert.deepStrictEqual(program.mistakes('a.bas'), []);
});

test('a name from another file is completed and its declaration found', () => {
  const program = new Program(B);
  program.set('a.bas', 'Public Function CircleArea(r As Double) As Double\nEnd Function\n');
  const text = 'Sub Main()\n  Debug.Print Circ\nEnd Sub\n';
  program.set('b.bas', text);
  const at = text.indexOf('Circ') + 4;
  const found = program.project.complete('b.bas', at);
  assert.ok(found.items.some((i) => i.label === 'CircleArea'));
  const use = 'Sub Main()\n  Debug.Print CircleArea(1)\nEnd Sub\n';
  program.set('b.bas', use);
  const definition = program.project.definition('b.bas', use.indexOf('CircleArea') + 2);
  assert.strictEqual(definition.file, 'a.bas');
  assert.strictEqual(definition.line, 1);
});

test('formatting lays out indents and capitals', () => {
  const program = new Program(B);
  const text = 'sub main()\ndim x as long\nif x = 1 then\nx = 2\nend if\nend sub\n';
  program.set('a.bas', text);
  const changes = B.writing.format(program.project, 'a.bas', 1, 6, { capitals: true, trailing: true, spacing: false });
  // The changes are all in terms of the text before; CodeMirror, which the editor gives them to, knows how to apply them.
  const result = EditorState.create({ doc: text }).update({ changes }).state.doc.toString();
  assert.strictEqual(result, 'Sub main()\n    Dim x As Long\n    If x = 1 Then\n        x = 2\n    End If\nEnd Sub\n');
});

test('every built-in function the editor describes is one the engine has', () => {
  const missing = [];
  const known = new Set(B.reservedNames.map((n) => n.toLowerCase()));
  B.help.functions.forEach((f, key) => { if (!known.has(key)) missing.push(f.name); });
  assert.deepStrictEqual(missing, []);
});
