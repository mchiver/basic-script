/*
 * The thermostat of ../thermostat, running for as long as you like, with the Studio opened on its
 * scripts. In the Studio the scripts of this application can be read and changed, the object
 * Thermostat is known with its members, a breakpoint holds the application's own run, and a saved
 * file is loaded at once.
 *
 *   node host.js             needs the Studio set up: npm install and npm run build in editor/
 *
 * The Studio is in this repository and not in the npm package. An application of your own names
 * the folder it has the Studio in.
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script') and require('@mchiver/basic-script/adapter')
const BasicScript = require('../../../index.js');
const adapter = require('../../../adapter.js');

const FOLDER = path.join(__dirname, 'scripts');
const STUDIO = path.join(__dirname, '..', '..', '..', 'editor');

/* What the thermostat measures, one value every three seconds, round and round. */
const MEASURED = [19.5, 18.2, 17.4, 17.9, 19.1, 20.6, 21.3, 20.8];

/* The thermostat, as in ../thermostat: properties, two methods, and the event Measured. */
const listeners = [];
const thermostat = {
  Temperature: 0,
  Heating: false,
  Target: 20,
  Switch: function (on) {
    thermostat.Heating = on === true;
    console.log('  heating ' + (thermostat.Heating ? 'ON' : 'off'));
  },
  Log: function (text) { console.log('  rule: ' + text); },
  [BasicScript.hostListen]: function (event, callback) {
    if (event.toLowerCase() !== 'measured') return BasicScript.noSuchMember;
    listeners.push(callback);
    return function () { listeners.splice(listeners.indexOf(callback), 1); };
  }
};

/*
 * The world: what the application hands its scripts, described for the Studio. The engine needs
 * none of it. The Studio completes "Thermostat." from it, shows the descriptions, and underlines
 * a member that is not there.
 */
const WORLD = {
  globals: [{ name: 'Thermostat', type: 'ThermostatDevice', description: 'The thermostat of the house.' }],
  types: [{
    name: 'ThermostatDevice',
    description: 'A thermostat: it measures, and it switches the heating.',
    members: [
      { name: 'Temperature', type: 'Double', readOnly: true, description: 'The last measurement, in degrees.' },
      { name: 'Heating', type: 'Boolean', readOnly: true, description: 'Whether the heating is on.' },
      { name: 'Target', type: 'Double', description: 'The temperature that is wanted.' },
      { name: 'Switch', kind: 'method', params: ['isOn As Boolean'], description: 'Switches the heating on or off.' },
      { name: 'Log', kind: 'method', params: ['text As String'], description: 'Writes a line into the log of the application.' },
      { name: 'Measured', kind: 'event', params: ['degrees As Double'], description: 'Raised with every measurement.' }
    ]
  }]
};

function newRuntime(globals) {
  return new BasicScript.Runtime({
    maxSteps: 100000,
    globals: globals,
    host: { print: function (line) { console.log('  script: ' + line); } }
  });
}

/* The scripts of the folder in a new Runtime, started: what the application runs from now on. */
async function load() {
  const runtime = newRuntime({ Thermostat: thermostat });
  fs.readdirSync(FOLDER).filter(function (name) { return /\.bas$/i.test(name); }).sort().forEach(function (name) {
    // A script's name is its path within the folder: the Studio finds the file by it.
    runtime.load(BasicScript.compile(fs.readFileSync(path.join(FOLDER, name), 'utf8'), { name: name }));
  });
  runtime.link();
  const before = listeners.splice(0);       // the new scripts say afresh what they listen to
  try {
    await runtime.run();
    if (runtime.has('Started')) await runtime.call('Started', []);
  } catch (error) {
    listeners.push.apply(listeners, before);
    throw error;                            // the Studio shows it to whoever saved, and the old scripts stay
  }
  return runtime;
}

/* For text the Studio runs without saving it: a thermostat that switches nothing. */
function createRuntime() {
  const pretend = {
    Temperature: thermostat.Temperature, Heating: false, Target: 20,
    Switch: function () {}, Log: function () {},
    [BasicScript.hostListen]: function () { return function () {}; }
  };
  return newRuntime({ Thermostat: pretend });
}

async function main() {
  if (!fs.existsSync(path.join(STUDIO, 'node_modules', 'electron'))) {
    console.log('The Studio is not set up. In ' + STUDIO + ': npm install, then npm run build.');
    return;
  }
  const runtime = await load();

  // The application's end of the pipe. From here on the Studio sees every run of the Runtime.
  const link = await adapter.listen({
    path: adapter.pipeName(),
    runtime: runtime,
    name: 'Thermostat',
    version: '1',
    folder: FOLDER,
    world: WORLD,
    createRuntime: createRuntime,
    reload: async function (names) {
      console.log('  saved in the Studio: ' + names.join(', ') + '; loading the rules again');
      return load();                        // the Runtime that is given back becomes the live one
    }
  });

  // The Studio, started on the pipe. tools/start.js builds it first if need be.
  const studio = spawn(process.execPath, [path.join(STUDIO, 'tools', 'start.js'), '--pipe', link.path], { stdio: 'inherit' });
  console.log('The Studio opens on ' + FOLDER + '. Close it to end.');

  let at = 0;
  const timer = setInterval(async function () {
    const degrees = MEASURED[at % MEASURED.length];
    at += 1;
    console.log(degrees.toFixed(1) + ' degrees');
    thermostat.Temperature = degrees;
    for (const listener of listeners.slice()) {
      try {
        // While the Studio holds the script at a breakpoint, this waits, and the timer goes on.
        await listener(degrees);
      } catch (error) {
        console.log('  the rule failed: ' + error.message);
      }
    }
  }, 3000);

  studio.on('exit', async function () {
    clearInterval(timer);
    await link.close();
    process.exit(0);
  });
}

main();
