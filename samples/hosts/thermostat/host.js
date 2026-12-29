/*
 * A thermostat whose rules are a script. The application owns the thermostat: it measures, and it
 * switches the heating. When to switch is decided by scripts/Rules.bas, which the application hands
 * the thermostat as an object, with an event for each measurement. Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

/* What the thermostat measures in this sample, one value for each quarter of an hour. */
const MEASURED = [19.5, 18.2, 17.4, 17.9, 19.1, 20.6, 21.3, 20.8];

/*
 * The object the script sees as "Thermostat". Its plain members are properties a script reads and
 * sets, its functions are methods a script calls, and hostListen is how a script hears its events:
 * the engine calls it when a script takes the object into a WithEvents variable.
 */
function makeThermostat() {
  const listeners = [];
  const thermostat = {
    Temperature: 0,
    Heating: false,
    Target: 20,
    Switch: function (on) {
      thermostat.Heating = on === true;
      console.log('  heating ' + (thermostat.Heating ? 'ON' : 'off'));
    },
    Log: function (text) {
      console.log('  rule: ' + text);
    },
    [BasicScript.hostListen]: function (event, callback) {
      if (event.toLowerCase() !== 'measured') return BasicScript.noSuchMember;
      listeners.push(callback);
      // What is given back takes the listener away again.
      return function () { listeners.splice(listeners.indexOf(callback), 1); };
    }
  };
  /* The application's own side, which no script sees: a new measurement, told to whoever listens. */
  const measure = async function (degrees) {
    thermostat.Temperature = degrees;
    for (const listener of listeners.slice()) await listener(degrees);
  };
  return { thermostat, measure };
}

async function main() {
  const { thermostat, measure } = makeThermostat();
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    globals: { Thermostat: thermostat },
    host: { print: function (line) { console.log('  script: ' + line); } }
  });

  const file = path.join(__dirname, 'scripts', 'Rules.bas');
  runtime.load(BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: 'Rules.bas' }));
  await runtime.run();

  // A procedure the application calls if the script has it.
  if (runtime.has('Started')) await runtime.call('Started', []);

  for (const degrees of MEASURED) {
    console.log(degrees.toFixed(1) + ' degrees');
    try {
      await measure(degrees);
    } catch (error) {
      // A script that fails must not stop the thermostat.
      if (!(error instanceof BasicScript.RuntimeError)) throw error;
      console.log('  the rule failed at line ' + error.line + ': ' + error.message);
    }
  }
  console.log('The heating is ' + (thermostat.Heating ? 'on' : 'off') + ' at the end.');
}

main();
