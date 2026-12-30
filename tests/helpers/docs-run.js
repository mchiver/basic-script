/*
 * Runs the engine-only examples of docs/reference/language.md the way the document describes:
 * the files of a program are loaded in order, their module-level code runs, then Sub Main
 * if there is one (as the application does at start-up). The clock is fixed, so examples
 * that show dates stay true.
 */
'use strict';

const { BasicScript, FIXED_NOW } = require('./basic');

function options(lines) {
  return {
    maxSteps: 20000000,
    host: {
      print: function (line) { lines.push(line); },
      now: function () { return FIXED_NOW; },
      warn: function (warning) { lines.push('(warning at line ' + warning.line + ': ' + warning.message + ')'); }
    }
  };
}

/**
 * Runs a program given as { name: source } (order: the names in load order) and returns
 * what the document should show for it: the printed lines, then, if it failed,
 *   Error <number> at line <n>: <message>          a run-time error nothing handled
 *   Compile error at line <n>: <message>           one line per compile error
 * With more than one file the messages name the file: "at line 3 of Main.bas", "in Main.bas at line 3".
 */
async function runProgram(files, order) {
  const lines = [];
  const names = order || Object.keys(files);
  const several = names.length > 1;
  const runtime = new BasicScript.Runtime(options(lines));
  try {
    names.forEach(function (name) { runtime.load(BasicScript.compile(files[name], { name: name })); });
    await runtime.run();
    if (runtime.has('Main')) await runtime.call('Main', []);
  } catch (error) {
    if (error instanceof BasicScript.CompileError) {
      error.errors.forEach(function (e) {
        lines.push('Compile error' + (several ? ' in ' + e.script : '') + ' at line ' + e.line + ': ' + e.message);
      });
    } else if (error instanceof BasicScript.RuntimeError) {
      lines.push('Error ' + error.number + ' at line ' + error.line + (several ? ' of ' + error.script : '') + ': ' + error.message);
    } else {
      throw error;
    }
  }
  return lines.join('\n');
}

/** Debug.Print of one expression: { text } or { error: number, message }. */
async function evaluate(expression) {
  const lines = [];
  const runtime = new BasicScript.Runtime(options(lines));
  try {
    runtime.load(BasicScript.compile('Debug.Print ' + expression, { name: 'Example.bas' }));
    await runtime.run();
  } catch (error) {
    if (error instanceof BasicScript.RuntimeError) return { error: error.number, message: error.message };
    return { error: 'compile', message: error.message };
  }
  return { text: lines.join('\n') };
}

/** The text the engine gives a run-time error number when a script raises it. */
async function errorText(number) {
  const lines = [];
  const runtime = new BasicScript.Runtime(options(lines));
  runtime.load(BasicScript.compile('On Error Resume Next\nErr.Raise ' + number + '\nDebug.Print Err.Description', { name: 'Example.bas' }));
  await runtime.run();
  return lines.join('\n');
}

/** Null if the compiler accepts the source on its own, else the messages of its errors. */
function refusal(source) {
  try {
    BasicScript.compile(source, { name: 'Fragment.bas' });
    return null;
  } catch (error) {
    if (error instanceof BasicScript.CompileError) return error.errors.map(function (e) { return 'line ' + e.line + ': ' + e.message; });
    throw error;
  }
}

module.exports = { BasicScript, runProgram, evaluate, errorText, refusal };
