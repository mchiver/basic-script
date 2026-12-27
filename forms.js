/*
 * The forms runtime under Node:  const forms = require('@mchiver/basic-script/forms').create();
 *
 * The forms runtime is plain scripts in forms/ that add to the engine's namespace, as the
 * engine's own files do (forms/forms.js says how it is used). A browser loads them with
 * script tags after the engine, in the order of FILES. Under Node this file runs them in
 * that order, each with the engine's namespace in place of globalThis, as index.js does
 * for the engine, so that nothing is added to the globals of the program.
 *
 * What is exported is BasicScript.forms (create, and the model), with FOLDER, the folder
 * the files are in, beside FILES.
 *
 * The engine itself does not load this: a program that has no forms never pays for them.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BasicScript = require('./index.js');

const FOLDER = path.join(__dirname, 'forms');
const FILES = ['model.js', 'palette.js', 'grid.js', 'view.js', 'forms.js'];

if (!BasicScript.forms || !BasicScript.forms.create) {
  const root = { BasicScript: BasicScript };
  FILES.forEach(function (file) {
    const full = path.join(FOLDER, file);
    const run = vm.compileFunction(fs.readFileSync(full, 'utf8'), ['globalThis'], { filename: full });
    run.call(root, root);
  });
}

BasicScript.forms.FOLDER = FOLDER;

module.exports = BasicScript.forms;
