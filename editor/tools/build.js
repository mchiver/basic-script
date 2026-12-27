#!/usr/bin/env node
/*
 * Builds renderer/dist/ from the sources:
 *
 *   engine.js     the nine engine files of the repository, joined in load order (they are plain scripts)
 *   forms.js      the forms runtime of the repository, joined in load order, after the engine
 *   lang.js       what an editor knows of the language: lang/*.js, after the engine
 *   worker.js     the engine and src/worker.js: where programs run, so that the window never waits for one
 *   run.js        src/run-forms.js and src/worker.js: where a program with forms runs, after engine.js and forms.js
 *   forms.css     the look of forms, for the windows of the desktop's forms
 *   renderer.js   src/studio.js, the workbench and CodeMirror, bundled
 *   runner.js     src/runner.js, the Runner's window
 *
 * and web/dist/, the library for a web page: engine.js, forms.js, forms.css, lang.js, worker.js and run.js as above, and
 * basic-editor.js (src/web.js) in the place of renderer.js.
 *
 * The engine and the forms runtime are read from the repository (../engine, ../forms), not from npm:
 * the editor is a part of it.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'renderer', 'dist');
const BASIC = require(path.join(ROOT, '..', 'index.js'));
const FORMS = require(path.join(ROOT, '..', 'forms.js'));
const LANG = ['help', 'outline', 'assist', 'writing', 'refactor', 'design'];

function join(files) {
  return files.map(function (file) { return fs.readFileSync(file, 'utf8'); }).join('\n;\n');
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  const engine = join(BASIC.FILES.map(function (name) { return path.join(BASIC.FOLDER, name); }));
  fs.writeFileSync(path.join(DIST, 'engine.js'), engine);
  // The forms runtime, after the engine as the engine's files are: the Studio takes the default palette from it.
  fs.writeFileSync(path.join(DIST, 'forms.js'), join(FORMS.FILES.map(function (name) { return path.join(FORMS.FOLDER, name); })));
  fs.writeFileSync(path.join(DIST, 'lang.js'), join(LANG.map(function (name) { return path.join(ROOT, 'lang', name + '.js'); })));
  fs.writeFileSync(path.join(DIST, 'worker.js'), engine + '\n;\n' + fs.readFileSync(path.join(ROOT, 'src', 'worker.js'), 'utf8'));
  // Where a program with forms runs (renderer/run.html): its seat in a window, then what runs a program, and the look of forms.
  fs.writeFileSync(path.join(DIST, 'run.js'), join([path.join(ROOT, 'src', 'run-forms.js'), path.join(ROOT, 'src', 'worker.js')]));
  fs.copyFileSync(path.join(FORMS.FOLDER, 'forms.css'), path.join(DIST, 'forms.css'));
  esbuild.buildSync({
    absWorkingDir: ROOT, entryPoints: ['src/studio.js'], outfile: 'renderer/dist/renderer.js',
    bundle: true, loader: { '.css': 'text' }, format: 'iife', target: 'chrome140', charset: 'utf8', sourcemap: true, logLevel: 'warning'
  });
  esbuild.buildSync({
    absWorkingDir: ROOT, entryPoints: ['src/runner.js'], outfile: 'renderer/dist/runner.js',
    bundle: true, format: 'iife', target: 'chrome140', charset: 'utf8', sourcemap: true, logLevel: 'warning'
  });
  fs.writeFileSync(path.join(DIST, 'engine-version.json'), JSON.stringify({ version: BASIC.version }) + '\n');
  const web = path.join(ROOT, 'web', 'dist');
  fs.rmSync(web, { recursive: true, force: true });
  fs.mkdirSync(web, { recursive: true });
  ['engine.js', 'forms.js', 'forms.css', 'lang.js', 'worker.js', 'run.js'].forEach(function (name) { fs.copyFileSync(path.join(DIST, name), path.join(web, name)); });
  esbuild.buildSync({
    absWorkingDir: ROOT, entryPoints: ['src/web.js'], outfile: 'web/dist/basic-editor.js',
    bundle: true, loader: { '.css': 'text' }, format: 'iife', target: 'chrome110', charset: 'utf8', sourcemap: true, logLevel: 'warning'
  });
}

build();
console.log('built renderer/dist and web/dist');
