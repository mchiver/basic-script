/*
 * An application that runs scripts it did not write, and survives each of them: one that does not
 * compile, one that fails, one that never ends, one that waits for ever, and one the application
 * stops itself. After each, it runs a well-behaved script to show that it is still standing.
 * Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

const scripts = path.join(__dirname, 'scripts');

/* One script in a Runtime of its own, so that nothing of a bad one is left for the next. */
function load(name) {
  const runtime = new BasicScript.Runtime({
    // The limits of every run and call of this Runtime, unless a call brings its own.
    maxSteps: 200000,           // statements: for a script that loops
    maxMs: 300,                 // milliseconds: also for one that waits on the application
    globals: {
      // Something of the application that takes long: it answers after a minute.
      Archive: { Fetch: function () { return new Promise(function (resolve) { setTimeout(resolve, 60000).unref(); }); } }
    },
    host: { print: function (line) { console.log('    ' + line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync(path.join(scripts, name), 'utf8'), { name }));
  return runtime;
}

/* Says what went wrong with a script, by the kind of error the engine throws. */
function explain(error) {
  if (error instanceof BasicScript.CompileError) {
    // Before anything runs: every mistake of the file, each with its line.
    error.errors.forEach(function (e) { console.log('    does not compile, line ' + e.line + ': ' + e.message); });
  } else if (error instanceof BasicScript.AbortError) {
    // The application stopped it. Checked before RuntimeError, in case the one is a kind of the other.
    console.log('    stopped by the application');
  } else if (error instanceof BasicScript.RuntimeError) {
    // While it ran. 1001 and 1002 are the limits, which a script cannot catch; the rest are its own.
    if (error.number === 1001) console.log('    stopped: more than its statements (error 1001)');
    else if (error.number === 1002) console.log('    stopped: more than its time (error 1002)');
    else {
      console.log('    failed with error ' + error.number + ': ' + error.message);
      error.basicStack.forEach(function (f) { console.log('      at ' + f.procedure + ' (' + f.script + ':' + f.line + ')'); });
    }
  } else {
    throw error;                // not a script's doing: a mistake of the application
  }
}

async function attempt(name, options) {
  console.log(name);
  try {
    const runtime = load(name);
    await runtime.run();
    await runtime.call('Main', [], options);
    console.log('    finished');
  } catch (error) {
    explain(error);
  }
}

async function main() {
  await attempt('Good.bas');
  await attempt('Misspelt.bas');
  await attempt('Fails.bas');
  await attempt('Forever.bas');
  await attempt('Waits.bas');

  // One call with limits of its own, and a signal with which the application stops it when it likes.
  const stop = new AbortController();
  setTimeout(function () { stop.abort(); }, 50);
  await attempt('Forever.bas', { maxSteps: 1e12, maxMs: 60000, signal: stop.signal });

  await attempt('Good.bas');
  console.log('The application is still running.');
}

main();
