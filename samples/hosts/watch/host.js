/*
 * A debugger of the application's own. It holds a script at a breakpoint, then goes through it
 * line by line, and prints each line with the variables that changed. The Studio does the same
 * through the same doors. Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

const file = path.join(__dirname, 'scripts', 'Collatz.bas');
const source = fs.readFileSync(file, 'utf8');
const lines = source.split('\n');

/* The variables of the procedure a script is held in, as name=value: those that differ from when it was last held there. */
const before = new Map();
function changed(at) {
  const procedure = at.stack[0].procedure;
  const said = [];
  // at.variables(frame) gives groups (Locals, Me, Module), each with items { name, value, type, ref }.
  at.variables(0).forEach(function (group) {
    group.items.forEach(function (item) {
      const key = procedure + '.' + item.name;
      if (before.get(key) !== item.value) said.push(item.name + '=' + item.value);
      before.set(key, item.value);
    });
  });
  return said.join(', ');
}

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    host: { print: function (line) { console.log('          prints: ' + line); } }
  });

  let steps = 0;
  const debug = runtime.debug({
    // Called while the script is held. It stays held until one of resume, stepInto, stepOver, stepOut.
    pause: function (at) {
      const where = at.stack.map(function (frame) { return frame.procedure; }).reverse().join(' > ');
      const text = lines[at.line - 1].trim();
      const said = changed(at);
      console.log(String(at.line).padStart(4) + '  ' + text.padEnd(34) + ' [' + at.reason + ' in ' + where + ']' + (said ? ' ' + said : ''));
      steps += 1;
      // The first twelve lines one by one, into the procedures they call; then let it run.
      if (steps < 12) debug.stepInto();
      else debug.resume();
    }
  });

  runtime.load(BasicScript.compile(source, { name: 'Collatz.bas' }));
  runtime.link();

  // A breakpoint on a line with nothing to run moves down to the next that has: the answer says where.
  const asked = lines.findIndex(function (line) { return line.includes('Sub Main()'); }) + 2;
  const used = debug.breakpoints('Collatz.bas', [asked]);
  console.log('Breakpoint asked for line ' + asked + ', set on line ' + used.join(', '));

  await runtime.run();
  await runtime.call('Main', []);
  console.log('The script has finished; it was held ' + steps + ' times.');
}

main();
