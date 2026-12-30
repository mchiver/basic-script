'use strict';

/*
 * The way in under Node (index.js) and what the package says of itself (package.json).
 * The other tests reach the engine through the same index.js, by way of helpers/basic.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PACKAGE = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

/** Runs a piece of JavaScript in a Node process of its own, started in the package folder, and returns what it printed. */
function inNewProcess(source) {
  const result = spawnSync(process.execPath, ['-e', source], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
  return result.stdout.trim();
}

test('package.json names index.js as the way in, and the runner as its command', function () {
  assert.equal(PACKAGE.name, '@mchiver/basic-script');
  assert.equal(PACKAGE.main, 'index.js');
  assert.ok(fs.existsSync(path.join(ROOT, PACKAGE.main)));
  assert.deepEqual(Object.keys(PACKAGE.bin), ['basic-script']);
  assert.ok(fs.existsSync(path.join(ROOT, PACKAGE.bin['basic-script'])));
  assert.equal(PACKAGE.dependencies, undefined, 'the engine depends on nothing');
});

test('everything the package hands over is listed in files; nothing of the tests, and not the designer\'s document', function () {
  PACKAGE.files.forEach(function (name) {
    assert.ok(fs.existsSync(path.join(ROOT, name)), name + ' is listed in files but is not there');
  });
  assert.deepEqual(PACKAGE.files.filter(function (name) { return name.indexOf('tests') === 0; }), []);
  assert.deepEqual(PACKAGE.files.filter(function (name) { return name.indexOf('designer') >= 0; }), []);
  assert.equal(PACKAGE.files.indexOf('docs'), -1, 'the documents are listed one by one');
  assert.ok(PACKAGE.files.indexOf('docs/reference/language.md') >= 0);
  assert.ok(PACKAGE.files.indexOf('index.js') >= 0);
  assert.ok(PACKAGE.files.indexOf('engine') >= 0);
  assert.ok(PACKAGE.files.indexOf(PACKAGE.bin['basic-script']) >= 0);
  assert.equal(PACKAGE.files.indexOf('bin'), -1, 'the script that builds the website stays out');
});

test('package.json can be published: scoped, public, not private, and it says where it comes from', function () {
  assert.equal(PACKAGE.private, undefined);
  assert.deepEqual(PACKAGE.publishConfig, { access: 'public' });
  assert.equal(PACKAGE.license, 'MIT');
  assert.ok(PACKAGE.repository.url.indexOf('github.com/mchiver/basic-script') >= 0);
});

test('require gives the namespace, with the engine files and their folder', function () {
  const engine = require(ROOT);
  assert.equal(typeof engine.compile, 'function');
  assert.equal(typeof engine.Runtime, 'function');
  assert.equal(typeof engine.CompileError, 'function');
  assert.equal(typeof engine.RuntimeError, 'function');
  assert.equal(engine.FOLDER, path.join(ROOT, 'engine'));
  assert.equal(engine.FILES.length, 9);
  engine.FILES.forEach(function (file) {
    assert.ok(fs.existsSync(path.join(engine.FOLDER, file)), file);
  });
  assert.deepEqual(fs.readdirSync(engine.FOLDER).sort(), engine.FILES.slice().sort(), 'the folder holds the engine files and nothing else');
});

test('the package does not offer the conformance programs; they are in the repository', function () {
  const engine = require(ROOT);
  assert.equal(engine.PROGRAMS, undefined);
  assert.ok(fs.existsSync(path.join(ROOT, 'tests', 'conformance')));
});

test('requiring the package adds nothing to the globals of the program', function () {
  const answer = inNewProcess([
    'const before = Object.getOwnPropertyNames(globalThis).sort().join();',
    'const engine = require("./index.js");',
    'const after = Object.getOwnPropertyNames(globalThis).sort().join();',
    'console.log(JSON.stringify({ same: before === after, compile: typeof engine.compile }));'
  ].join('\n'));
  assert.deepEqual(JSON.parse(answer), { same: true, compile: 'function' });
});

test('a program compiled and run through the package gives values of the program\'s own kinds', async function () {
  const engine = require(ROOT);
  const printed = [];
  const runtime = new engine.Runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(engine.compile('Function Squares(n)\n  Dim i, out()\n  ReDim out(n - 1)\n  For i = 1 To n\n    out(i - 1) = i * i\n  Next\n  Squares = out\nEnd Function\nDebug.Print "loaded"', { name: 'Entry.bas' }));
  await runtime.run();
  assert.deepEqual(printed, ['loaded']);
  const squares = await runtime.call('Squares', [3]);
  assert.ok(squares instanceof Array, 'an array the engine returns is an Array of the program');
  assert.deepEqual(squares, [1, 4, 9]);
  let failure = null;
  try {
    engine.compile('x = (1 +', { name: 'Bad.bas' });
  } catch (error) {
    failure = error;
  }
  assert.ok(failure instanceof engine.CompileError);
  assert.ok(failure instanceof Error, 'an error of the engine is an Error of the program');
});

test('the engine says the version the package says', function () {
  assert.equal(require(ROOT).version, PACKAGE.version);
});

test('requiring the package twice gives the same namespace', function () {
  const answer = inNewProcess([
    'const first = require("./index.js");',
    'const second = require("./index.js");',
    'console.log(JSON.stringify({ same: first === second }));'
  ].join('\n'));
  assert.deepEqual(JSON.parse(answer), { same: true });
});
