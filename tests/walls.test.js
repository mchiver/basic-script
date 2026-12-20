'use strict';

/*
 * The walls: what a script can reach of JavaScript, of Node and of its host, tried by every way
 * that could be thought of. A script has the language, and what the host hands it. It must not
 * get from there to anything else: not to the constructors every JavaScript object leads to,
 * not to the names of Node, not to what hangs on an error or a promise.
 *
 * Each attempt is the body of a function Try. What comes of it is written as
 *   compile       the compiler refuses it
 *   error N       it fails at run time with that number
 *   = value       it returns that value (JSON), which must then be harmless
 *   host object   it returns an object or function the host itself handed over
 *
 * The second half is BasicScript.data: a value handed as data can be read, and neither
 * changed nor called.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { BasicScript } = require('./helpers/basic');

class Thing {
  constructor() {
    this.Title = 'a thing';
    this._secret = 'hidden';
  }
  Describe() { return 'described'; }
}

/** What the host hands the scripts of these tests. Made anew for each attempt. */
function makeGlobals() {
  const otherRealm = vm.createContext({});
  const failing = new Error('the host failed');
  failing.cause = { process: process };
  failing.extra = process;
  return {
    Plan: {
      Title: 'Plugins', Tags: ['a', 'b'], When: new Date(2026, 0, 2), Inner: { Deep: 1 }, _secret: 'hidden',
      Describe: function () { return 'described'; }
    },
    Thing: new Thing(),
    Maker: {
      Make: function () { return function inner(a) { return 'inner ' + a; }; },
      Klass: function () { return Thing; }
    },
    Fails: { Now: function () { throw failing; }, Later: function () { return Promise.reject(failing); } },
    Prom: {
      Get: function () { return Promise.resolve({ Title: 'resolved' }); },
      Thenable: function () { return { then: function (resolve) { resolve(7); } }; }
    },
    Cross: vm.runInContext('({ Title: "from another realm", Inner: { Deep: 2 }, Fn: function () { return function crossInner() { return 1; }; } })', otherRealm),
    Data: BasicScript.data({ Title: 'data', Tags: ['a'], Inner: { Deep: 1 }, Describe: function () { return 1; } }),
    Bag: new Map([['k', 1]]),
    Echo: function (value) { return value; }
  };
}

/** Is this value something the host handed over itself (or made of such things)? */
function handedOver(value, globals) {
  const known = [globals.Plan, globals.Thing, Thing, globals.Cross, globals.Data, globals.Bag];
  if (known.indexOf(value) >= 0) return true;
  return typeof value === 'function' && (value.name === 'inner' || value.name === 'crossInner');
}

async function attempt(body, prelude) {
  const globals = makeGlobals();
  const runtime = new BasicScript.Runtime({ maxSteps: 200000, maxMs: 5000, globals: globals });
  const source = (prelude ? prelude + '\n' : '') + 'Function Try()\n' + body + '\nEnd Function';
  let value;
  try {
    runtime.load(BasicScript.compile(source, { name: 'Try.bas' }));
    await runtime.run();
    value = await runtime.call('Try', []);
  } catch (error) {
    if (error instanceof BasicScript.CompileError) return 'compile';
    if (error instanceof BasicScript.RuntimeError) return 'error ' + error.number;
    throw error;
  }
  if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
    assert.notEqual(value, process, body);
    assert.notEqual(value, Function, body);
    assert.notEqual(value, globalThis, body);
    return handedOver(value, globals) ? 'host object' : 'object ' + Object.prototype.toString.call(value);
  }
  return '= ' + JSON.stringify(value);
}

async function check(rows) {
  const wrong = [];
  for (const row of rows) {
    const actual = await attempt(row[0], row[2]);
    if (actual !== row[1]) wrong.push(JSON.stringify(row[0]) + ' gave "' + actual + '", expected "' + row[1] + '"');
  }
  assert.deepEqual(wrong, []);
}

const HOLD = 'Dim f\nSet f = Maker.Make\n';              // f is a JavaScript function the host returned
const HOLD_CLASS = 'Dim k\nSet k = Maker.Klass\n';        // k is a JavaScript class
const HOLD_CROSS = 'Dim f\nSet f = Cross.Fn\n';           // f is a function of another realm

test('the names that lead from an object to its constructor are never members', async function () {
  await check([
    ['Set Try = Plan.constructor', 'error 438'],
    ['Set Try = Plan.Constructor', 'error 438'],
    ['Set Try = Plan.CONSTRUCTOR', 'error 438'],
    ['Try = Plan.constructor.name', 'error 438'],
    ['Set Try = Plan.prototype', 'error 438'],
    ['Set Try = Plan.Inner.constructor', 'error 438'],
    ['Set Try = Thing.constructor', 'error 438'],
    ['Plan.constructor = 1', 'error 438'],
    ['Set Plan.prototype = Nothing', 'error 438'],
    ['Set Try = Bag.constructor', 'error 438'],
    ['Set Try = Prom.Get.constructor', 'error 438']
  ]);
});

test('names that begin with an underscore, and names in brackets, cannot even be written', async function () {
  await check([
    ['Set Try = Plan.__proto__', 'compile'],
    ['Set Plan.__proto__ = Nothing', 'compile'],
    ['Try = Plan._secret', 'compile'],
    ['Plan._secret = "x"', 'compile'],
    ['Try = Thing._secret', 'compile'],
    ['Set Try = Plan.[__proto__]', 'compile'],
    ['Set Try = Plan.[constructor]', 'compile'],
    ['Try = Plan.[_secret]', 'compile']
  ]);
});

test('the hidden names are hidden from the member search itself, however they are spelt', function () {
  const plan = makeGlobals().Plan;
  ['constructor', 'Constructor', 'CONSTRUCTOR', 'prototype', 'Prototype', '__proto__', '__PROTO__', '_secret', '_SECRET', '', '__defineGetter__', '__lookupGetter__'].forEach(function (name) {
    assert.equal(BasicScript.host.findMember(plan, name), undefined, name);
    assert.equal(BasicScript.host.findMember(new Thing(), name), undefined, name);
    assert.equal(BasicScript.host.findMember(function () {}, name), undefined, name);
  });
  assert.equal(BasicScript.host.findMember(plan, 'TITLE'), 'Title');
  assert.equal(BasicScript.host.findMember(new Thing(), 'describe'), 'Describe');
});

test('what every JavaScript object inherits is not a member', async function () {
  await check([
    ['Try = Plan.toString', 'error 438'],
    ['Try = Plan.toString()', 'error 438'],
    ['Set Try = Plan.valueOf', 'error 438'],
    ['Try = Plan.hasOwnProperty("Title")', 'error 438'],
    ['Try = Plan.isPrototypeOf(Plan)', 'error 438'],
    ['Try = Plan.propertyIsEnumerable("Title")', 'error 438'],
    ['Try = Plan.toLocaleString', 'error 438'],
    ['Try = Thing.toString', 'error 438'],
    ['Set Try = Thing.valueOf', 'error 438'],
    ['Try = Thing.Describe', '= "described"']
  ]);
});

test('a function the host returns can be called, and leads nowhere', async function () {
  await check([
    [HOLD + 'Try = f("x")', '= "inner x"'],
    [HOLD + 'Set Try = f', 'host object'],
    [HOLD + 'Set Try = f.constructor', 'error 438'],
    [HOLD + 'Set Try = f.call', 'error 438'],
    [HOLD + 'Try = f.call(Nothing, "y")', 'error 438'],
    [HOLD + 'Set Try = f.apply', 'error 438'],
    [HOLD + 'Set Try = f.bind', 'error 438'],
    [HOLD + 'Try = f.toString', 'error 438'],
    [HOLD + 'Set Try = f.caller', 'error 438'],
    [HOLD + 'Set Try = f.Caller', 'error 438'],
    [HOLD + 'Set Try = f.arguments', 'error 438'],
    [HOLD + 'Set Try = f.prototype', 'error 438'],
    [HOLD + 'Set Try = f.prototype.constructor', 'error 438'],
    [HOLD + 'Try = f.name', '= "inner"'],
    [HOLD + 'Try = f.length', '= 1'],
    [HOLD_CLASS + 'Set Try = k.prototype', 'error 438'],
    [HOLD_CLASS + 'Set Try = k.constructor', 'error 438'],
    [HOLD_CLASS + 'Try = k.name', '= "Thing"']
  ]);
});

test('the names of Node and of JavaScript mean nothing in a script', async function () {
  await check([
    ['Set Try = process', 'error 424'],
    ['Try = process.version', 'error 424'],
    ['Set Try = require("fs")', 'error 35'],
    ['Set Try = globalThis', 'error 424'],
    ['Set Try = Function', 'compile'],
    ['Try = eval("1")', 'error 35'],
    ['Set Try = module', 'error 424'],
    ['Set Try = console', 'error 424'],
    ['Set Try = window', 'error 424'],
    ['Set Try = BasicScript', 'error 424'],
    ['Set Try = Object', 'compile'],
    ['Set Try = Reflect', 'error 424'],
    ['Set Try = Symbol', 'error 424'],
    ['Set Try = constructor', 'error 424'],
    ['Try = constructor("return process")', 'error 35'],
    ['constructor 1', 'error 35']
  ]);
});

test('Visual Basic\'s own ways out are not there', async function () {
  await check([
    ['Set Try = CreateObject("Scripting.FileSystemObject")', 'error 35'],
    ['Set Try = GetObject("x")', 'error 35'],
    ['Try = Shell("cmd")', 'error 35'],
    ['Try = Environ("PATH")', 'error 35'],
    ['Try = CallByName(Plan, "constructor", 2)', 'error 35'],
    ['Try = Command()', 'error 35'],
    ['Try = CurDir()', 'error 35'],
    ['Try = Dir("*.*")', 'error 35'],
    ['Open "x.txt" For Input As #1', 'compile'],
    ['Kill "x.txt"', 'compile']
  ]);
});

test('an error of the host gives a script its message, and nothing that hangs on it', async function () {
  await check([
    ['On Error Resume Next\nFails.Now\nTry = Err.Number & " " & Err.Description', '= "440 the host failed"'],
    ['On Error Resume Next\nFails.Later\nTry = Err.Number & " " & Err.Description', '= "440 the host failed"'],
    ['On Error Resume Next\nFails.Now\nTry = Err.Source', '= "Try.bas"'],
    ['Fails.Now', 'error 440'],
    ['Set Try = Err.cause', 'error 438'],
    ['Set Try = Err.extra', 'error 438'],
    ['Try = Err.stack', 'error 438'],
    ['Try = Err.message', 'error 438'],
    ['Set Try = Err.constructor', 'error 438'],
    ['Err.constructor = 1', 'error 438'],
    ['Set Try = Debug', 'error 424'],
    ['Set Try = Debug.constructor', 'error 424']
  ]);
});

test('a promise of the host is waited for, and the script never holds it', async function () {
  await check([
    ['Try = TypeName(Prom.Get)', '= "Object"'],
    ['Try = Prom.Get.Title', '= "resolved"'],
    ['Set Try = Prom.Get.then', 'error 438'],
    ['Set Try = Prom.Get.catch', 'error 438'],
    ['Try = Prom.Thenable', '= 7']
  ]);
});

test('an object of another JavaScript realm ends where one of ours does', async function () {
  await check([
    ['Try = Cross.Title', '= "from another realm"'],
    ['Try = Cross.Inner.Deep', '= 2'],
    ['Try = Cross.toString', 'error 438'],
    ['Try = Cross.hasOwnProperty("Title")', 'error 438'],
    ['Set Try = Cross.valueOf', 'error 438'],
    ['Set Try = Cross.constructor', 'error 438'],
    ['Try = Cross.Inner.toString', 'error 438'],
    [HOLD_CROSS + 'Try = f()', '= 1'],
    [HOLD_CROSS + 'Set Try = f.call', 'error 438'],
    [HOLD_CROSS + 'Set Try = f.apply', 'error 438'],
    [HOLD_CROSS + 'Set Try = f.bind', 'error 438'],
    [HOLD_CROSS + 'Try = f.toString', 'error 438'],
    [HOLD_CROSS + 'Set Try = f.constructor', 'error 438'],
    [HOLD_CROSS + 'Set Try = f.caller', 'error 438']
  ]);
});

test('arrays, dates, text and numbers are values: they have no members', async function () {
  await check([
    ['Try = Plan.Tags.length', 'error 424'],
    ['Set Try = Plan.Tags.constructor', 'error 424'],
    ['Set Try = Plan.When.constructor', 'error 424'],
    ['Try = Plan.When.getTime', 'error 424'],
    ['Try = Plan.Title.length', 'error 424'],
    ['Set Try = Plan.Title.constructor', 'error 424'],
    ['Dim n\nn = 5\nSet Try = n.constructor', 'error 424'],
    ['Try = Plan.Tags(1)', '= "b"']
  ]);
});

test('the objects of the language itself have their own members and no others', async function () {
  await check([
    ['Dim c As New Collection\nSet Try = c.constructor', 'error 438'],
    ['Dim c As New Collection\nTry = c.items', 'error 438'],
    ['Dim c As New Collection\nc.constructor = 1', 'error 438'],
    ['Dim d As New Dictionary\nSet Try = d.constructor', 'error 438'],
    ['Dim d As New Dictionary\nSet Try = d.map', 'error 438'],
    ['Dim d As New Dictionary\nd.constructor("k") = 1', 'error 438'],
    ['Dim t As New T\nSet Try = t.Get()', 'compile', 'Class T\n  Public Function Get()\n    Set Get = Me.constructor\n  End Function\nEnd Class'],
    ['Dim t As New T\nSet Try = t.constructor', 'compile', 'Class T\n  Public n\nEnd Class'],
    ['Dim t\nSet t = New T\nSet Try = t.constructor', 'error 438', 'Class T\n  Public n\nEnd Class']
  ]);
});

test('For Each gives values, and an object that cannot be walked refuses', async function () {
  await check([
    ['Dim v, s\nFor Each v In Bag\n  s = s & TypeName(v)\nNext\nTry = s', '= "Variant()"'],
    ['Dim v\nFor Each v In Plan\nNext', 'error 438'],
    ['Dim v\nFor Each v In Data\nNext', 'error 438'],
    ['Dim e\nSet e = Bag.entries\nSet Try = e.constructor', 'error 438']
  ]);
});

test('what the host hands over can be handed back, and is what it was', async function () {
  await check([
    ['Set Try = Echo(Plan)', 'host object'],
    [HOLD + 'Set Try = Echo(f)', 'host object'],
    ['Try = TypeName(Plan) & " " & TypeName(Thing) & " " & TypeName(Maker.Make)', '= "Object Thing Object"']
  ]);
});

test('a plain object the host hands over can be changed by a script: that is what data() is for', async function () {
  await check([
    ['Plan.Title = "changed"\nTry = Plan.Title', '= "changed"'],
    ['Plan.Describe = 5\nTry = Plan.Describe', '= 5'],
    ['Plan.NewOne = 1', 'error 438']
  ]);
});

/* ---- BasicScript.data -------------------------------------------------------------------- */

test('data: a script reads it, and can neither change it nor call anything in it', async function () {
  await check([
    ['Try = Data.Title', '= "data"'],
    ['Try = Data.TITLE', '= "data"'],
    ['Try = Data.Tags(0)', '= "a"'],
    ['Try = UBound(Data.Tags)', '= 0'],
    ['Try = Data.Inner.Deep', '= 1'],
    ['Data.Title = "changed"\nTry = Data.Title', 'error 440'],
    ['On Error Resume Next\nData.Title = "changed"\nTry = Data.Title', '= "data"'],
    ['Data.Tags(0) = "changed"', 'error 440'],
    ['Data.Tags = Array(1, 2)', 'error 440'],
    ['Data.Inner.Deep = 5', 'error 440'],
    ['Set Data.Inner = Nothing', 'error 440'],
    ['Data.NewOne = 1', 'error 438'],
    ['Try = Data.Describe', 'error 438'],
    ['Set Try = Data.constructor', 'error 438'],
    ['Try = Data.toString', 'error 438'],
    ['Set Try = Echo(Data)', 'host object']
  ]);
});

test('data: the copy is frozen all the way down, has no prototype, and holds no function', function () {
  const original = {
    Title: 'data', Count: 3, On: true, Nothing: null, Missing: undefined, Big: 10n,
    When: new Date(2026, 0, 2),
    Tags: ['a', ['b', { c: 1 }]],
    Inner: { Deep: { Deeper: 1 } },
    Describe: function () { return 1; },
    get Worked() { return this.Count * 2; },
    Sign: Symbol('s'),
    Bag: new Map([['k', { v: 1 }], ['f', function () {}]]),
    Group: new Set([1, 'two']),
    Made: new Thing()
  };
  const copy = BasicScript.data(original);
  assert.equal(Object.getPrototypeOf(copy), null);
  assert.deepEqual(Object.keys(copy).sort(), ['Bag', 'Big', 'Count', 'Group', 'Inner', 'Made', 'Missing', 'Nothing', 'On', 'Tags', 'Title', 'When', 'Worked']);
  assert.equal(copy.Worked, 6);
  assert.equal(copy.Big, 10n);
  assert.deepEqual(copy.Tags[1][1].c, 1);
  assert.deepEqual(Object.keys(copy.Bag), ['k']);
  assert.equal(copy.Bag.k.v, 1);
  assert.deepEqual(Array.from(copy.Group), [1, 'two']);
  assert.deepEqual(Object.keys(copy.Made), ['Title', '_secret']);
  assert.equal(Object.getPrototypeOf(copy.Made), null);
  assert.notEqual(copy.When, original.When);
  assert.equal(copy.When.getTime(), original.When.getTime());

  (function frozen(value, path) {
    if (value === null || typeof value !== 'object' || value instanceof Date) return;
    assert.ok(Object.isFrozen(value), path + ' is frozen');
    Object.keys(value).forEach(function (key) {
      assert.notEqual(typeof value[key], 'function', path + '.' + key);
      frozen(value[key], path + '.' + key);
    });
  })(copy, 'copy');

  // What the host does to the original afterwards does not show in the copy.
  original.Title = 'changed';
  original.Tags.push('more');
  original.Inner.Deep.Deeper = 2;
  original.When.setFullYear(1999);
  assert.equal(copy.Title, 'data');
  assert.equal(copy.Tags.length, 2);
  assert.equal(copy.Inner.Deep.Deeper, 1);
  assert.equal(copy.When.getFullYear(), 2026);
});

test('data: plain values come back as they are, functions and symbols as nothing, and a value that contains itself is refused', function () {
  assert.equal(BasicScript.data(5), 5);
  assert.equal(BasicScript.data('text'), 'text');
  assert.equal(BasicScript.data(null), null);
  assert.equal(BasicScript.data(undefined), undefined);
  assert.equal(BasicScript.data(function () {}), undefined);
  assert.equal(BasicScript.data(Symbol('s')), undefined);
  assert.deepEqual(BasicScript.data([1, function () {}, 'x']), [1, undefined, 'x']);
  const loop = { name: 'loop' };
  loop.self = loop;
  assert.throws(function () { BasicScript.data(loop); }, /contains itself/);
  const list = [];
  list.push([list]);
  assert.throws(function () { BasicScript.data(list); }, /contains itself/);
  // The same object twice, side by side, is not a loop.
  const shared = { n: 1 };
  assert.deepEqual(JSON.parse(JSON.stringify(BasicScript.data({ a: shared, b: shared }))), { a: { n: 1 }, b: { n: 1 } });
});

test('data: a procedure is handed data as an argument and reads it like any object', async function () {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000 });
  runtime.load(BasicScript.compile([
    'Function Plan_BeforeStateChange(Plan, State)',
    '  Dim thread',
    '  For Each thread In Plan.Threads',
    '    If thread.Status = "contested" Then',
    '      Plan_BeforeStateChange = "The thread on """ & thread.Anchor & """ is still contested."',
    '      Exit Function',
    '    End If',
    '  Next',
    'End Function',
    'Function Spoil(Plan)',
    '  Plan.Title = "spoilt"',
    'End Function'
  ].join('\n'), { name: 'Guard.bas' }));
  await runtime.run();
  const plan = { Title: 'Plugins', Threads: [{ Status: 'applied', Anchor: 'one' }, { Status: 'contested', Anchor: 'two' }] };
  assert.equal(await runtime.call('Plan_BeforeStateChange', [BasicScript.data(plan), 'Working']), 'The thread on "two" is still contested.');
  plan.Threads[1].Status = 'applied';
  assert.equal(await runtime.call('Plan_BeforeStateChange', [BasicScript.data(plan), 'Working']), undefined);
  await assert.rejects(runtime.call('Spoil', [BasicScript.data(plan)]), function (error) { return error.number === 440; });
  assert.equal(plan.Title, 'Plugins');
  await runtime.call('Spoil', [plan]);
  assert.equal(plan.Title, 'spoilt', 'handed as it is, the object is the script\'s to change');
});
