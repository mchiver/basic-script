'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, run, lines, failure, raises } = require('./helpers/basic');

function delay(ms, value) {
  return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms); });
}

/** A host object that records what it receives. */
function recorder() {
  const seen = [];
  return { seen: seen, Take: function () { seen.push(Array.prototype.slice.call(arguments)); return seen.length; } };
}

/* ---- Values crossing the boundary -------------------------------------- */

test('JavaScript to BASIC', async function () {
  const host = {
    Number: 1.5, Text: 'abc', Flag: true, Nothing: null, Missing: undefined, When: new Date(2026, 11, 14, 15, 30, 0),
    List: [1, 'two', [3, 4], null, undefined, new Date(2026, 0, 2)], Obj: { Inner: 7 }, Big: BigInt(12), Bad: new Date(NaN)
  };
  const out = await lines([
    'Debug.Print H.Number + 1; " "; H.Text & "!"; " "; H.Flag; " "; TypeName(H.Flag)',
    'Debug.Print H.Nothing Is Nothing; IsEmpty(H.Missing); TypeName(H.Missing)',
    'Debug.Print H.When; " "; TypeName(H.When); " "; Year(H.When)',
    'Dim a',
    'a = H.List',
    'Debug.Print TypeName(a); LBound(a); UBound(a); a(0); a(1); a(2)(1); a(3) Is Nothing; IsEmpty(a(4)); " "; a(5)',
    'Debug.Print TypeName(H.Obj); H.Obj.Inner; H.Big + 1; IsNull(H.Bad)'
  ].join('\n'), { globals: { H: host } });
  assert.deepEqual(out, ['2.5 abc! True Boolean', 'TrueTrueEmpty', '12/14/2026 3:30:00 PM Date 2026', 'Variant()051two4TrueTrue 1/2/2026', 'Object713True']);
});

test('BASIC to JavaScript', async function () {
  const r = recorder();
  await lines([
    'Dim e, o As Object, a(1 To 2), m(1, 2), d() As Long, n As Integer',
    'a(1) = "x": a(2) = 2.5: m(1, 2) = "last": m(0, 1) = "mid": n = 7',
    'R.Take 1.5, "text", True, e, Nothing, Null',
    'R.Take #12/14/2026 3:30:00 PM#, #6:00:00 AM#',
    'R.Take a, m, d, Array(1, Array(2, 3))',
    'R.Take R, o, n, n + 0.5',
    'R.Take , 2'
  ].join('\n'), { globals: { R: r } });
  assert.deepEqual(r.seen[0], [1.5, 'text', true, undefined, null, null]);
  assert.ok(r.seen[1][0] instanceof Date);
  assert.equal(r.seen[1][0].getTime(), new Date(2026, 11, 14, 15, 30, 0).getTime());
  assert.deepEqual([r.seen[1][1].getFullYear(), r.seen[1][1].getMonth(), r.seen[1][1].getDate(), r.seen[1][1].getHours()], [1899, 11, 30, 6]);
  assert.deepEqual(r.seen[2], [['x', 2.5], [[undefined, 'mid', undefined], [undefined, undefined, 'last']], [], [1, [2, 3]]]);
  assert.equal(r.seen[3][0], r);
  assert.deepEqual(r.seen[3].slice(1), [null, 7, 7.5]);
  assert.deepEqual(r.seen[4], [undefined, 2]);
});

test('an array passed to the host is a copy; an array from the host is a copy', async function () {
  const kept = [];
  const host = { Keep: function (a) { kept.push(a); a[0] = 'changed by host'; }, List: [1, 2, 3] };
  const out = await lines([
    'Dim a(1), b',
    'a(0) = "mine"',
    'H.Keep a',
    'Debug.Print a(0)',
    'b = H.List',
    'b(0) = 99',
    'Debug.Print H.List(0); b(0)'
  ].join('\n'), { globals: { H: host } });
  assert.deepEqual(out, ['mine', '199']);
  assert.deepEqual(host.List, [1, 2, 3]);
  assert.deepEqual(kept, [['changed by host', undefined]]);
});

/* ---- Members ----------------------------------------------------------- */

test('members are found without regard to case, an exact match first, along the prototype chain', async function () {
  class Base {
    Read() { return 'base read'; }
    get Kind() { return 'base kind'; }
  }
  class Disk extends Base {
    constructor() { super(); this.Name = 'Disk1'; this.size = 10; this.Size = 20; }
    Write(v) { return 'wrote ' + v; }
  }
  const out = await lines([
    'Debug.Print D.Name; "|"; D.name; "|"; D.NAME',
    'Debug.Print D.Size; D.size; D.SIZE',
    'Debug.Print D.Read; "|"; D.read(); "|"; D.KIND; "|"; D.write(5)'
  ].join('\n'), { globals: { D: new Disk() } });
  assert.deepEqual(out, ['Disk1|Disk1|Disk1', '201010', 'base read|base read|base kind|wrote 5']);
});

test('names starting with _, and constructor, prototype, __proto__, are never visible; a missing member is error 438', async function () {
  const host = { _secret: 1, Visible: 2, f: function () {} };
  for (const member of ['Secret', 'constructor', 'Constructor', 'prototype', 'toString', 'hasOwnProperty', 'valueOf', 'Nope']) {
    const e = await raises('x = H.' + member, 438, { globals: { H: host } });
    assert.match(e.message, /Object doesn't support this property or method/);
  }
  await raises('x = H.f.call', 424, { globals: { H: host } });
  await raises('H.Nope = 1', 438, { globals: { H: host } });
  await raises('H.Constructor = 1', 438, { globals: { H: host } });
  const find = BasicScript.host.findMember;
  assert.equal(find(host, '_secret'), undefined);
  assert.equal(find(host, '__proto__'), undefined);
  assert.equal(find(host, 'visible'), 'Visible');
  assert.equal(find(host.f, 'call'), undefined);
  assert.equal(find(host.f, 'name'), 'name');
  assert.equal(find(host, ''), undefined);
  await raises('H.Nope 1, 2', 438, { globals: { H: host } });
});

test('reading a member that is a function calls it; with arguments it is called with them, this being the object', async function () {
  const host = {
    calls: 0,
    Count: function () { this.calls++; return 42; },
    Add: function (a, b) { return a + b + (this === host ? 0 : 1000); },
    Args: function () { return arguments.length; }
  };
  const out = await lines('Debug.Print H.Count; H.Count(); H.Add(1, 2); H.Args; H.Args(); H.Args(1, 2, 3)\nH.Count\nCall H.Count()\nDebug.Print H.calls', { globals: { H: host } });
  assert.deepEqual(out, ['42423003', '4']);
});

test('obj.Member(args) on a member that is not a function: array index, call hook, or error 438', async function () {
  const host = {
    Items: ['a', 'b', 'c'],
    Grid: [[1, 2], [3, 4]],
    Lookup: { [BasicScript.hostCall]: function (args) { return 'looked up ' + args.join('+'); } },
    Plain: { x: 1 },
    Num: 5
  };
  const out = await lines('Debug.Print H.Items(0); H.Items(2); H.Grid(1, 0); H.Grid(1)(1); " "; H.Lookup("k", 2); " "; H.Num()', { globals: { H: host } });
  assert.deepEqual(out, ['ac34 looked up k+2 5']);
  await raises('x = H.Items(3)', 9, { globals: { H: host } });
  await raises('x = H.Items(-1)', 9, { globals: { H: host } });
  await raises('x = H.Plain(1)', 438, { globals: { H: host } });
  await raises('x = H.Num(1)', 438, { globals: { H: host } });
});

test('assigning to a member sets the JavaScript property; the member must exist', async function () {
  const other = { Name: 'other' };
  const host = { Text: '', Count: 0, Owner: null, When: null, List: null, Other: other };
  await lines([
    'H.Text = "x"',
    'h.COUNT = H.Count + 5',
    'Set H.Owner = H.Other',
    'H.When = #1/2/2026#',
    'H.List = Array(1, 2)',
    'With H',
    '  .Text = .Text & "y"',
    'End With'
  ].join('\n'), { globals: { H: host } });
  assert.equal(host.Text, 'xy');
  assert.equal(host.Count, 5);
  assert.equal(host.Owner, other);
  assert.equal(host.When.getTime(), new Date(2026, 0, 2).getTime());
  assert.deepEqual(host.List, [1, 2]);
  assert.deepEqual(Object.keys(host).sort(), ['Count', 'List', 'Other', 'Owner', 'Text', 'When'], 'no new properties were created');
  await raises('H.Missing = 1', 438, { globals: { H: host } });
  await raises('H.Owner = H.Other', 13, { globals: { H: host } });
  await raises('Set H.Text = "x"', 424, { globals: { H: host } });
  await lines('Set H.Owner = Nothing', { globals: { H: host } });
  assert.equal(host.Owner, null);
});

test('assigning to an element of a member that is an array changes the JavaScript array', async function () {
  const host = { Items: [1, 2, 3], Grid: [[1, 2], [3, 4]], Num: 5 };
  await lines('H.Items(1) = "two"\nH.Grid(1, 0) = 30', { globals: { H: host } });
  assert.deepEqual(host.Items, [1, 'two', 3]);
  assert.deepEqual(host.Grid, [[1, 2], [30, 4]]);
  await raises('H.Items(3) = 1', 9, { globals: { H: host } });
  await raises('H.Num(1) = 1', 438, { globals: { H: host } });
});

test('getters, setters and exceptions in them', async function () {
  let stored = 1;
  const host = {
    get Value() { return stored; },
    set Value(v) { stored = v * 2; },
    get ReadOnly() { return 'ro'; },
    get Broken() { throw new Error('getter failed'); }
  };
  assert.deepEqual(await lines('H.Value = 21\nDebug.Print H.Value; H.ReadOnly', { globals: { H: host } }), ['42ro']);
  let e = await raises('x = H.Broken', 440, { globals: { H: host } });
  assert.equal(e.message, 'getter failed');
  e = await raises('H.ReadOnly = 1', 440, { globals: { H: host } });
  assert.ok(e.cause instanceof TypeError);
});

test('using a member of Nothing is error 91, of a non-object error 424', async function () {
  await raises('Dim o As Object\nx = o.Name', 91);
  await raises('Dim o As Object\no.Name = 1', 91);
  await raises('Dim o As Object\no.Run 1', 91);
  await raises('Dim v\nv = 5\nx = v.Name', 424);
  await raises('x = ("text").Length', 424);
  await raises('Dim v\nv.Name = 1', 424);
  await raises('Dim v\nWith v\n  x = .Name\nEnd With', 424);
  await raises('x = H.Inner.Deeper', 91, { globals: { H: { Inner: null } } });
  await raises('Dim a(2)\nx = a.Count', 424);
});

/* ---- Globals ----------------------------------------------------------- */

test('globals are looked up without regard to case', async function () {
  assert.deepEqual(await lines('Debug.Print storage.Name; STORAGE.Name; Storage.Name', { globals: { Storage: { Name: 'S' } } }), ['SSS']);
});

test('a global that is a function can be called like a procedure', async function () {
  const seen = [];
  const globals = {
    Twice: function (n) { return n * 2; },
    Note: function () { seen.push(Array.prototype.slice.call(arguments)); },
    Answer: function () { return 42; }
  };
  const out = await lines('Debug.Print Twice(21); twice(Twice(1)); Answer; Answer() + 1\nNote "a", 1\nNote\nCall Note(2)\nx = Twice(4)\nDebug.Print x', { globals: globals });
  assert.deepEqual(out, ['424' + '4243', '8']);
  assert.deepEqual(seen, [['a', 1], [], [2]]);
});

test('globals that are plain values, arrays and objects with the call hook', async function () {
  const globals = {
    Limit: 10, Title: 'App', Primes: [2, 3, 5],
    Registry: { [BasicScript.hostCall]: function (args) { return 'item ' + args[0]; }, [BasicScript.hostLet]: function (args, v) { this.last = [args, v]; } }
  };
  const out = await lines('Debug.Print Limit * 2; Title; Primes(2); UBound(Primes); Registry("k")\nRegistry("k", 2) = "v"\nPrimes(0) = 7', { globals: globals });
  assert.deepEqual(out, ['20App52item k']);
  assert.deepEqual(globals.Registry.last, [['k', 2], 'v']);
  assert.deepEqual(globals.Primes, [7, 3, 5]);
});

test('resolveGlobal is the fallback for names not in globals', async function () {
  const asked = [];
  const options = {
    globals: { Known: 1 },
    resolveGlobal: function (name) {
      asked.push(name);
      if (name.toLowerCase() === 'dynamic') return { Value: 5 };
      if (name.toLowerCase() === 'compute') return function (n) { return n + 1; };
      return BasicScript.noSuchMember;
    }
  };
  assert.deepEqual(await lines('Option Explicit\nDebug.Print Known; Dynamic.Value; dynamic.value; Compute(1)', options), ['1552']);
  assert.ok(asked.indexOf('Dynamic') >= 0);
  const e = await failure('Option Explicit\nDebug.Print Unknown', options);
  assert.ok(e instanceof BasicScript.CompileError);
});

test('setGlobal adds and replaces globals, also after linking', async function () {
  const runtime = new BasicScript.Runtime({ globals: { Level: 1 } });
  runtime.load(BasicScript.compile('Function Read()\n  Read = Level\nEnd Function\nFunction Late()\n  Late = LateBound(2)\nEnd Function'));
  await runtime.run();
  assert.equal(await runtime.call('Read'), 1);
  runtime.setGlobal('level', 2);
  assert.equal(await runtime.call('Read'), 2);
  await assert.rejects(runtime.call('Late'), function (e) { return e.number === 35; });
  runtime.setGlobal('LateBound', function (n) { return n * 100; });
  assert.equal(await runtime.call('Late'), 200);
});

test('a host global cannot be assigned to', async function () {
  const e = await failure('Storage = 5', { globals: { Storage: {} } });
  assert.ok(e instanceof BasicScript.CompileError);
  assert.match(e.message, /Cannot assign to 'Storage': it is a host object/);
});

/* ---- For Each ---------------------------------------------------------- */

test('For Each over arrays, iterables and the enumerate hook', async function () {
  const globals = {
    List: ['a', 'b'],
    Bag: new Set([1, 2, 3]),
    Dict: new Map([['k', 'v']]),
    Custom: { [BasicScript.hostEnumerate]: function () { return ['x', 'y', 'z']; } },
    Gen: { [BasicScript.hostEnumerate]: function* () { yield 10; yield 20; } },
    Objects: [{ Name: 'first' }, { Name: 'second' }],
    Text: { [Symbol.iterator]: function () { return 'hi'[Symbol.iterator](); } }
  };
  const out = await lines([
    'Dim v, o As Object, a(1 To 2, 1 To 2), n',
    'For Each v In List: Debug.Print v;: Next: Debug.Print',
    'For Each v In Bag: Debug.Print v;: Next: Debug.Print',
    'For Each v In Dict: Debug.Print v(0); "="; v(1);: Next: Debug.Print',
    'For Each v In Custom: Debug.Print v;: Next: Debug.Print',
    'For Each v In Gen: Debug.Print v;: Next: Debug.Print',
    'For Each o In Objects: Debug.Print o.Name;: Next: Debug.Print',
    'For Each v In Text: Debug.Print v; "-";: Next: Debug.Print',
    'a(1, 1) = 1: a(2, 1) = 2: a(1, 2) = 3: a(2, 2) = 4',
    'For Each v In a: Debug.Print v;: Next: Debug.Print',
    'For Each v In Array(): n = n + 1: Next: Debug.Print n',
    'For Each v In Bag',
    '  If v = 2 Then Exit For',
    'Next',
    'Debug.Print v'
  ].join('\n'), { globals: globals });
  assert.deepEqual(out, ['ab', '123', 'k=v', 'xyz', '1020', 'firstsecond', 'h-i-', '1234', '', '2']);
});

test('For Each over things that cannot be enumerated', async function () {
  await raises('Dim v\nFor Each v In H\nNext', 438, { globals: { H: { a: 1 } } });
  await raises('Dim v\nFor Each v In 5\nNext', 13);
  await raises('Dim v\nFor Each v In "abc"\nNext', 13);
  await raises('Dim v, o As Object\nFor Each v In o\nNext', 91);
  await raises('Dim v, d() As Long\nFor Each v In d\nNext', 9);
});

/* ---- Exceptions and promises ------------------------------------------ */

test('an exception thrown by host code becomes error 440 with the host message and the original as cause', async function () {
  const boom = new RangeError('disk is full');
  const host = { Write: function () { throw boom; }, Odd: function () { throw 'just a string'; } };
  let e = await raises('Sub Save()\n  H.Write "a", 1\nEnd Sub\nSave', 440, { globals: { H: host } });
  assert.equal(e.message, 'disk is full');
  assert.equal(e.cause, boom);
  assert.deepEqual([e.line, e.basicStack.length], [2, 2]);
  e = await raises('x = H.Odd', 440, { globals: { H: host } });
  assert.equal(e.message, 'just a string');
  assert.equal(e.cause, 'just a string');
  e = await raises('x = Fail(1)', 440, { globals: { Fail: function () { throw new Error('global failed'); } } });
  assert.equal(e.message, 'global failed');
});

test('every value obtained from the host is awaited if it is a promise', async function () {
  const target = { Text: 'start' };
  const globals = {
    H: {
      Prop: Promise.resolve('property'),
      Method: function (v) { return delay(1, 'method ' + v); },
      get Getter() { return delay(1, 'getter'); },
      Items: Promise.resolve(['i0', 'i1']),
      Obj: Promise.resolve(target),
      List: function () { return delay(1, [1, 2, 3]); },
      When: Promise.resolve(new Date(2026, 0, 2))
    },
    G: function () { return delay(1, 'global'); },
    P: Promise.resolve(7),
    Mixed: [Promise.resolve('p1'), 'plain', delay(1, 'p3')]
  };
  const out = await lines([
    'Dim v',
    'Debug.Print H.Prop; "|"; H.Method(1); "|"; H.Getter; "|"; H.Items(1); "|"; H.Obj.Text; "|"; UBound(H.List); "|"; H.When',
    'Debug.Print G; "|"; G(); "|"; P + 1',
    'H.Obj.Text = "changed"',
    'For Each v In H.List: Debug.Print v;: Next: Debug.Print',
    'For Each v In MixedIter: Debug.Print v; " ";: Next: Debug.Print'
  ].join('\n'), { globals: Object.assign({ MixedIter: new Set(globals.Mixed) }, globals) });
  assert.deepEqual(out, ['property|method 1|getter|i1|start|2|1/2/2026', 'global|global|8', '123', 'p1 plain p3 ']);
  assert.equal(target.Text, 'changed');
});

/* ---- Hooks ------------------------------------------------------------- */

test('hostGet sees obj.Name and obj.Name(args); noSuchMember falls back to normal lookup', async function () {
  const calls = [];
  const host = {
    Normal: 'normal member',
    [BasicScript.hostGet]: function (name, args) {
      calls.push([name, args]);
      if (/^dyn/i.test(name)) return name + (args ? '(' + args.join(',') + ')' : '');
      return BasicScript.noSuchMember;
    }
  };
  const out = await lines('Debug.Print H.Dynamic; "|"; H.dynCall(1, "a"); "|"; H.DynEmpty(); "|"; H.Normal', { globals: { H: host } });
  assert.deepEqual(out, ['Dynamic|dynCall(1,a)|DynEmpty()|normal member']);
  assert.deepEqual(calls, [['Dynamic', undefined], ['dynCall', [1, 'a']], ['DynEmpty', []], ['Normal', undefined]]);
  await raises('x = H.Unknown', 438, { globals: { H: host } });
});

test('hostSet sees obj.Name = v and Set obj.Name = v; anything but true falls back to normal lookup', async function () {
  const store = {};
  const other = {};
  const host = {
    Real: 0,
    [BasicScript.hostSet]: function (name, value) {
      if (name === 'Real') return false;
      if (name === 'Refused') return undefined;
      store[name] = value;
      return true;
    }
  };
  await lines('H.Anything = 5\nH.Text = "t"\nSet H.Ref = H.Other\nH.Real = 9\nH.When = #1/2/2026#', { globals: { H: Object.assign(host, { Other: other }) } });
  assert.equal(store.Anything, 5);
  assert.equal(store.Text, 't');
  assert.equal(store.Ref, other);
  assert.ok(store.When instanceof Date);
  assert.equal(host.Real, 9);
  await raises('H.Refused = 1', 438, { globals: { H: host } });
});

test('hostCall serves obj(args), the default member', async function () {
  const host = { [BasicScript.hostCall]: function (args) { return args.length + ':' + args.join(','); }, Child: { [BasicScript.hostCall]: function (args) { return { Name: 'child ' + args[0] }; } } };
  const out = await lines('Dim o\nSet o = H\nDebug.Print H(1, "a"); " "; o(2); " "; H(); " "; H.Child(5).Name', { globals: { H: host } });
  assert.deepEqual(out, ['2:1,a 1:2 0: child 5']);
  await raises('x = P(1)', 438, { globals: { P: { a: 1 } } });
});

test('hostLet serves obj(args) = v', async function () {
  const log = [];
  const host = { [BasicScript.hostLet]: function (args, value) { log.push([args, value]); }, Child: { [BasicScript.hostLet]: function (args, value) { log.push(['child', args, value]); } } };
  await lines('Dim o\nSet o = H\nH("k") = 1\no(1, 2) = "v"\nH.Child("c") = True\nSet H("obj") = H', { globals: { H: host } });
  assert.deepEqual(log.slice(0, 3), [[['k'], 1], [[1, 2], 'v'], ['child', ['c'], true]]);
  assert.equal(log[3][1], host);
  await raises('P(1) = 2', 438, { globals: { P: { a: 1 } } });
  await raises('H("k") = H', 13, { globals: { H: host } });
});

test('any hook may return a promise', async function () {
  const log = [];
  const host = {
    [BasicScript.hostGet]: function (name, args) { return delay(1, name === 'Fallback' ? BasicScript.noSuchMember : 'got ' + name + (args ? args.length : '')); },
    [BasicScript.hostSet]: function (name, value) { return delay(1).then(function () { log.push(['set', name, value]); return name !== 'Real'; }); },
    [BasicScript.hostCall]: function (args) { return delay(1, 'called ' + args[0]); },
    [BasicScript.hostLet]: function (args, value) { return delay(1).then(function () { log.push(['let', args, value]); }); },
    [BasicScript.hostEnumerate]: function () { return delay(1, ['e1', 'e2']); },
    Fallback: 'plain',
    Real: 1
  };
  const out = await lines([
    'Dim v',
    'Debug.Print H.Name; "|"; H.Method(1, 2); "|"; H.Fallback; "|"; H(5)',
    'H.Prop = 1',
    'H.Real = 2',
    'H(3) = 4',
    'Debug.Print "after the assignments"',
    'For Each v In H: Debug.Print v;: Next'
  ].join('\n'), { globals: { H: host } });
  assert.deepEqual(out, ['got Name|got Method2|plain|called 5', 'after the assignments', 'e1e2']);
  assert.deepEqual(log, [['set', 'Prop', 1], ['set', 'Real', 2], ['let', [3], 4]]);
  assert.equal(host.Real, 2);
});

test('exceptions in hooks are error 440', async function () {
  const host = {
    [BasicScript.hostGet]: function () { throw new Error('get hook'); },
    [BasicScript.hostSet]: function () { throw new Error('set hook'); },
    [BasicScript.hostCall]: function () { return Promise.reject(new Error('call hook')); },
    [BasicScript.hostEnumerate]: function () { throw new Error('enumerate hook'); }
  };
  assert.equal((await raises('x = H.A', 440, { globals: { H: host } })).message, 'get hook');
  assert.equal((await raises('H.A = 1', 440, { globals: { H: host } })).message, 'set hook');
  assert.equal((await raises('x = H(1)', 440, { globals: { H: host } })).message, 'call hook');
  assert.equal((await raises('For Each v In H\nNext', 440, { globals: { H: host } })).message, 'enumerate hook');
});

test('host objects can be held in variables, arrays and passed to procedures', async function () {
  const a = { Name: 'a' };
  const b = { Name: 'b' };
  const out = await lines([
    'Dim o As Object, v, list(1), item',
    'Set o = A: Set v = B',
    'Set list(0) = o: Set list(1) = v',
    'Function NameOf(x As Object)',
    '  NameOf = x.Name',
    'End Function',
    'Function Pick(first) As Object',
    '  If first Then Set Pick = A Else Set Pick = B',
    'End Function',
    'Debug.Print NameOf(o); NameOf(list(1)); Pick(True).Name; Pick(False) Is B; o Is A; IsObject(v); TypeName(o)',
    'For Each item In list: Debug.Print item.Name;: Next: Debug.Print',
    'Set o = Nothing: Debug.Print o Is Nothing',
    'Set v = IIf(True, A, B): Debug.Print v.Name'
  ].join('\n'), { globals: { A: a, B: b } });
  assert.deepEqual(out, ['abaTrueTrueTrueObject', 'ab', 'True', 'a']);
  await raises('Function NameOf(x As Object)\nEnd Function\nx = NameOf(5)', 13);
  await raises('Dim list(1)\nlist(0) = A', 13, { globals: { A: a } });
  await raises('Dim list(1) As Long\nSet list(0) = A', 13, { globals: { A: a } });
});

test('a host array that contains itself is an error, not a hang', async function () {
  const cyclic = [1];
  cyclic.push(cyclic);
  let e = await raises('Debug.Print "before"\nx = H.List', 28, { globals: { H: { List: cyclic } } });
  assert.equal(e.line, 2);
  e = await raises('x = H.Later', 28, { globals: { H: { Later: function () { return Promise.resolve(cyclic); } } } });
  assert.equal(e.line, 1);
  const runtime = new BasicScript.Runtime();
  runtime.load(BasicScript.compile('Function F(a)\n  F = 1\nEnd Function'));
  await assert.rejects(runtime.call('F', [cyclic]), RangeError);
});

test('TypeName of a host object is its class name', async function () {
  class Disk {}
  assert.deepEqual(await lines('Debug.Print TypeName(D); TypeName(P); VarType(D)', { globals: { D: new Disk(), P: {} } }), ['DiskObject9']);
});

test('the run result is untouched by what a script does to host objects it does not own', async function () {
  const frozen = Object.freeze({ Name: 'fixed' });
  const e = await raises('F.Name = "x"', 440, { globals: { F: frozen } });
  assert.ok(e.cause instanceof TypeError);
  const result = await run('Debug.Print F.Name', { globals: { F: frozen } });
  assert.deepEqual(result.lines, ['fixed']);
});
