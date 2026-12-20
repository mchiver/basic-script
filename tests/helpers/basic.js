/*
 * Gives the tests the BASIC engine the way a program under Node gets it: through index.js,
 * which runs the engine files in their documented order.
 */
'use strict';

const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BasicScript = require(path.join(ROOT, 'index.js'));
const FILES = BasicScript.FILES;

/** The instant every test clock is fixed at: Monday 14 December 2026, 15:30:45 local time. */
const FIXED_NOW = new Date(2026, 11, 14, 15, 30, 45);

/**
 * Compiles and runs one or more sources in a fresh Runtime.
 * @param {string|string[]|Object} source one source, several, or { 'Name.bas': source }
 * @param {Object} [options] Runtime options; host.print and host.now are filled in when absent
 * @returns {Promise<{ lines: string[], output: string, runtime: BasicScript.Runtime, error: Error|null }>}
 */
async function run(source, options) {
  const lines = [];
  const o = Object.assign({}, options);
  o.host = Object.assign({ print: function (line) { lines.push(line); }, now: function () { return FIXED_NOW; } }, o.host);
  const runtime = new BasicScript.Runtime(o);
  const sources = typeof source === 'string' ? { 'Test.bas': source } :
    Array.isArray(source) ? Object.fromEntries(source.map(function (s, i) { return ['Module' + (i + 1) + '.bas', s]; })) : source;
  let error = null;
  try {
    Object.keys(sources).forEach(function (name) { runtime.load(BasicScript.compile(sources[name], { name: name })); });
    await runtime.run();
  } catch (e) {
    error = e;
  }
  return { lines: lines, output: lines.map(function (l) { return l + '\n'; }).join(''), runtime: runtime, error: error };
}

/** Runs a source that must succeed and returns the lines it printed. */
async function lines(source, options) {
  const result = await run(source, options);
  if (result.error) throw result.error;
  return result.lines;
}

/** Evaluates one expression and returns what Debug.Print shows for it. */
async function show(expression, options) {
  return (await lines('Debug.Print ' + expression, options))[0];
}

/** Runs a source that must fail and returns the error. */
async function failure(source, options) {
  const result = await run(source, options);
  if (!result.error) throw new Error('expected an error, but the program printed: ' + JSON.stringify(result.lines));
  return result.error;
}

/**
 * Checks a table of [expression, expected text]: each expression is printed with Debug.Print.
 * prelude is source placed before the prints (declarations, Option statements).
 */
async function table(rows, prelude, options) {
  const assert = require('node:assert/strict');
  const source = (prelude ? prelude + '\n' : '') + rows.map(function (row) { return 'Debug.Print ' + row[0]; }).join('\n');
  const result = await run(source, options);
  if (result.error) {
    const first = (prelude ? prelude.split('\n').length : 0) + 1;
    const row = rows[result.error.line - first];
    throw new Error((row ? 'Debug.Print ' + row[0] : 'the prelude') + ' failed: ' + result.error.message, { cause: result.error });
  }
  rows.forEach(function (row, i) {
    assert.equal(result.lines[i], row[1], row[0]);
  });
}

/** Checks that running the source fails with the given VB error number; returns the error. */
async function raises(source, number, options) {
  const assert = require('node:assert/strict');
  const error = await failure(source, options);
  assert.ok(error instanceof BasicScript.RuntimeError, 'expected runtime error ' + number + ' from: ' + source + '\ngot: ' + error);
  assert.equal(error.number, number, source + '\n' + error.message);
  return error;
}

/** Checks a table of [expression or statement, error number]. */
async function raisesAll(rows, prelude, options) {
  for (const row of rows) {
    const statement = /^(Debug\.Print|Dim|Set|Call|ReDim|Erase|For|If|x =|[A-Za-z_]+ = )/.test(row[0]) || row[0].indexOf('\n') >= 0 ? row[0] : 'x = ' + row[0];
    await raises((prelude ? prelude + '\n' : '') + statement, row[1], options);
  }
}

/** Checks that compiling (or linking) fails; returns the CompileError. */
async function compileFailure(source, options) {
  const assert = require('node:assert/strict');
  const error = await failure(source, options);
  assert.ok(error instanceof BasicScript.CompileError, 'expected a compile error, got: ' + error);
  return error;
}

/**
 * Compiles and links the source, which must be refused, and checks that there is exactly one
 * compile error, on the given line, whose message matches. Returns the error entry.
 */
async function refused(source, line, pattern, options) {
  const assert = require('node:assert/strict');
  const error = await compileFailure(source, options);
  const found = error.errors.map(function (e) { return e.line + ': ' + e.message; });
  assert.equal(error.errors.length, 1, 'exactly one compile error expected, got:\n' + found.join('\n'));
  assert.equal(error.errors[0].line, line, 'wrong line: ' + found[0]);
  assert.match(error.errors[0].message, pattern);
  return error.errors[0];
}

/** Checks a table of [source, line, pattern] with refused(). prelude is placed before each source (its lines count). */
async function refusedAll(rows, options) {
  for (const row of rows) await refused(row[0], row[1], row[2], options);
}

module.exports = { BasicScript, ROOT, FILES, FIXED_NOW, run, lines, show, failure, table, raises, raisesAll, compileFailure, refused, refusedAll };
