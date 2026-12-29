/*
 * A shop's till that lets a script report on the day's sales. The sales are the application's own
 * records, and a report must not be able to change them: so the script is handed a frozen copy.
 * The second half shows what happens when it is handed the records themselves.
 * Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

/* The application's records. */
const sales = [
  { Item: 'tea', Quantity: 3, Price: 2.5 },
  { Item: 'cake', Quantity: 1, Price: 4.25 },
  { Item: 'coffee', Quantity: 4, Price: 3 },
  { Item: 'tea', Quantity: 2, Price: 2.5 }
];

async function report(label, today) {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    // What the scripts see by name. Here: the day, whichever way it was handed over.
    globals: { Today: today },
    host: { print: function (line) { console.log('  ' + line); } }
  });
  const file = path.join(__dirname, 'scripts', 'Report.bas');
  runtime.load(BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: 'Report.bas' }));
  await runtime.run();

  console.log(label);
  // An argument of a call can be handed over the same way as a global.
  await runtime.call('Report', [BasicScript.data({ Shop: 'The Corner Cafe', Currency: 'EUR' })]);
  await runtime.call('Tamper', []);
}

async function main() {
  // BasicScript.data gives a copy that a script can read and can neither change nor call:
  // objects and arrays are copied and frozen all the way down, and functions are left out.
  await report('Handed over with BasicScript.data:', BasicScript.data({ Date: '2027-02-15', Sales: sales }));
  console.log('  the till still has ' + sales[0].Quantity + ' ' + sales[0].Item + ' in its first sale');

  // The records themselves: every member is within the script's reach, to read and to change.
  await report('Handed over as they are:', { Date: '2027-02-15', Sales: sales });
  console.log('  the till now has ' + sales[0].Quantity + ' ' + sales[0].Item + ' in its first sale');
}

main();
