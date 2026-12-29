/*
 * A larger host: a chat room whose helpers are plugins. Every folder under plugins/ is one plugin,
 * all its files together one program, in a Runtime of its own. The room tells each plugin who
 * joined and what was said, and a plugin answers through the object Room that it is handed.
 *
 * A plugin that does not compile is left out and the others load. A plugin that fails while it
 * runs is reported and the others go on. A plugin is loaded again when its files change, and
 * then starts afresh.
 *
 *   node host.js            plays a fixed conversation, and loads one plugin again in the middle
 *   node host.js --live     reads what you type as the conversation, and watches the folders
 */
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

const FOLDER = path.join(__dirname, 'plugins');

/* The conversation of the fixed run: who says what. "joins" is a person coming in. */
const CONVERSATION = [
  ['Ann', 'joins'],
  ['Ann', 'good morning everybody'],
  ['Cora', 'joins'],
  ['Cora', 'half of 84?'],
  ['Ann', 'half of the cake?'],
  ['Cora', 'tally'],
  ['', 'reload tally'],
  ['Ann', 'one more line'],
  ['Cora', 'tally']
];

/* What the whole application keeps, and every plugin sees through its own Room. */
const room = { topic: 'nothing yet' };

/* The plugins that are loaded, by name: { name, runtime }. */
const plugins = new Map();

/*
 * The object a plugin sees as "Room". Each plugin gets one of its own, so that the room knows
 * who is speaking, and all of them lead to the same room.
 */
function roomFor(name) {
  return {
    Say: function (text) { console.log('    [' + name + '] ' + String(text)); },
    // A property with code behind it: get and set, as JavaScript writes them.
    get Topic() { return room.topic; },
    set Topic(text) { room.topic = String(text); }
  };
}

/* Loads one plugin from its folder: every .bas file of it, in the order of their names. True if it is in use after. */
async function load(name) {
  const folder = path.join(FOLDER, name);
  const runtime = new BasicScript.Runtime({
    maxSteps: 200000,           // a plugin that never ends is stopped, and costs only itself
    maxMs: 1000,
    globals: { Room: roomFor(name) },
    host: { print: function (line) { console.log('    (' + name + ' prints) ' + line); } }
  });
  try {
    const files = fs.readdirSync(folder).filter(function (file) { return /\.bas$/i.test(file); }).sort();
    files.forEach(function (file) {
      runtime.load(BasicScript.compile(fs.readFileSync(path.join(folder, file), 'utf8'), { name: file }));
    });
    runtime.link();             // the files of one plugin see each other; those of another they do not
    await runtime.run();        // their module-level code
  } catch (error) {
    if (error instanceof BasicScript.CompileError) {
      const first = error.errors[0];
      console.log('  ' + name + ' is left out: ' + first.script + ', line ' + first.line + ': ' + first.message);
    } else if (error instanceof BasicScript.RuntimeError) {
      console.log('  ' + name + ' is left out: it failed while starting: ' + error.message);
    } else {
      throw error;
    }
    plugins.delete(name);
    return false;
  }
  // The new Runtime takes the place of the old one. What the old one remembered is gone with it.
  plugins.set(name, { name: name, runtime: runtime });
  console.log('  ' + name + ' is loaded');
  return true;
}

/* Calls a procedure in every plugin that has it. One that fails is reported, and the next is called. */
async function tell(procedure, args) {
  for (const plugin of Array.from(plugins.values())) {
    if (!plugin.runtime.has(procedure)) continue;
    try {
      await plugin.runtime.call(procedure, args);
    } catch (error) {
      if (!(error instanceof BasicScript.RuntimeError)) throw error;
      console.log('    [' + plugin.name + '] failed in ' + procedure + ', line ' + error.line + ': ' + error.message);
    }
  }
}

async function said(who, text) {
  if (text === 'joins') {
    console.log(who + ' joins');
    await tell('Joined', [who]);
  } else if (who === '' && text.startsWith('reload ')) {
    console.log('(the files of ' + text.slice(7) + ' have changed)');
    await load(text.slice(7));
  } else {
    console.log(who + ': ' + text);
    await tell('Message', [who, text]);
  }
}

/* The live run: lines typed are the conversation, and a change in a plugin's folder loads it again. */
function live() {
  const waiting = new Map();
  fs.readdirSync(FOLDER).forEach(function (name) {
    fs.watch(path.join(FOLDER, name), function () {
      // An editor writes a file in several steps: wait until it has been quiet for a moment.
      clearTimeout(waiting.get(name));
      waiting.set(name, setTimeout(function () { said('', 'reload ' + name); }, 200));
    });
  });
  console.log('Type a line and press Enter; "joins" lets you in. Change a file under plugins/ to see it loaded again. Ctrl+C ends.');
  const lines = readline.createInterface({ input: process.stdin });
  let queue = Promise.resolve();
  lines.on('line', function (line) {
    queue = queue.then(function () { return said('You', line.trim()); });
  });
  lines.on('close', function () { process.exit(0); });
}

async function main() {
  console.log('Loading the plugins');
  const names = fs.readdirSync(FOLDER).filter(function (name) { return fs.statSync(path.join(FOLDER, name)).isDirectory(); }).sort();
  for (const name of names) await load(name);

  if (process.argv.includes('--live')) {
    live();
    return;
  }
  for (const line of CONVERSATION) await said(line[0], line[1]);
  console.log('The topic of the room is "' + room.topic + '".');
}

main();
