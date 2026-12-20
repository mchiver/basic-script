/*
 * The way in under Node:  const BasicScript = require('basic-script');
 *
 * The engine is nine plain scripts that attach to one namespace object (see engine/basic.js
 * for what each file holds). A browser loads them with script tags, in the order of FILES,
 * and finds the namespace on globalThis. Under Node this file runs them in that order and
 * hands each a root of its own in place of globalThis, so that the namespace is what
 * require returns and nothing is added to the globals of the program that requires it.
 *
 * The files run in the program's own realm, not in a separate context: the arrays, errors
 * and promises the engine gives back are then the program's own kinds, and the objects a
 * host hands to scripts are read the way the engine's tests read them.
 *
 * What is exported is the namespace itself (compile, Runtime, CompileError, RuntimeError,
 * and the rest), with three additions. Two are for hosts that serve the files to a browser:
 *
 *   FILES      the names of the engine files, in load order
 *   FOLDER     the folder they are in
 *
 * and one is for what is built on the language and wants real scripts to test against:
 *
 *   PROGRAMS   the folder of the conformance programs (.bas files, in subfolders)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['basic.js', 'lexer.js', 'parser.js', 'builtins.js', 'classes.js', 'compiler.js', 'host.js', 'objects.js', 'vm.js'];
const FOLDER = path.join(__dirname, 'engine');

const root = {};

FILES.forEach(function (file) {
  const full = path.join(FOLDER, file);
  /* Each file ends by calling itself with globalThis; inside this function that name is the root above. */
  const run = vm.compileFunction(fs.readFileSync(full, 'utf8'), ['globalThis'], { filename: full });
  run.call(root, root);
});

const namespace = root.BasicScript;
namespace.FILES = FILES.slice();
namespace.FOLDER = FOLDER;
namespace.PROGRAMS = path.join(__dirname, 'tests', 'conformance');

module.exports = namespace;
