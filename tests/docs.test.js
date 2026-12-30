'use strict';

/*
 * Proves the examples of docs/reference/language.md that need only the engine. The document and this
 * test cannot drift apart: the programs, their expected output, the example tables and the
 * error table are all read from the document (tests/helpers/docs.js describes the conventions).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const docs = require('./helpers/docs');
const { BasicScript, runProgram, evaluate, errorText, refusal } = require('./helpers/docs-run');

const text = docs.read();

test('docs/reference/language.md: every code block follows one of the conventions', function () {
  assert.deepEqual(docs.strays(text).map(function (b) { return 'line ' + b.line + ': ' + b.info; }), []);
});

const programs = docs.examples('run', text);

test('docs/reference/language.md has runnable examples', function () {
  assert.ok(programs.length >= 40, 'only ' + programs.length + ' runnable examples found');
});

programs.forEach(function (example) {
  test('docs/reference/language.md, line ' + example.line + ': the example prints what the document says', async function () {
    assert.equal(await runProgram(example.files, example.order), example.expected);
  });
});

test('docs/reference/language.md: a runnable example that changes no longer matches its stated output', async function () {
  const example = programs.find(function (p) { return p.order.length === 1 && /Debug\.Print/.test(p.files[p.order[0]]); });
  const changed = example.files[example.order[0]] + '\nDebug.Print "one more line"\n';
  assert.notEqual(await runProgram({ 'Example.bas': changed }), example.expected);
});

test('docs/reference/language.md: the fragments are accepted by the compiler', function () {
  const refused = [];
  docs.fragments(text).forEach(function (block) {
    const errors = refusal(block.body);
    if (errors) refused.push('line ' + block.line + ' (+' + errors[0] + ')');
  });
  assert.deepEqual(refused, []);
});

const rows = docs.tableExamples(text);

test('docs/reference/language.md: every row of the example tables gives the stated result', async function () {
  assert.ok(rows.length >= 100, 'only ' + rows.length + ' table examples found');
  const wrong = [];
  for (const row of rows) {
    const actual = await evaluate(row.expression);
    if (row.error !== undefined) {
      if (actual.error !== row.error) wrong.push('line ' + row.line + ': ' + row.expression + ' should raise error ' + row.error + ' but gave ' + JSON.stringify(actual));
    } else if (actual.text !== row.expected) {
      wrong.push('line ' + row.line + ': ' + row.expression + ' should print ' + JSON.stringify(row.expected) + ' but gave ' + JSON.stringify(actual));
    }
  }
  assert.deepEqual(wrong, []);
});

test('docs/reference/language.md: the built-in function tables cover every built-in function, each with an example', function () {
  const chapter = docs.section('Built-in functions', text);
  const listed = new Set();       // names in the first column of the chapter's tables
  const shown = new Set();        // names used in an Example cell anywhere in the document
  docs.tables(chapter).forEach(function (table) {
    if (table.header[0] !== 'Function') return;
    table.rows.forEach(function (row) {
      docs.spans(row.cells[0]).forEach(function (span) {
        const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(span);
        if (name) listed.add(name[0].toLowerCase());
      });
    });
  });
  rows.forEach(function (row) {
    (row.expression.match(/[A-Za-z_][A-Za-z0-9_]*/g) || []).forEach(function (word) { shown.add(word.toLowerCase()); });
  });
  // Statements rather than functions with a value to show; each has a runnable example instead.
  const noTableExample = ['randomize', 'doevents', 'msgbox', 'inputbox'];
  const names = Array.from(BasicScript.builtins.functions.values(), function (f) { return f.name; });
  assert.deepEqual(names.filter(function (n) { return !listed.has(n.toLowerCase()); }), [], 'built-in functions missing from the tables');
  assert.deepEqual(names.filter(function (n) { return !shown.has(n.toLowerCase()) && noTableExample.indexOf(n.toLowerCase()) < 0; }), [], 'built-in functions without an example');
  const inPrograms = programs.map(function (p) { return p.order.map(function (n) { return p.files[n]; }).join('\n'); }).join('\n').toLowerCase();
  assert.deepEqual(noTableExample.filter(function (n) { return !new RegExp('\\b' + n + '\\b').test(inPrograms); }), [], 'not used in any runnable example');
  // And nothing is listed that the engine does not have.
  const known = new Set(names.map(function (n) { return n.toLowerCase(); }));
  assert.deepEqual(Array.from(listed).filter(function (n) { return !known.has(n); }), [], 'listed as built-in functions but not in the engine');
});

test('docs/reference/language.md: every built-in constant is listed with its value', async function () {
  const chapter = docs.section('Built-in functions', text);
  const wrong = [];
  const listed = new Map();
  docs.tables(chapter).forEach(function (table) {
    const c = table.header.findIndex(function (h) { return h.toLowerCase() === 'constant'; });
    const v = table.header.findIndex(function (h) { return h.toLowerCase() === 'value'; });
    if (c < 0 || v < 0) return;
    table.rows.forEach(function (row) {
      const name = docs.spans(row.cells[c])[0];
      listed.set(name.toLowerCase(), { line: row.line, name: name, value: row.cells[v] });
    });
  });
  for (const constant of BasicScript.builtins.constants.values()) {
    const entry = listed.get(constant.name.toLowerCase());
    if (!entry) {
      wrong.push(constant.name + ' is not listed');
      continue;
    }
    listed.delete(constant.name.toLowerCase());
    if (typeof constant.value === 'number') {
      if (entry.value !== String(constant.value)) wrong.push('line ' + entry.line + ': ' + constant.name + ' is ' + constant.value + ', not ' + entry.value);
    } else {
      // Text constants are described by an expression that must be equal to them.
      const code = docs.spans(entry.value);
      const actual = code.length === 1 ? await evaluate(constant.name + ' = ' + code[0]) : { text: 'no expression' };
      if (actual.text !== 'True') wrong.push('line ' + entry.line + ': ' + constant.name + ' is not ' + entry.value);
    }
  }
  listed.forEach(function (entry) { wrong.push('line ' + entry.line + ': ' + entry.name + ' is not a constant of the engine'); });
  assert.deepEqual(wrong, []);
});

test('docs/reference/language.md: the error table gives each number the text the engine gives it', async function () {
  const errors = docs.errorRows(text);
  assert.ok(errors.length >= 20, 'only ' + errors.length + ' rows found');
  const wrong = [];
  for (const row of errors) {
    const actual = await errorText(row.number);
    if (actual !== row.description) wrong.push('line ' + row.line + ': error ' + row.number + ' is "' + actual + '", not "' + row.description + '"');
  }
  assert.deepEqual(wrong, []);
});

test('docs/reference/language.md: what the "not supported" tables show is refused, with the stated message', async function () {
  const refused = docs.refusedRows(text);
  assert.ok(refused.length >= 20, 'only ' + refused.length + ' rows found');
  const wrong = [];
  for (const row of refused) {
    const messages = (await runProgram({ 'Example.bas': row.source + '\n' })).split('\n')
      .filter(function (line) { return /^Compile error at line \d+: /.test(line); })
      .map(function (line) { return line.replace(/^Compile error at line \d+: /, ''); });
    if (messages.indexOf(row.message) < 0) wrong.push('line ' + row.line + ': ' + row.source + ' gives ' + JSON.stringify(messages) + ', not "' + row.message + '"');
  }
  assert.deepEqual(wrong, []);
});

test('docs/reference/language.md: the list of reserved words is the engine\'s', function () {
  const listed = docs.spans(docs.section('Reserved words', text).split('\n').find(function (line) { return /^`And`|^`AddressOf`/.test(line); }) || '');
  assert.deepEqual(listed, BasicScript.keywords.slice());
});

test('docs/reference/language.md: the links of the table of contents lead somewhere', function () {
  const anchors = docs.anchors(text);
  assert.deepEqual(anchors.filter(function (a, i) { return anchors.indexOf(a) !== i; }), [], 'two headings with the same anchor');
  assert.ok(docs.internalLinks(text).length >= 14);
  assert.deepEqual(docs.internalLinks(text).filter(function (link) { return anchors.indexOf(link.target) < 0; }), []);
});
