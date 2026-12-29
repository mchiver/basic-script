/*
 * Automation: an application that drives an object of a script from outside. It makes a robot of
 * the script's class, asks the engine what the robot offers, shows that as a menu, and calls what
 * is chosen. The script says which of its Subs are meant for this with the word Automatable.
 * Run it with: node host.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
// In a project of your own: require('@mchiver/basic-script')
const BasicScript = require('../../../index.js');

/* What a person would choose from the menu, one after the other. */
const CHOSEN = ['Forward', 'Forward', 'TurnRight', 'Forward', 'Home'];

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    host: { print: function (line) { console.log('    robot: ' + line); } }
  });
  const file = path.join(__dirname, 'scripts', 'Robot.bas');
  runtime.load(BasicScript.compile(fs.readFileSync(file, 'utf8'), { name: 'Robot.bas' }));
  await runtime.run();

  // New Robot("Robbie"), made by the application. What comes back stands for the script's object.
  const robot = await runtime.create('Robot', ['Robbie']);

  // What the object has, as plain data: its public members, and its Automatable Subs whatever their access.
  const members = runtime.members(robot);
  console.log('Members of the robot:');
  members.forEach(function (m) {
    console.log('  ' + m.kind + ' ' + m.name + (m.isAutomatable ? '   (automatable, ' + m.access + ')' : ''));
  });

  // The menu is the Subs the script's author meant to be called from outside.
  const menu = members.filter(function (m) { return m.isAutomatable; }).map(function (m) { return m.name; });
  console.log('Menu: ' + menu.join(' | '));

  const where = async function () {
    // Properties are read by name; runtime.set assigns one.
    return (await runtime.get(robot, 'X')) + ', ' + (await runtime.get(robot, 'Y')) + ' facing ' + (await runtime.get(robot, 'Facing'));
  };

  await runtime.set(robot, 'Stride', 2);
  console.log('Start: ' + await where());
  for (const choice of CHOSEN) {
    await runtime.invoke(robot, choice, []);
    console.log('  ' + choice + ' -> ' + await where());
  }

  // A private Sub that is not Automatable stays out of reach, as it does for other code of the script.
  try {
    await runtime.invoke(robot, 'Recalibrate', []);
  } catch (error) {
    if (!(error instanceof BasicScript.RuntimeError)) throw error;
    console.log('Recalibrate is not offered: error ' + error.number);
  }
}

main();
