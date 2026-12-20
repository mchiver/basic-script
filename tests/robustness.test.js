/*
 * Damaged programs must fail cleanly: a CompileError or a RuntimeError with a position,
 * never another exception, an "internal error", or a hang. The conformance programs are
 * mutated at random (with a fixed seed, so a failure can be reproduced) and compiled and run.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { BasicScript, FIXED_NOW } = require('./helpers/basic');

const FOLDER = path.join(__dirname, 'conformance');
const ROUNDS = 4000;
const SCRAPS = ['If', 'Then', 'Else', 'ElseIf', 'End', 'Sub', 'Function', 'For', 'Each', 'In', 'Next', 'Do', 'Loop', 'While', 'Wend', 'Until',
  'Select', 'Case', 'With', 'Dim', 'ReDim', 'Preserve', 'Erase', 'Const', 'Static', 'Public', 'Private', 'Option', 'Explicit', 'Exit', 'Call',
  'Set', 'Let', 'ByRef', 'ByVal', 'Optional', 'ParamArray', 'As', 'Integer', 'To', 'Step', 'Not', 'And', 'Is', 'Like', 'Mod', 'New', 'Me',
  'Class', 'Property', 'Type', 'Enum', 'Page', 'Open', 'Print', 'Close', 'Nothing', 'Null', 'Empty', 'True', 'Debug.Print', 'End If', 'End Sub',
  'End Select', 'End With', '(', ')', ',', '.', ':', ':=', '=', '<>', '"', '&', '&H', '#', '_', '-', '^', '\\', ';', '\'', 'Rem', '1', '1E', '.5',
  '#1/1/2020#', 'x', '\n'];

function findPrograms(folder) {
  let found = [];
  fs.readdirSync(folder, { withFileTypes: true }).forEach(function (entry) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) found = found.concat(findPrograms(full));
    else if (/\.bas$/i.test(entry.name)) found.push(full);
  });
  return found.sort();
}

function generator(seed) {
  let state = seed;
  return function (n) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state % n;
  };
}

function mutate(source, pick) {
  const lines = source.split('\n');
  for (let k = 1 + pick(3); k > 0; k--) {
    const i = pick(lines.length);
    const line = lines[i];
    const at = pick(line.length + 1);
    switch (pick(6)) {
      case 0: lines.splice(i, 1); break;
      case 1: lines.splice(i, 0, lines[pick(lines.length)] || ''); break;
      case 2: lines[i] = line.slice(0, at) + line.slice(at + 1 + pick(6)); break;
      case 3: lines[i] = line.slice(0, at) + ' ' + SCRAPS[pick(SCRAPS.length)] + ' ' + line.slice(at); break;
      case 4: lines[i] = line.slice(0, at); break;
      default: {
        const j = pick(lines.length);
        lines[i] = lines[j];
        lines[j] = line;
      }
    }
    if (!lines.length) lines.push('');
  }
  return lines.join('\n');
}

test('mutated programs fail cleanly or run', async function () {
  const programs = findPrograms(FOLDER).map(function (file) { return fs.readFileSync(file, 'utf8'); });
  const pick = generator(20261214);
  let compiled = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const source = mutate(programs[pick(programs.length)], pick);
    const context = 'round ' + round + ':\n' + source;
    let program = null;
    try {
      program = BasicScript.compile(source, { name: 'Mutant.bas' });
    } catch (e) {
      assert.ok(e instanceof BasicScript.CompileError, 'compile threw something else: ' + (e && e.stack) + '\n' + context);
      e.errors.forEach(function (x) {
        assert.ok(typeof x.message === 'string' && x.message !== '' && x.line >= 1 && x.column >= 1 && x.script === 'Mutant.bas', JSON.stringify(x) + '\n' + context);
      });
      continue;
    }
    compiled++;
    const runtime = new BasicScript.Runtime({ maxSteps: 20000, sliceMs: 100000, host: { print: function () {}, now: function () { return FIXED_NOW; } } });
    try {
      runtime.load(program);
      await runtime.run();
    } catch (e) {
      assert.ok(e instanceof BasicScript.CompileError || e instanceof BasicScript.RuntimeError, 'run threw something else: ' + (e && e.stack) + '\n' + context);
      if (e instanceof BasicScript.RuntimeError) {
        assert.notEqual(e.number, 51, 'internal error: ' + e.message + '\n' + (e.cause && e.cause.stack) + '\n' + context);
        assert.ok(e.line >= 1 && e.column >= 1 && e.basicStack.length >= 1, 'no position on ' + e.message + '\n' + context);
      }
    }
  }
  assert.ok(compiled > ROUNDS / 10, 'enough mutants still compile to exercise the virtual machine: ' + compiled);
});
