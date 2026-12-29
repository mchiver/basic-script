/*
 * The samples of samples/ are kept working: each program in the language alone and each host with
 * an expected.txt is run as its README says, and what it prints is compared with that file. The
 * programs with forms are loaded and started under the forms runtime, with nothing drawn.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const BasicScript = require('..');

const ROOT = path.join(__dirname, '..');
const SAMPLES = path.join(ROOT, 'samples');

/** The folders of one kind of sample, by name. */
function samplesOf(kind) {
  const folder = path.join(SAMPLES, kind);
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(function (name) { return fs.statSync(path.join(folder, name)).isDirectory(); }).sort();
}

/** The script files of a sample, in the order of their names: the order they are loaded in. */
function scriptsOf(folder) {
  return fs.readdirSync(folder).filter(function (name) { return /\.bas$/i.test(name); }).sort();
}

function expected(folder) {
  return fs.readFileSync(path.join(folder, 'expected.txt'), 'utf8');
}

samplesOf('language').forEach(function (name) {
  test('samples/language/' + name + ' prints what its expected.txt says', function () {
    const folder = path.join(SAMPLES, 'language', name);
    const files = scriptsOf(folder).map(function (file) { return path.join(folder, file); });
    const printed = execFileSync(process.execPath, [path.join(ROOT, 'bin', 'basic.js'), '--call', 'Main'].concat(files), { encoding: 'utf8' });
    assert.equal(printed, expected(folder));
    assert.ok(fs.existsSync(path.join(folder, 'README.md')), 'it says what it shows');
  });
});

samplesOf('hosts').forEach(function (name) {
  const folder = path.join(SAMPLES, 'hosts', name);
  /* A host for a browser, or one that waits for a person, has no expected.txt and is run by hand. */
  if (!fs.existsSync(path.join(folder, 'expected.txt'))) return;
  test('samples/hosts/' + name + ' prints what its expected.txt says', function () {
    const printed = execFileSync(process.execPath, [path.join(folder, 'host.js')], { encoding: 'utf8' });
    assert.equal(printed, expected(folder));
    assert.ok(fs.existsSync(path.join(folder, 'README.md')), 'it says what it shows');
  });
});

samplesOf('forms').forEach(function (name) {
  test('samples/forms/' + name + ' loads, and its Main shows a form', async function () {
    const folder = path.join(SAMPLES, 'forms', name);
    const forms = require('../forms.js').create();
    const shown = [];
    forms.controls.on('show', function (form) { shown.push(form.Name); });
    const runtime = forms.runtime({ maxSteps: 1000000, host: { print: function () {} } });
    scriptsOf(folder).forEach(function (file) {
      runtime.load(BasicScript.compile(fs.readFileSync(path.join(folder, file), 'utf8'), { name: file }));
    });
    runtime.link();
    await runtime.run();
    await runtime.call('Main', []);
    assert.ok(shown.length > 0, 'a form was shown');
    assert.ok(fs.existsSync(path.join(folder, 'README.md')), 'it says what it shows');
  });
});

test('samples/README.md lists every sample', function () {
  const listed = fs.readFileSync(path.join(SAMPLES, 'README.md'), 'utf8');
  ['language', 'forms', 'hosts'].forEach(function (kind) {
    samplesOf(kind).forEach(function (name) {
      assert.ok(listed.includes('`' + kind + '/' + name + '`'), kind + '/' + name + ' is in the table');
    });
  });
});
