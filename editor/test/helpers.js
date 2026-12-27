'use strict';

/* What the tests share: the engine and the language service loaded under Node, and the editor's own modules as CommonJS. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const BasicScript = require(path.join(ROOT, '..', 'index.js'));
require(path.join(ROOT, '..', 'forms.js'));               // the forms runtime, added to the namespace as a script tag does

/** The language service (lang/*.js) added to the namespace the engine made, as the browser does with script tags. */
function loadLanguageService() {
  if (BasicScript.Project) return BasicScript;
  const root = { BasicScript };
  ['help', 'outline', 'assist', 'writing', 'refactor', 'design'].forEach(function (name) {
    const file = path.join(ROOT, 'lang', name + '.js');
    vm.compileFunction(fs.readFileSync(file, 'utf8'), ['globalThis'], { filename: file }).call(root, root);
  });
  return BasicScript;
}

/** One of src/*.js, which are modules, as an object. */
function loadModule(name) {
  globalThis.BasicScript = loadLanguageService();       // the modules find the engine where a browser puts it
  const code = esbuild.buildSync({ absWorkingDir: ROOT, entryPoints: ['src/' + name + '.js'], bundle: true, format: 'cjs', write: false, platform: 'node' }).outputFiles[0].text;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, require);
  return module.exports;
}

module.exports = { ROOT, BasicScript, loadLanguageService, loadModule };
