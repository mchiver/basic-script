'use strict';

/*
 * The gate: the engine carries a question from an object of the host to the host itself.
 * An object that is about to act outside the script calls Runtime.ask(kind, target), the engine
 * asks host.allow, and the script waits for the answer. The engine has no such objects of its
 * own (files, programs and the web are in the repository basic-script-access): the Door of
 * these tests stands for one.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript } = require('./helpers/basic');

const SOURCE = [
  'Function Go(what)',
  '  Go = Door.Open(what)',
  'End Function',
  'Function Careful(what)',
  '  On Error Resume Next',
  '  Door.Open what',
  '  Careful = Err.Number & " " & Err.Description',
  'End Function'
].join('\n');

/**
 * A Runtime with one object behind the gate: Door.Open(what) asks, then answers "opened <what>".
 * answer is what host.allow gives (a function is called with the act); undefined leaves the host without a gate.
 */
function door(answer, options) {
  const made = { asked: [], opened: [] };
  const host = {};
  if (answer !== undefined) {
    host.allow = function (act) {
      made.asked.push(act.kind + ' ' + act.target);
      return typeof answer === 'function' ? answer(act) : answer;
    };
  }
  made.runtime = new BasicScript.Runtime(Object.assign({ maxSteps: 200000, host: host }, options || {}));
  made.runtime.setGlobal('Door', {
    Open: function (what) {
      return made.runtime.ask('door.open', what).then(function () {
        made.opened.push(what);
        return 'opened ' + what;
      });
    }
  });
  made.runtime.load(BasicScript.compile(SOURCE, { name: 'Act.bas' }));
  return made;
}

async function fails(promise, number, pattern) {
  await assert.rejects(promise, function (error) {
    assert.ok(error instanceof BasicScript.RuntimeError, String(error));
    assert.equal(error.number, number, error.message);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

test('the host is asked what, on what, and from where, and true lets the act go on', async function () {
  const acts = [];
  const made = door(function (act) { acts.push(act); return true; });
  assert.equal(await made.runtime.call('Go', ['the cellar']), 'opened the cellar');
  assert.deepEqual(acts, [{ kind: 'door.open', target: 'the cellar', script: 'Act.bas', line: 2 }]);
  assert.deepEqual(made.opened, ['the cellar']);
});

test('anything but true refuses, with error 70, and the act is not done', async function () {
  const answers = [false, undefined, null, 1, 'yes', {}, Promise.resolve(false), Promise.resolve('true')];
  for (const answer of answers) {
    const made = door(function () { return answer; });
    await fails(made.runtime.call('Go', ['x']), 70, /^Permission denied: door\.open x$/);
    assert.deepEqual(made.opened, [], String(answer));
  }
  const slow = door(function () { return new Promise(function (resolve) { setTimeout(resolve, 20, true); }); });
  assert.equal(await slow.runtime.call('Go', ['x']), 'opened x');
});

test('a host that gives no gate has none: everything proceeds, and nobody is asked', async function () {
  const made = door(undefined);
  assert.equal(await made.runtime.call('Go', ['x']), 'opened x');
  assert.deepEqual(made.opened, ['x']);
  const bare = new BasicScript.Runtime({});
  await bare.ask('door.open', 'x');
});

test('a gate that fails refuses', async function () {
  const thrown = door(function () { throw new Error('no window to ask in'); });
  await fails(thrown.runtime.call('Go', ['x']), 70, /the host could not answer \(no window to ask in\)/);
  const rejected = door(function () { return Promise.reject(new Error('closed')); });
  await fails(rejected.runtime.call('Go', ['x']), 70, /closed/);
  assert.deepEqual(thrown.opened.concat(rejected.opened), []);
});

test('a refusal is an error a script can handle, and the host is asked every time', async function () {
  let count = 0;
  const made = door(function () { count++; return count === 2; });
  assert.equal(await made.runtime.call('Careful', ['a']), '70 Permission denied: door.open a');
  assert.equal(await made.runtime.call('Go', ['b']), 'opened b');
  await fails(made.runtime.call('Go', ['b']), 70);
  assert.deepEqual(made.asked, ['door.open a', 'door.open b', 'door.open b']);
});

test('the time a script waits for the answer does not count against its limit of time', async function () {
  const patient = door(function () { return new Promise(function (resolve) { setTimeout(resolve, 300, true); }); }, { maxMs: 100 });
  assert.equal(await patient.runtime.call('Go', ['x']), 'opened x');

  // The act itself still counts: one that never ends is ended by the limit.
  const made = door(true, { maxMs: 100 });
  made.runtime.setGlobal('Door', {
    Open: function (what) { return made.runtime.ask('door.open', what).then(function () { return new Promise(function () {}); }); }
  });
  await fails(made.runtime.call('Go', ['x']), 1002);
});

test('asked from outside any script, the gate is told no script and no line', async function () {
  const acts = [];
  const runtime = new BasicScript.Runtime({ host: { allow: function (act) { acts.push(act); return true; } } });
  await runtime.ask('door.open', 'x');
  assert.deepEqual(acts, [{ kind: 'door.open', target: 'x', script: undefined, line: undefined }]);
});
