#!/usr/bin/env node
/*
 * Command-line runner for BasicScript.
 *
 *   node bin/basic.js [--call Name] [--max-steps N] file.bas [more.bas ...]
 *
 * Compiles the files as modules of one program, runs their module-level code in the order
 * given, then calls the public procedure named by --call, if any. Debug.Print goes to
 * standard output. Errors go to standard error as script:line:column: message, and the
 * exit code is 1.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const BasicScript = require('../index.js');

function usage() {
  process.stderr.write('Usage: node bin/basic.js [--call Name] [--max-steps N] file.bas [more.bas ...]\n');
  process.exit(2);
}

function where(e) {
  return (e.script || '?') + ':' + (e.line || 0) + ':' + (e.column || 0);
}

function report(error) {
  if (error instanceof BasicScript.CompileError) {
    error.errors.forEach(function (e) { process.stderr.write(where(e) + ': ' + e.message + '\n'); });
  } else if (error instanceof BasicScript.RuntimeError) {
    process.stderr.write(where(error) + ': runtime error ' + error.number + ': ' + error.message + '\n');
    error.basicStack.forEach(function (f) {
      process.stderr.write('    at ' + f.procedure + ' (' + f.script + ':' + f.line + ')\n');
    });
  } else {
    process.stderr.write(String((error && error.stack) || error) + '\n');
  }
}

async function main(argv) {
  const files = [];
  let call = null;
  let maxSteps = Infinity;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--call') call = argv[++i];
    else if (argv[i] === '--max-steps') maxSteps = Number(argv[++i]);
    else if (argv[i].startsWith('--')) usage();
    else files.push(argv[i]);
  }
  if (!files.length || (call !== null && !call) || !(maxSteps > 0)) usage();

  const runtime = new BasicScript.Runtime({
    maxSteps: maxSteps,
    host: { print: function (line) { process.stdout.write(line + '\n'); } }
  });
  try {
    files.forEach(function (file) {
      runtime.load(BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: path.basename(file) }));
    });
    await runtime.run();
    if (call !== null) await runtime.call(call, []);
  } catch (error) {
    report(error);
    process.exitCode = 1;
  }
}

main(process.argv.slice(2));
