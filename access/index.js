/*
 * BasicScript access, under Node:  const access = require('basic-script/access');
 *
 * What lets scripts reach outside themselves: files, programs and the internet. It is apart
 * from the engine, and a host offers of it what it chooses:
 *
 *   access.install(runtime, { files: { folder: '...' }, programs: { folder: '...' }, web: true });
 *
 * gives the scripts of that Runtime the objects Files, Programs and Web: each one that is named,
 * with its options or with true. One that is not named is not there. Or a host makes the
 * objects itself and hands them over under names of its choosing:
 *
 *   access.files(runtime, options)       Read, Write                  (access/node.js)
 *   access.programs(runtime, options)    Run                          (access/node.js)
 *   access.web(runtime, options)         Get, Post                    (access/web.js)
 *
 * None of them does anything before the gate has allowed it: the host is asked through
 * host.allow of the Runtime (see Runtime.ask), and a host without allow refuses everything.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BasicScript = require('..');
const node = require('./node');

/* web.js is a plain script that attaches to the namespace, as the engine's files are. */
if (!BasicScript.access || !BasicScript.access.web) {
  const full = path.join(__dirname, 'web.js');
  const run = vm.compileFunction(fs.readFileSync(full, 'utf8'), ['globalThis'], { filename: full });
  const root = { BasicScript: BasicScript };
  run.call(root, root);
}

const web = BasicScript.access.web;

function optionsOf(value) {
  return value === true ? {} : value;
}

/** Gives a Runtime the objects that are named in what: files, programs, web, each true or its options. */
function install(runtime, what) {
  const chosen = what || {};
  if (chosen.files) runtime.setGlobal('Files', node.files(runtime, optionsOf(chosen.files)));
  if (chosen.programs) runtime.setGlobal('Programs', node.programs(runtime, optionsOf(chosen.programs)));
  if (chosen.web) runtime.setGlobal('Web', web(runtime, optionsOf(chosen.web)));
  return runtime;
}

module.exports = { files: node.files, programs: node.programs, web: web, install: install };
