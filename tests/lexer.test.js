'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript } = require('./helpers/basic');

/** Tokens as short strings, without the end-of-line and end-of-file markers at the end. */
function tokens(source) {
  const lexed = BasicScript.lex(source);
  assert.deepEqual(lexed.errors, [], 'unexpected lexer errors');
  return lexed.tokens.slice(0, -2).map(function (t) {
    if (t.type === 'eol') return 'EOL';
    if (t.type === 'name') return (t.keyword ? 'kw:' : 'name:') + t.value;
    if (t.type === 'op') return t.value;
    if (t.type === 'string') return JSON.stringify(t.value);
    if (t.type === 'date') return 'date:' + t.value;
    return 'num:' + t.value;
  });
}

test('number literals', function () {
  assert.deepEqual(tokens('123 1.5 .5 1E3 1.5E-3 2e+2 7.'), ['num:123', 'num:1.5', 'num:0.5', 'num:1000', 'num:0.0015', 'num:200', 'num:7']);
  assert.deepEqual(tokens('&HFF &hff &O17 &H10& &HFFFF &HFFFF& &HFFFFFFFF'), ['num:255', 'num:255', 'num:15', 'num:16', 'num:-1', 'num:65535', 'num:-1']);
  assert.deepEqual(tokens('10% 10& 1.5! 1.5# 2@'), ['num:10', 'num:10', 'num:1.5', 'num:1.5', 'num:2']);
});

test('a number directly followed by letters is an error', function () {
  const lexed = BasicScript.lex('x = 12abc');
  assert.equal(lexed.errors.length, 1);
  assert.match(lexed.errors[0].message, /Invalid number/);
  assert.deepEqual([lexed.errors[0].line, lexed.errors[0].column], [1, 5]);
});

test('string literals double their quotes', function () {
  assert.deepEqual(tokens('"text with ""quotes""" ""'), ['"text with \\"quotes\\""', '""']);
  const lexed = BasicScript.lex('s = "open\nt = 1');
  assert.equal(lexed.errors.length, 1);
  assert.match(lexed.errors[0].message, /Unterminated string/);
  assert.equal(lexed.tokens.filter(function (t) { return t.type === 'name'; }).length, 2, 'lexing carries on with the next line');
});

test('date literals', function () {
  const day = BasicScript.daysFromCivil(2026, 12, 14);
  assert.deepEqual(tokens('#2026-12-14#'), ['date:' + day]);
  assert.deepEqual(tokens('#12/14/2026#'), ['date:' + day]);
  assert.deepEqual(tokens('#12/14/2026 3:30:00 PM#'), ['date:' + (day + 15.5 / 24)]);
  assert.deepEqual(tokens('#3:30 PM#'), ['date:' + 15.5 / 24]);
  const bad = BasicScript.lex('d = #13/45/2026#');
  assert.match(bad.errors[0].message, /Invalid date literal/);
});

test('a # that does not start a date is left as an operator', function () {
  assert.deepEqual(tokens('Print #1, x'), ['name:Print', '#', 'num:1', ',', 'name:x']);
});

test('names ignore case, drop a trailing type character, and know keywords', function () {
  const lexed = BasicScript.lex('Left$ i% n& x! y# c@ DIM Dim dim');
  const names = lexed.tokens.filter(function (t) { return t.type === 'name'; });
  assert.deepEqual(names.map(function (t) { return t.value; }), ['Left', 'i', 'n', 'x', 'y', 'c', 'DIM', 'Dim', 'dim']);
  assert.deepEqual(names.map(function (t) { return t.key; }), ['left', 'i', 'n', 'x', 'y', 'c', 'dim', 'dim', 'dim']);
  assert.deepEqual(names.map(function (t) { return t.keyword; }), [false, false, false, false, false, false, true, true, true]);
  assert.deepEqual(tokens('my_Var2 Ünïcode'), ['name:my_Var2', 'name:Ünïcode']);
});

test('an identifier may have at most 255 characters', function () {
  assert.equal(BasicScript.lex('a'.repeat(255) + ' = 1').errors.length, 0);
  assert.match(BasicScript.lex('a'.repeat(256) + ' = 1').errors[0].message, /too long/);
});

test('& is concatenation when an operand follows it directly, a type character otherwise', function () {
  assert.deepEqual(tokens('a&b'), ['name:a', '&', 'name:b']);
  assert.deepEqual(tokens('a & b'), ['name:a', '&', 'name:b']);
  assert.deepEqual(tokens('a&"x"'), ['name:a', '&', '"x"']);
  assert.deepEqual(tokens('a& + 1'), ['name:a', '+', 'num:1']);
  assert.deepEqual(tokens('n& = 5&'), ['name:n', '=', 'num:5']);
});

test('comments: apostrophe and Rem', function () {
  assert.deepEqual(tokens('x = 1 \' note\ny = 2'), ['name:x', '=', 'num:1', 'EOL', 'name:y', '=', 'num:2']);
  assert.deepEqual(tokens('Rem a whole line\nx = 1: Rem the rest'), ['EOL', 'name:x', '=', 'num:1', ':']);
  assert.deepEqual(tokens('Remark = 1'), ['name:Remark', '=', 'num:1']);
  assert.deepEqual(tokens('s = "it\'s"'), ['name:s', '=', '"it\'s"']);
});

test('a line ending in space-underscore continues on the next', function () {
  assert.deepEqual(tokens('x = 1 + _\n    2\ny = 3'), ['name:x', '=', 'num:1', '+', 'num:2', 'EOL', 'name:y', '=', 'num:3']);
  const lexed = BasicScript.lex('x = 1 + _\n    2\ny = 3');
  const y = lexed.tokens.find(function (t) { return t.value === 'y'; });
  assert.equal(y.line, 3, 'line numbers count the continued line');
});

test('operators and punctuation', function () {
  assert.deepEqual(tokens('a<>b a<=b a>=b a:=b a><b a=<b a=>b'),
    ['name:a', '<>', 'name:b', 'name:a', '<=', 'name:b', 'name:a', '>=', 'name:b', 'name:a', ':=', 'name:b',
      'name:a', '<>', 'name:b', 'name:a', '<=', 'name:b', 'name:a', '>=', 'name:b']);
  assert.deepEqual(tokens('( ) + - * / \\ ^ & = < > , . : ;'), ['(', ')', '+', '-', '*', '/', '\\', '^', '&', '=', '<', '>', ',', '.', ':', ';']);
});

test('tokens carry line, column and whether white space came before', function () {
  const lexed = BasicScript.lex('Foo .Bar\r\n  x.y = 1');
  const t = lexed.tokens;
  assert.deepEqual([t[0].line, t[0].column], [1, 1]);
  assert.deepEqual([t[1].value, t[1].space, t[1].column], ['.', true, 5]);
  const x = t.find(function (k) { return k.value === 'x'; });
  assert.deepEqual([x.line, x.column], [2, 3]);
  const dot = t[t.indexOf(x) + 1];
  assert.equal(dot.space, false);
});

test('an unexpected character is reported and skipped', function () {
  const lexed = BasicScript.lex('x = 1 ~ 2\ny = {');
  assert.equal(lexed.errors.length, 2);
  assert.match(lexed.errors[0].message, /Unexpected character '~'/);
  assert.deepEqual([lexed.errors[1].line, lexed.errors[1].column], [2, 5]);
});

test('isKeyword', function () {
  assert.equal(BasicScript.isKeyword('dim'), true);
  assert.equal(BasicScript.isKeyword('Class'), true);
  assert.equal(BasicScript.isKeyword('Total'), false);
});
