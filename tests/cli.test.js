'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('./helpers/basic');

const TOOL = path.join(ROOT, 'bin', 'basic.js');

function runTool(args, files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-'));
  try {
    Object.keys(files || {}).forEach(function (name) { fs.writeFileSync(path.join(folder, name), files[name]); });
    const result = spawnSync(process.execPath, [TOOL].concat(args), { cwd: folder, encoding: 'utf8' });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('bin/basic.js runs a program and prints its output', function () {
  const r = runTool(['hello.bas'], { 'hello.bas': 'Dim i\nFor i = 1 To 3\n  Debug.Print "line"; i\nNext\nDebug.Print "open";' });
  assert.equal(r.stdout, 'line1\nline2\nline3\nopen\n');
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0);
});

test('bin/basic.js reports compile errors as script:line:column and exits with 1', function () {
  const r = runTool(['bad.bas'], { 'bad.bas': 'Debug.Print "never"\nx = (1 +\nType Foo\nEnd Type\n' });
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'bad.bas:2:9: Expected an expression but found end of line\nbad.bas:3:1: Type ... End Type is not supported yet\n');
  assert.equal(r.status, 1);
});

test('bin/basic.js reports a runtime error with its position and BASIC stack, after the output so far', function () {
  const r = runTool(['fail.bas'], { 'fail.bas': 'Sub Fail(n)\n  Debug.Print 10 \\ n\nEnd Sub\nDebug.Print "before"\nFail 0\n' });
  assert.equal(r.stdout, 'before\n');
  assert.equal(r.stderr, 'fail.bas:2:3: runtime error 11: Division by zero\n    at Fail (fail.bas:2)\n    at (module) (fail.bas:5)\n');
  assert.equal(r.status, 1);
});

test('bin/basic.js links several files and can call a procedure', function () {
  const files = {
    'main.bas': 'Option Explicit\nDebug.Print "main loaded"\nSub Main()\n  Debug.Print Greeting("world")\nEnd Sub',
    'lib.bas': 'Option Explicit\nFunction Greeting(who)\n  Greeting = "Hello, " & who & "!"\nEnd Function'
  };
  let r = runTool(['main.bas', 'lib.bas'], files);
  assert.equal(r.stdout, 'main loaded\n');
  r = runTool(['--call', 'Main', 'main.bas', 'lib.bas'], files);
  assert.equal(r.stdout, 'main loaded\nHello, world!\n');
  assert.equal(r.status, 0);
  r = runTool(['--call', 'Nope', 'main.bas', 'lib.bas'], files);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /runtime error 35: Sub or Function not defined: Nope/);
});

test('bin/basic.js --max-steps stops a runaway program', function () {
  const r = runTool(['--max-steps', '1000', 'loop.bas'], { 'loop.bas': 'Do\nLoop' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^loop\.bas:\d+:1: runtime error 1001: Step limit exceeded/);
});

test('bin/basic.js without a file prints its usage', function () {
  const r = runTool([], {});
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^Usage: node bin\/basic\.js/);
});
