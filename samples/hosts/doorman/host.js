/*
 * The gate. This application keeps notes in a cupboard and lets scripts read and throw them away,
 * and it wants a say each time. The cupboard asks the engine before it acts (runtime.ask), the
 * engine asks the application (host.allow), and a refusal reaches the script as an error it can
 * catch. Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

const notes = new Map([
  ['shopping', 'tea, cake, coffee'],
  ['diary', 'Nobody may read this.']
]);

/*
 * The doorman. A real application would show the question to a person, and remember the answer
 * for as long as it likes ("this time", "always"); the engine asks every time and remembers
 * nothing. This one answers by a rule: the diary is private.
 */
function allow(act) {
  // act = { kind, target, script, line }: what is asked, and where in which script.
  const answer = act.target !== 'diary';
  console.log('  ' + act.script + ', line ' + act.line + ' asks: ' + act.kind + ' "' + act.target + '"? ' + (answer ? 'yes' : 'NO'));
  return answer;
}

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    host: {
      print: function (line) { console.log(line); },
      // Asked before every act. Only true, at once or as a promise, lets it go on.
      // A host that gives no allow has no gate: nothing is asked and everything proceeds.
      allow: allow
    }
  });

  /*
   * The object that reaches outside the script. Each method asks at once, and does its work only
   * when the answer has come: it returns the promise of runtime.ask, or one that follows from it.
   */
  runtime.setGlobal('Cupboard', {
    Names: function () {
      return Array.from(notes.keys());                // harmless: nothing is asked
    },
    Read: function (name) {
      return runtime.ask('note.read', name).then(function () { return notes.get(name); });
    },
    Discard: function (name) {
      return runtime.ask('note.discard', name).then(function () { notes.delete(name); });
    }
  });

  const file = path.join(__dirname, 'scripts', 'Tidy.bas');
  runtime.load(BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: 'Tidy.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
}

main();
