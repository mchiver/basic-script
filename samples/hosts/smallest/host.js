/*
 * The smallest host: an application that runs a script. It compiles one file, runs it,
 * calls two of its procedures and prints what comes back. Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

async function main() {
  // A Runtime is one program. The limits are for scripts that never end; print is where Debug.Print goes.
  const runtime = new BasicScript.Runtime({
    maxSteps: 1000000,
    maxMs: 5000,
    host: { print: function (line) { console.log('script says: ' + line); } }
  });

  // A file is compiled, and then loaded into the program. A mistake in it is a CompileError with its lines.
  const file = path.join(__dirname, 'Greeting.bas');
  let compiled;
  try {
    compiled = BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: 'Greeting.bas' });
  } catch (error) {
    if (!(error instanceof BasicScript.CompileError)) throw error;
    error.errors.forEach(function (e) { console.error('Greeting.bas:' + e.line + ': ' + e.message); });
    process.exit(1);
  }
  runtime.load(compiled);

  // The code outside procedures runs first.
  await runtime.run();

  // Then the application calls what it wants: a procedure by its name, with arguments.
  const greeting = await runtime.call('Greet', ['Ann']);
  console.log('Greet gave back: ' + greeting);

  // A script may leave a procedure out; the application asks before it calls.
  if (runtime.has('Farewell')) await runtime.call('Farewell', []);
  if (!runtime.has('Nowhere')) console.log('The script has no procedure Nowhere, so it is not called.');
}

main();
