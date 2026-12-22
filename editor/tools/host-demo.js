#!/usr/bin/env node
/*
 * A small application with scripts, to try the editor connected to a host. It loads demo/*.bas,
 * launches the editor on a pipe, and raises its button's Click each time Enter is pressed.
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BasicScript = require('../../index.js');
const adapter = require('../../adapter.js');

const root = path.resolve(__dirname, '..');
const folder = path.join(root, 'demo');

/* A host object with one event. */
let click = null;
const OkButton = {
  [BasicScript.hostListen]: function (event, callback) {
    if (event.toLowerCase() !== 'click') return BasicScript.noSuchMember;
    click = callback;
    return function () { click = null; };
  }
};

/* For text the editor sends to run: a button of its own, so that the live one keeps its handler. */
function createRuntime() {
  const button = { [BasicScript.hostListen]: () => () => {} };
  return new BasicScript.Runtime({ host: { print: (line) => console.log('unsaved: ' + line) }, globals: { OkButton: button } });
}

async function main() {
  const runtime = new BasicScript.Runtime({ host: { print: (line) => console.log('script: ' + line) }, globals: { OkButton } });
  const files = fs.readdirSync(folder).filter((name) => name.endsWith('.bas'));
  files.forEach((name) => runtime.load(BasicScript.compile(fs.readFileSync(path.join(folder, name), 'utf8'), { name })));
  await runtime.run();

  const link = await adapter.listen({
    path: adapter.pipeName(), runtime, createRuntime, name: 'Demo', version: '1',
    source: { kind: 'folder', path: folder },
    world: { globals: [{ name: 'OkButton', description: 'The demo button. Its event is Click.' }] }
  });
  /* start.js builds first, and sees to Electron's sandbox. */
  const args = [path.join(__dirname, 'start.js'), '--pipe', link.path].concat(process.argv.slice(2));
  const editor = spawn(process.execPath, args, { stdio: 'inherit' });
  console.log('Press Enter here to click the button. Close the editor to end.');
  process.stdin.on('data', () => {
    if (click) Promise.resolve(click()).catch((error) => console.log('script failed: ' + error.message));
  });
  editor.on('exit', async () => {
    await link.close();
    process.exit(0);
  });
}

main();
