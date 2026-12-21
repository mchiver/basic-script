'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { loadLanguageService, loadModule } = require('./helpers.js');

const B = loadLanguageService();
const { Program } = loadModule('program');
const { normalize } = loadModule('host-api');

const FILE = JSON.stringify({
  globals: [{ name: 'Plan', type: 'PlanInfo', description: 'The plan being edited.' }],
  types: [{
    name: 'PlanInfo', description: 'A plan.', members: [
      { name: 'Title', type: 'String', readOnly: true, description: 'The title.' },
      { name: 'Threads', type: 'Long' },
      { name: 'Rename', kind: 'method', params: ['title As String', 'Optional force As Boolean'], returns: 'Boolean', description: 'Gives another title.' }
    ]
  }]
}, null, 2);

function programWith(source) {
  const program = new Program(B);
  const result = normalize(FILE);
  assert.deepStrictEqual(result.problems, []);
  program.setWorld(result.world);
  program.set('a.bas', source);
  return program;
}

test('a good file gives the world the language service takes', () => {
  const { world, problems } = normalize(FILE);
  assert.deepStrictEqual(problems, []);
  assert.strictEqual(world.globals[0].name, 'Plan');
  const rename = world.types[0].members[2];
  assert.strictEqual(rename.kind, 'method');
  assert.strictEqual(rename.type, 'Boolean');
  assert.deepStrictEqual(rename.params.map((p) => [p.name, p.type, p.optional]), [['title', 'String', false], ['force', 'Boolean', true]]);
});

test('a name after the dot is completed from the host\'s type, with its help', () => {
  const text = 'Sub Main()\n  Plan.\nEnd Sub\n';
  const program = programWith(text);
  const found = program.project.complete('a.bas', text.indexOf('Plan.') + 5);
  assert.deepStrictEqual(found.items.map((i) => i.label).sort(), ['Rename', 'Threads', 'Title']);
});

test('hover and the call being written know the host\'s members', () => {
  const text = 'Sub Main()\n  Dim ok As Boolean\n  ok = Plan.Rename("x", True)\nEnd Sub\n';
  const program = programWith(text);
  const hover = program.project.hover('a.bas', text.indexOf('Rename') + 2);
  assert.match(hover.title, /Rename\(title As String, Optional force As Boolean\) As Boolean/);
  assert.strictEqual(hover.description, 'Gives another title.');
  const call = program.project.signature('a.bas', text.indexOf('"x"') + 1);
  assert.strictEqual(call.name, 'Rename');
  assert.strictEqual(call.active, 0);
});

test('a member that does not exist is a mistake, and a global is not an undefined variable', () => {
  const text = 'Option Explicit\nSub Main()\n  Debug.Print Plan.Titel\nEnd Sub\n';
  const program = programWith(text);
  assert.deepStrictEqual(program.check(), []);
  const mistakes = program.mistakes('a.bas');
  assert.strictEqual(mistakes.length, 1);
  assert.match(mistakes[0].message, /PlanInfo has no member "Titel"/);
  const without = new Program(B);
  without.set('a.bas', text);
  assert.ok(without.check().some((e) => /Plan/.test(e.message)), 'without the file, Plan is not known');
});

test('mistakes in the file are told with a line', () => {
  const bad = normalize('{\n  "globals": [ { "name": "Plan", "type": "Nope" }, { "name": "Plan" }, { "name": "Dim" } ],\n  "types": [ { "name": "A", "members": [ { "name": "X", "kind": "field" }, { "name": "x" } ] } ]\n}');
  const messages = bad.problems.map((p) => p.message);
  assert.ok(messages.some((m) => /Nope.*not listed/.test(m)));
  assert.ok(messages.some((m) => /Plan is listed twice/.test(m)));
  assert.ok(messages.some((m) => /Dim is a word of the language/.test(m)));
  assert.ok(messages.some((m) => /kind must be one of/.test(m)));
  assert.ok(messages.some((m) => /x is listed twice/i.test(m)));
  assert.ok(bad.problems.every((p) => p.line >= 1 && p.line <= 4));
  const broken = normalize('{ "globals": [ ');
  assert.strictEqual(broken.problems.length, 1);
  assert.match(broken.problems[0].message, /^Not valid JSON/);
  assert.deepStrictEqual(broken.world.globals, []);
});

test('a type that says it is open has no unknown members', () => {
  const open = JSON.parse(FILE);
  open.types[0].open = true;
  const program = new Program(B);
  program.setWorld(normalize(JSON.stringify(open)).world);
  program.set('a.bas', 'Sub Main()\n  Debug.Print Plan.Anything\nEnd Sub\n');
  assert.deepStrictEqual(program.mistakes('a.bas'), []);
});
