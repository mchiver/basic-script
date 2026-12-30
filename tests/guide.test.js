'use strict';

/*
 * Runs the examples of the guide (docs/guide/*.md): every program a page marks with
 * ```js run or ```vb run is run, and must print exactly what the ```text block after it
 * says; every program with forms a page marks with ```vb forms must load and start without
 * an error. tests/helpers/guide.js has the conventions.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const guide = require('./helpers/guide.js');

test('the guide has programs to run', function () {
  let count = 0;
  guide.pages().forEach(function (page) { count += guide.programs(page).length; });
  assert.ok(count >= 1);
});

guide.pages().forEach(function (page) {
  guide.programs(page).forEach(function (program) {
    if (program.kind === 'forms') {
      test('docs/guide/' + page + ', line ' + program.line + ': the program with forms loads and starts', async function () {
        assert.deepEqual(await guide.runForms(program), []);
      });
      return;
    }
    test('docs/guide/' + page + ', line ' + program.line + ': the program prints what the page says', function () {
      assert.notEqual(program.expected, undefined, 'a ```text block with the output follows the program');
      if (program.kind === 'basic') {
        assert.equal(guide.runBasic(program).output, program.expected);
        return;
      }
      const result = guide.run(program);
      assert.equal(result.errors, '');
      assert.equal(result.status, 0);
      assert.equal(result.output, program.expected);
    });
  });
});
