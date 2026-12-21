#!/usr/bin/env node
/*
 * Builds, then starts the editor. On Linux, Electron refuses to start unless its chrome-sandbox helper is
 * owned by root with mode 4755 (a "sudo chown root ... && sudo chmod 4755 ..." that npm cannot do). When it is
 * not, the editor is started with --no-sandbox and says so; the window itself still runs sandboxed (see main.js).
 */
'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
require('./build.js');

const electron = require('electron');
const args = [root].concat(process.argv.slice(2));
if (process.platform === 'linux') {
  const helper = path.join(path.dirname(electron), 'chrome-sandbox');
  let ok = false;
  try {
    const stat = fs.statSync(helper);
    ok = stat.uid === 0 && (stat.mode & 0o4755) === 0o4755;
  } catch (error) { /* not there */ }
  if (!ok) {
    console.warn('Electron\'s chrome-sandbox is not set up (owner root, mode 4755), so starting with --no-sandbox.\n  To fix: sudo chown root ' + helper + ' && sudo chmod 4755 ' + helper);
    args.push('--no-sandbox');
  }
}
process.exit(spawnSync(electron, args, { stdio: 'inherit' }).status || 0);
