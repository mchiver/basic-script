'use strict';

/*
 * Objects and the host (docs/specs/basic-spec-objects.md, sections 9 and 10), with fake host objects:
 * script objects seen from JavaScript, module-level variables, host types, events that host
 * objects raise, host base classes, warnings.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, FIXED_NOW } = require('./helpers/basic');

/** A Runtime over the given sources that collects what is printed. */
function make(sources, options) {
  const printed = [];
  const o = Object.assign({}, options);
  o.host = Object.assign({ print: function (line) { printed.push(line); }, now: function () { return FIXED_NOW; } }, o.host);
  const runtime = new BasicScript.Runtime(o);
  const all = typeof sources === 'string' ? { 'Test.bas': sources } : sources;
  Object.keys(all).forEach(function (name) { runtime.load(BasicScript.compile(all[name], { name: name })); });
  return { runtime: runtime, printed: printed };
}

async function started(sources, options) {
  const t = make(sources, options);
  await t.runtime.run();
  return t;
}

/** Resolves to the error a promise rejects with. */
function rejection(promise) {
  return promise.then(function (value) { throw new Error('expected a rejection, got ' + JSON.stringify(value)); }, function (e) { return e; });
}

/** A minimal event source of the kind a host would have. */
class Emitter {
  constructor(events) {
    this._events = events || [];
    this._listeners = {};
    this.log = [];
  }
  on(event, fn) {
    const list = this._listeners[event] = this._listeners[event] || [];
    list.push(fn);
    const self = this;
    return function () { self._listeners[event] = self._listeners[event].filter(function (f) { return f !== fn; }); };
  }
  /** Calls every listener; resolves when all handlers have finished. */
  emit(event) {
    const args = Array.prototype.slice.call(arguments, 1);
    return Promise.all((this._listeners[event] || []).map(function (fn) { return fn.apply(null, args); }));
  }
  count(event) {
    return (this._listeners[event] || []).length;
  }
  [BasicScript.hostListen](event, callback) {
    const known = this._events.find(function (e) { return e.toLowerCase() === event.toLowerCase(); });
    if (!known) return BasicScript.noSuchMember;
    this.log.push('listen ' + known);
    return this.on(known, callback);
  }
}

class Control extends Emitter {
  constructor(type, name, events) {
    super(events);
    this.Type = type;
    this.Name = name;
    this.Caption = '';
  }
  Describe() {
    return this.Type + ' ' + this.Name;
  }
  /** Adds a child control, reachable as a member of this one. */
  Add(type, name, events) {
    const child = new Control(type, name, events || ['Click']);
    Object.defineProperty(this, name, { configurable: true, get: function () { return child; } });
    return child;
  }
}

const ACCOUNT = [
  'Class Account',
  '    Private mBalance As Currency',
  '    Public Owner As String',
  '    Public Partner As Account',
  '    Public Tags(2)',
  '    Public Event Changed(ByVal amount As Currency)',
  '    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)',
  '        Me.Owner = owner',
  '        mBalance = opening',
  '    End Sub',
  '    Public Property Get Balance() As Currency',
  '        Balance = mBalance',
  '    End Property',
  '    Public Sub Deposit(ByVal amount As Currency)',
  '        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"',
  '        mBalance = mBalance + amount',
  '        RaiseEvent Changed(amount)',
  '    End Sub',
  '    Public Overridable Function Describe() As String',
  '        Describe = Owner & ": " & Balance',
  '    End Function',
  '    Public Property Get Rate(ByVal years)',
  '        Rate = years * 2',
  '    End Property',
  '    Public Property Let Rate(ByVal years, ByVal value)',
  '        Debug.Print "rate " & years & " = " & value',
  '    End Property',
  '    Public Property Set Friend1(ByVal other As Account)',
  '        Set Partner = other',
  '    End Property',
  '    Private Sub Secret()',
  '    End Sub',
  'End Class',
  'MustInherit Class Shape',
  'End Class',
  'Class Savings',
  '    Inherits Account',
  '    Implements IDescribed',
  '    Public Sub New()',
  '        MyBase.New "saver", 100',
  '    End Sub',
  '    Public Overrides Function Describe() As String',
  '        Describe = "Savings of " & MyBase.Describe()',
  '    End Function',
  'End Class',
  'Interface IDescribed',
  '    Function Describe() As String',
  'End Interface',
  'Private Class Internal',
  'End Class',
  'Public Counter As Long',
  'Public Label As String, Anything, Today As Date, List(), Fixed(1) As Long, Current As Account',
  'Dim Hidden As Long',
  'Function Make(ByVal name) As Account',
  '    Set Make = New Account(name, 1)',
  'End Function',
  'Function Who(ByVal a)',
  '    Who = TypeName(a) & " " & a.Owner',
  'End Function',
  'Function Same(ByVal a, ByVal b) As Boolean',
  '    Same = a Is b',
  'End Function',
  'Function Bag() As Collection',
  '    Set Bag = New Collection',
  '    Bag.Add "x" : Bag.Add 2 : Bag.Add New Account("in bag")',
  'End Function',
  'Function Table() As Dictionary',
  '    Dim d As New Dictionary',
  '    d("one") = 1 : d(2) = "two"',
  '    Set Table = d',
  'End Function'
].join('\n');

/* ---- 9.1 Script objects seen from JavaScript ------------------------------------ */

test('create, invoke, get, set: the example of the specification', async function () {
  const t = await started(ACCOUNT);
  const rt = t.runtime;
  const account = await rt.create('Account', ['Ann', 10]);
  assert.equal(await rt.invoke(account, 'Deposit', [5]), undefined);
  assert.equal(await rt.get(account, 'Balance'), 15);
  assert.equal(await rt.set(account, 'Owner', 'Bob'), undefined);
  assert.equal(await rt.get(account, 'Owner'), 'Bob');
  assert.equal(await rt.invoke(account, 'Describe', []), 'Bob: 15');
  assert.equal(await rt.invoke(account, 'describe'), 'Bob: 15');
  assert.equal(rt.hasMember(account, 'Describe'), true);
  assert.equal(rt.typeName(account), 'Account');
  assert.equal(rt.isInstance(account, 'Shape'), false);
  assert.equal(rt.isInstance(account, 'Account'), true);
});

test('an instance is an opaque object, and the same object comes back as the same instance', async function () {
  const t = await started(ACCOUNT);
  const rt = t.runtime;
  const a = await rt.call('Make', ['Zed']);
  assert.ok(a instanceof BasicScript.Instance);
  assert.equal(await rt.call('Who', [a]), 'Account Zed');
  assert.equal(await rt.call('Same', [a, a]), true);
  assert.equal(await rt.call('Same', [a, await rt.call('Make', ['Zed'])]), false);
  await rt.setObject(a, 'Partner', a);
  assert.equal(await rt.get(a, 'Partner'), a);
  /* Through a host object and back. */
  const shelf = { item: null };
  rt.setGlobal('Shelf', shelf);
  rt.load(BasicScript.compile('Sub Put(a)\n  Set Shelf.item = a\nEnd Sub\nFunction Take()\n  Set Take = Shelf.item\nEnd Function', { name: 'Shelf.bas' }));
  await rt.call('Put', [a]);
  assert.equal(shelf.item, a);
  assert.equal(await rt.call('Take', []), a);
});

test('create: constructor arguments, derived classes, and what cannot be created', async function () {
  const rt = (await started(ACCOUNT)).runtime;
  assert.equal(await rt.get(await rt.create('Account', ['Solo']), 'Balance'), 0);
  const s = await rt.create('savings');
  assert.equal(await rt.invoke(s, 'Describe', []), 'Savings of saver: 100');
  assert.deepEqual([rt.typeName(s), rt.isInstance(s, 'Account'), rt.isInstance(s, 'IDescribed'), rt.isInstance(s, 'Shape'), rt.isInstance(s, 'Object')], ['Savings', true, true, false, true]);
  let e = await rejection(rt.create('Account', []));
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.equal(e.number, 449);
  assert.equal((await rejection(rt.create('Account', ['a', 1, 2]))).number, 450);
  assert.equal((await rejection(rt.create('Account', ['a', 'not a number']))).number, 13);
  assert.equal((await rejection(rt.create('Nope', []))).number, 438);
  assert.equal((await rejection(rt.create('Internal', []))).number, 438);
  assert.equal((await rejection(rt.create('IDescribed', []))).number, 438);
  e = await rejection(rt.create('Shape', []));
  assert.deepEqual([e.number, e.message], [429, 'Object cannot be created: \'Shape\' is MustInherit']);
});

test('create runs Class_Initialize and Sub New, and an error there rejects with its position', async function () {
  const t = await started('Class C\n  Public log\n  Private Sub Class_Initialize()\n    log = "init"\n  End Sub\n  Public Sub New(n)\n    log = log & " new"\n    If n < 0 Then Err.Raise 5, "C", "negative"\n  End Sub\nEnd Class');
  assert.equal(await t.runtime.get(await t.runtime.create('C', [1]), 'log'), 'init new');
  const e = await rejection(t.runtime.create('C', [-1]));
  assert.deepEqual([e.number, e.message, e.source, e.line, e.script], [5, 'negative', 'C', 8, 'Test.bas']);
  assert.deepEqual(e.basicStack, [{ procedure: 'C.New', script: 'Test.bas', line: 8 }]);
});

test('invoke, get and set see public members only, and follow the rules of late binding', async function () {
  const t = await started(ACCOUNT);
  const rt = t.runtime;
  const a = await rt.create('Account', ['Ann', 10]);
  assert.equal((await rejection(rt.invoke(a, 'Secret', []))).number, 438);
  assert.equal((await rejection(rt.get(a, 'mBalance'))).number, 438);
  assert.equal((await rejection(rt.set(a, 'mBalance', 5))).number, 438);
  assert.equal((await rejection(rt.invoke(a, 'Nope', []))).number, 438);
  assert.equal((await rejection(rt.set(a, 'Balance', 5))).number, 438);
  assert.equal((await rejection(rt.invoke(a, 'Deposit', []))).number, 449);
  assert.equal((await rejection(rt.invoke(a, 'Deposit', [1, 2]))).number, 450);
  assert.equal((await rejection(rt.set(a, 'Owner', a))).number, 438);
  assert.equal((await rejection(rt.set(a, 'Partner', a))).number, 13);
  assert.equal((await rejection(rt.setObject(a, 'Partner', 5))).number, 424);
  assert.equal((await rejection(rt.setObject(a, 'Partner', await rt.call('Bag', [])))).number, 13);
  assert.equal((await rejection(rt.invoke(null, 'Describe', []))).number, 91);
  assert.equal((await rejection(rt.invoke(5, 'Describe', []))).number, 424);
  const e = await rejection(rt.invoke(a, 'Deposit', [-1]));
  assert.deepEqual([e.number, e.message, e.source, e.line], [5, 'Deposit must be positive', 'Account', 15]);
  assert.deepEqual(e.basicStack, [{ procedure: 'Account.Deposit', script: 'Test.bas', line: 15 }]);
  /* Properties with parameters, Property Set, array fields. */
  assert.equal(await rt.get(a, 'Rate', [21]), 42);
  await rt.set(a, 'Rate', 'high', [3]);
  assert.deepEqual(t.printed, ['rate 3 = high']);
  const b = await rt.create('Account', ['Ben']);
  await rt.setObject(a, 'Friend1', b);
  assert.equal(await rt.get(a, 'Partner'), b);
  await rt.set(a, 'Tags', 'second', [1]);
  assert.deepEqual(await rt.get(a, 'Tags'), [undefined, 'second', undefined]);
  assert.equal(await rt.get(a, 'Tags', [1]), 'second');
});

test('hasMember, typeName and isInstance are synchronous inspection', async function () {
  const rt = (await started(ACCOUNT)).runtime;
  const a = await rt.create('Account', ['Ann']);
  const bag = await rt.call('Bag', []);
  assert.deepEqual(['Describe', 'describe', 'Owner', 'Balance', 'Rate', 'Secret', 'mBalance', 'Changed', 'Nope'].map(function (n) { return rt.hasMember(a, n); }),
    [true, true, true, true, true, false, false, false, false]);
  assert.deepEqual([rt.hasMember(bag, 'Add'), rt.hasMember(bag, 'Exists'), rt.hasMember(await rt.call('Table', []), 'Exists'), rt.hasMember({ Title: 1 }, 'title'), rt.hasMember({}, 'x'), rt.hasMember(null, 'x'), rt.hasMember(5, 'x')],
    [true, false, true, true, false, false, false]);
  assert.deepEqual([rt.typeName(a), rt.typeName(bag), rt.typeName(5), rt.typeName('s'), rt.typeName(null), rt.typeName(undefined), rt.typeName(new Date()), rt.typeName([1])],
    ['Account', 'Collection', 'Integer', 'String', 'Nothing', 'Empty', 'Date', 'Variant()']);
  assert.deepEqual([rt.isInstance(bag, 'Collection'), rt.isInstance(bag, 'Dictionary'), rt.isInstance(bag, 'Account'), rt.isInstance(5, 'Account'), rt.isInstance(null, 'Account'), rt.isInstance(a, 'Nope')],
    [true, false, false, false, false, false]);
});

test('Collection and Dictionary cross as themselves; toArray gives their items or keys', async function () {
  const rt = (await started(ACCOUNT)).runtime;
  const bag = await rt.call('Bag', []);
  assert.ok(bag instanceof BasicScript.Collection);
  const items = rt.toArray(bag);
  assert.deepEqual(items.slice(0, 2), ['x', 2]);
  assert.equal(rt.typeName(items[2]), 'Account');
  assert.equal(await rt.get(bag, 'Count'), 3);
  await rt.invoke(bag, 'Add', ['more']);
  assert.equal(await rt.invoke(bag, 'Item', [4]), 'more');
  const table = await rt.call('Table', []);
  assert.ok(table instanceof BasicScript.Dictionary);
  assert.deepEqual(rt.toArray(table), ['one', 2]);
  assert.equal(await rt.get(table, 'Item', ['one']), 1);
  await rt.set(table, 'Item', 'uno', ['one']);
  assert.deepEqual(await rt.get(table, 'Items'), ['uno', 'two']);
  assert.throws(function () { rt.toArray({}); }, function (e) { return e instanceof BasicScript.RuntimeError && e.number === 13; });
  /* The same objects come back into scripts as what they are. */
  rt.load(BasicScript.compile('Function CountOf(c As Collection)\n  CountOf = c.Count\nEnd Function', { name: 'More.bas' }));
  assert.equal(await rt.call('CountOf', [bag]), 4);
  assert.equal((await rejection(rt.call('CountOf', [table]))).number, 13);
});

test('getVariable and setVariable: public module-level variables, with the conversions of their types', async function () {
  const t = await started(ACCOUNT);
  const rt = t.runtime;
  assert.equal(await rt.getVariable('Counter'), 0);
  await rt.setVariable('counter', 5.6);
  assert.equal(await rt.getVariable('COUNTER'), 6);
  await rt.setVariable('Label', 12);
  assert.equal(await rt.getVariable('Label'), '12');
  await rt.setVariable('Anything', [1, 'two']);
  assert.deepEqual(await rt.getVariable('Anything'), [1, 'two']);
  await rt.setVariable('Today', new Date(2026, 0, 2));
  assert.equal((await rt.getVariable('Today')).getTime(), new Date(2026, 0, 2).getTime());
  await rt.setVariable('List', ['a', 'b']);
  assert.deepEqual(await rt.getVariable('List'), ['a', 'b']);
  assert.deepEqual(await rt.getVariable('Fixed'), [0, 0]);
  const a = await rt.create('Account', ['Cur']);
  await rt.setVariable('Current', a);
  assert.equal(await rt.getVariable('Current'), a);
  await rt.setVariable('Current', null);
  assert.equal(await rt.getVariable('Current'), null);
  assert.equal((await rejection(rt.setVariable('Counter', 'abc'))).number, 13);
  assert.equal((await rejection(rt.setVariable('Counter', 3e10))).number, 6);
  assert.equal((await rejection(rt.setVariable('Counter', a))).number, 13);
  assert.equal((await rejection(rt.setVariable('Current', await rt.call('Bag', [])))).number, 13);
  assert.equal((await rejection(rt.setVariable('Fixed', [1, 2, 3]))).number, 13);
  assert.equal((await rejection(rt.getVariable('Hidden'))).number, 438);
  assert.equal((await rejection(rt.setVariable('Hidden', 1))).number, 438);
  assert.equal((await rejection(rt.getVariable('Nope'))).number, 438);
  assert.equal((await rejection(rt.getVariable('Make'))).number, 438);
  /* The script sees what the host stored. */
  rt.load(BasicScript.compile('Function Report()\n  Report = Counter & "/" & Label & "/" & UBound(List)\nEnd Function', { name: 'More.bas' }));
  assert.equal(await rt.call('Report', []), '6/12/1');
});

test('setVariable on a WithEvents variable attaches its handlers', async function () {
  const t = await started(ACCOUNT + '\nPublic WithEvents Watched As Account\nSub Watched_Changed(ByVal amount As Currency)\n  Debug.Print "changed by " & amount\nEnd Sub');
  const a = await t.runtime.create('Account', ['W']);
  await t.runtime.setVariable('Watched', a);
  await t.runtime.invoke(a, 'Deposit', [3]);
  await t.runtime.setVariable('Watched', null);
  await t.runtime.invoke(a, 'Deposit', [4]);
  assert.deepEqual(t.printed, ['changed by 3']);
});

test('hasClass and classNames tell what the loaded modules define', async function () {
  const t = make(ACCOUNT);
  assert.deepEqual([t.runtime.hasClass('account'), t.runtime.hasClass('Internal'), t.runtime.hasClass('IDescribed'), t.runtime.hasClass('Nope')], [true, false, false, false]);
  assert.deepEqual(t.runtime.classNames(), ['Account', 'Shape', 'Savings']);
  await t.runtime.run();
  assert.deepEqual(t.runtime.classNames(), ['Account', 'Shape', 'Savings']);
  assert.equal(t.runtime.hasClass('SAVINGS'), true);
});

test('the API links modules that are waiting, and reports link errors by rejecting', async function () {
  const t = make('Class C\n  Public n\nEnd Class');
  const c = await t.runtime.create('C', []);
  assert.equal(t.runtime.typeName(c), 'C');
  const bad = make('Dim x As Nope');
  assert.ok(await rejection(bad.runtime.create('C', [])) instanceof BasicScript.CompileError);
});

test('a failed link drops the classes, interfaces and enums of the modules that were being linked', async function () {
  const t = make('x = 1');
  await t.runtime.run();
  t.runtime.load(BasicScript.compile('Class Thing\n  Public n\nEnd Class\nInterface IThing\nEnd Interface\nEnum Kind\n  A\nEnd Enum\nDim w As Widget', { name: 'Bad.bas' }));
  assert.throws(function () { t.runtime.link(); }, BasicScript.CompileError);
  assert.equal(t.runtime.hasClass('Thing'), false);
  assert.equal((await rejection(t.runtime.create('Thing', []))).number, 438);
  t.runtime.load(BasicScript.compile('Class Thing\n  Public Function Who()\n    Who = "second"\n  End Function\nEnd Class\nInterface IThing\nEnd Interface\nEnum Kind\n  B = 5\nEnd Enum\nDebug.Print B', { name: 'Good.bas' }));
  await t.runtime.run();
  assert.deepEqual(t.printed, ['5']);
  assert.equal(await t.runtime.invoke(await t.runtime.create('Thing', []), 'Who', []), 'second');
});

test('a class of a module loaded later may inherit from, and be used by, what was linked before', async function () {
  const t = await started('Class Base\n  Public Overridable Function Who()\n    Who = "base"\n  End Function\nEnd Class\nFunction Ask(b As Base)\n  Ask = b.Who()\nEnd Function');
  t.runtime.load(BasicScript.compile('Class Late\n  Inherits Base\n  Public Overrides Function Who()\n    Who = "late over " & MyBase.Who()\n  End Function\nEnd Class\nDebug.Print Ask(New Late)', { name: 'Late.bas' }));
  await t.runtime.run();
  assert.deepEqual(t.printed, ['late over base']);
  assert.deepEqual(t.runtime.classNames(), ['Base', 'Late']);
});

/* ---- 9.2 Host types ----------------------------------------------------------------- */

function typedRuntime(source, extra) {
  const storage = { kind: 'storage', Name: 'disk', Read: function () { return 'data'; } };
  const button = { Type: 'Button', Caption: 'ok' };
  const options = Object.assign({
    types: {
      Storage: function (value) { return value !== null && typeof value === 'object' && value.kind === 'storage'; },
      Button: function (value) { return !!value && value.Type === 'Button'; }
    },
    globals: { Disk: storage, OkButton: button, Other: { Name: 'other' } }
  }, extra);
  return started(source, options);
}

test('a host type makes declarations possible: the variable starts as Nothing and accepts what the test accepts', async function () {
  const source = 'Dim d As Storage, b As button\nDebug.Print d Is Nothing\nSet d = Disk\nSet b = OkButton\nDebug.Print d.Name; d.Read(); b.Caption; TypeOf d Is Storage; TypeOf d Is Button; TypeOf b Is Button; TypeOf Other Is Storage\nSet d = Nothing\nDebug.Print d Is Nothing';
  assert.deepEqual((await typedRuntime(source)).printed, ['True', 'diskdataokTrueFalseTrueFalse', 'True']);
});

test('Set with an object the test rejects is error 13, for variables, parameters, fields and results', async function () {
  const cases = [
    'Dim d As Storage\nSet d = Other',
    'Dim d As Storage\nSet d = New Collection',
    'Sub Use(d As Storage)\nEnd Sub\nUse OkButton',
    'Class Holder\n  Public d As Storage\nEnd Class\nDim h As New Holder\nSet h.d = Other',
    'Function F() As Storage\n  Set F = Other\nEnd Function\nSet x = F()',
    'Dim a(1) As Storage\nSet a(0) = Other'
  ];
  for (const source of cases) {
    const e = await rejection(typedRuntime(source));
    assert.equal(e.number, 13, source);
  }
  assert.deepEqual((await typedRuntime('Class Holder\n  Public d As Storage\nEnd Class\nDim h As New Holder, a(1) As Storage\nSet h.d = Disk\nSet a(1) = Disk\nDebug.Print h.d.Name; a(1).Name; a(0) Is Nothing')).printed, ['diskdiskTrue']);
});

test('members of a host-typed variable are late bound', async function () {
  const e = await rejection(typedRuntime('Dim d As Storage\nSet d = Disk\nd.Format'));
  assert.equal(e.number, 438);
  assert.equal(e.line, 3);
});

test('a type name is resolved at link time: script classes first, then built-in types, then host types', async function () {
  /* A class of the script hides the host type of the same name. */
  const t = await typedRuntime('Class Storage\n  Public Function Name()\n    Name = "mine"\n  End Function\nEnd Class\nDim s As Storage\nSet s = New Storage\nDebug.Print s.Name()');
  assert.deepEqual(t.printed, ['mine']);
  /* resolveType is the fallback, asked by name. */
  const asked = [];
  const r = await typedRuntime('Dim w As Widget, s As Storage\nSet w = Other\nDebug.Print TypeOf w Is Widget', {
    resolveType: function (name) {
      asked.push(name);
      return name === 'Widget' ? function (value) { return typeof value.Name === 'string'; } : undefined;
    }
  });
  assert.deepEqual(r.printed, ['True']);
  assert.deepEqual(asked, ['Widget']);
  const e = await rejection(typedRuntime('Dim x As Gadget', { resolveType: function () { return undefined; } }));
  assert.ok(e instanceof BasicScript.CompileError);
  assert.match(e.message, /Unknown type 'Gadget'/);
  /* A host type cannot be created or inherited from. */
  assert.match((await rejection(typedRuntime('Set x = New Storage'))).message, /'Storage' is a host type and cannot be created with New/);
  assert.match((await rejection(typedRuntime('Class C\n  Inherits Storage\nEnd Class'))).message, /'Storage' is a host type, not a host class, and cannot be inherited from/);
});

test('isInstance asks host types too', async function () {
  const t = await typedRuntime('x = 1');
  assert.deepEqual([t.runtime.isInstance({ kind: 'storage' }, 'Storage'), t.runtime.isInstance({}, 'Storage'), t.runtime.isInstance({ Type: 'Button' }, 'button')], [true, false, true]);
});

/* ---- 9.3 Events from host objects ------------------------------------------------------ */

test('a WithEvents variable subscribes its handler procedures through hostListen', async function () {
  const button = new Control('Button', 'ok', ['Click', 'Focus']);
  const source = 'Dim WithEvents btn As Object\nPublic clicks\nSub btn_Click(ByVal x, ByVal y)\n  clicks = clicks + x\n  Debug.Print "click " & x & " " & y\nEnd Sub\nSub btn_FOCUS()\n  Debug.Print "focus"\nEnd Sub\nSub Other()\nEnd Sub\nSet btn = OkButton';
  const t = await started(source, { globals: { OkButton: button } });
  assert.deepEqual(button.log, ['listen Click', 'listen Focus']);
  assert.deepEqual([button.count('Click'), button.count('Focus')], [1, 1]);
  await button.emit('Click', 2, 'a');
  await button.emit('Focus');
  await button.emit('Click', 3, 'b');
  assert.deepEqual(t.printed, ['click 2 a', 'focus', 'click 3 b']);
  assert.equal(await t.runtime.getVariable('clicks'), 5);
});

test('the callback resolves when the handler has finished and rejects with the RuntimeError if it failed', async function () {
  const button = new Control('Button', 'ok', ['Click']);
  let release;
  const gate = new Promise(function (resolve) { release = resolve; });
  const source = 'Dim WithEvents btn As Object\nSub btn_Click(ByVal mode)\n  If mode = "fail" Then Err.Raise 7, "btn", "handler failed"\n  If mode = "wait" Then Debug.Print "waited for " & Gate.Value\n  Debug.Print "done " & mode\nEnd Sub\nSet btn = OkButton';
  const t = await started(source, { globals: { OkButton: button, Gate: { get Value() { return gate; } } } });
  let finished = false;
  const waiting = button.emit('Click', 'wait').then(function () { finished = true; });
  await new Promise(function (resolve) { setTimeout(resolve, 10); });
  assert.equal(finished, false, 'the handler is suspended on the host promise');
  /* Another event is handled while the first handler waits. */
  await button.emit('Click', 'quick');
  assert.deepEqual(t.printed, ['done quick']);
  release('gate');
  await waiting;
  assert.deepEqual(t.printed, ['done quick', 'waited for gate', 'done wait']);
  const e = await rejection(button.emit('Click', 'fail'));
  assert.ok(e instanceof BasicScript.RuntimeError);
  assert.deepEqual([e.number, e.message, e.source, e.line], [7, 'handler failed', 'btn', 3]);
  assert.deepEqual(e.basicStack, [{ procedure: 'btn_Click', script: 'Test.bas', line: 3 }]);
  /* Arguments follow the rules of runtime.call. */
  assert.equal((await rejection(button.emit('Click'))).number, 449);
  assert.equal((await rejection(button.emit('Click', 1, 2))).number, 450);
});

test('unsubscribing happens when the variable is set to something else or to Nothing', async function () {
  const first = new Control('Button', 'first', ['Click']);
  const second = new Control('Button', 'second', ['Click']);
  const source = 'Public WithEvents btn As Object\nSub btn_Click()\n  Debug.Print "click on " & btn.Name\nEnd Sub\nSub Use(b)\n  Set btn = b\nEnd Sub';
  const t = await started(source);
  await t.runtime.call('Use', [first]);
  assert.deepEqual([first.count('Click'), second.count('Click')], [1, 0]);
  await t.runtime.call('Use', [second]);
  assert.deepEqual([first.count('Click'), second.count('Click')], [0, 1]);
  await first.emit('Click');
  await second.emit('Click');
  await t.runtime.call('Use', [null]);
  assert.deepEqual([first.count('Click'), second.count('Click')], [0, 0]);
  assert.deepEqual(t.printed, ['click on second']);
});

test('an object without the hook in a WithEvents variable that has handlers is error 459', async function () {
  const e = await rejection(started('Dim WithEvents o As Object\nSub o_Click()\nEnd Sub\nx = 1\nSet o = Plain', { globals: { Plain: { Name: 'plain' } } }));
  assert.deepEqual([e.number, e.line, e.message], [459, 5, 'Object or class does not support the set of events']);
  /* Without handler procedures the object is not asked for anything. */
  const t = await started('Dim WithEvents o As Object\nSet o = Plain\nDebug.Print o.Name', { globals: { Plain: { Name: 'plain' } } });
  assert.deepEqual(t.printed, ['plain']);
});

test('a handler whose event the object says it does not have stays an ordinary procedure, with a warning', async function () {
  const button = new Control('Button', 'ok', ['Click']);
  const heard = [];
  const source = 'Dim WithEvents btn As Object\nSub btn_Click()\nEnd Sub\nSub btn_Hover()\n  Debug.Print "hover called directly"\nEnd Sub\nSet btn = OkButton\nSet btn = OkButton\nbtn_Hover';
  const t = await started(source, { globals: { OkButton: button }, host: { warn: function (w) { heard.push(w); } } });
  assert.deepEqual(t.printed, ['hover called directly']);
  assert.deepEqual(t.runtime.warnings, [{ message: '\'btn_Hover\' looks like an event handler, but the object in \'btn\' has no event \'Hover\'; it is an ordinary procedure', script: 'Test.bas', line: 4, column: 1 }]);
  assert.deepEqual(heard, t.runtime.warnings);
  assert.equal(button.count('Click'), 1);
});

test('a WithEvents variable of a host type, as a field of a class: Me is the instance', async function () {
  const a = new Control('Button', 'a', ['Click']);
  const b = new Control('Button', 'b', ['Click']);
  const source = 'Class Counter\n  Private WithEvents btn As Button\n  Public n\n  Public Sub Watch(b As Button)\n    Set btn = b\n  End Sub\n  Private Sub btn_Click(ByVal by)\n    n = n + by\n  End Sub\nEnd Class\nPublic one As New Counter, two As New Counter\none.Watch ButtonA\ntwo.Watch ButtonB';
  const t = await started(source, { globals: { ButtonA: a, ButtonB: b }, types: { Button: function (v) { return v instanceof Control; } } });
  await a.emit('Click', 1);
  await b.emit('Click', 10);
  await a.emit('Click', 2);
  assert.equal(await t.runtime.get(await t.runtime.getVariable('one'), 'n'), 3);
  assert.equal(await t.runtime.get(await t.runtime.getVariable('two'), 'n'), 10);
});

test('errors from host code are 440 and are caught like any other; Err.Description is the host message', async function () {
  const host = {
    Fail: function () { throw new Error('the disk is full'); },
    Later: function () { return Promise.reject(new Error('the network is down')); }
  };
  const source = 'On Error Resume Next\nHost.Fail\nDebug.Print Err.Number; Err.Description; " "; Err.Source; Err.Line\nx = Host.Later()\nDebug.Print Err.Number; Err.Description; Err.Line\nOn Error GoTo Trap\nHost.Fail\nDebug.Print "resumed"\nEnd\nTrap:\nDebug.Print "trapped " & Err.Number\nResume Next';
  const t = await started(source, { globals: { Host: host } });
  assert.deepEqual(t.printed, ['440the disk is full Test.bas2', '440the network is down4', 'trapped 440', 'resumed']);
});

/* ---- 9.4 Host base classes ---------------------------------------------------------------- */

function pageRuntime(source, extra) {
  const pages = [];
  const options = Object.assign({
    hostClasses: {
      FormPage: {
        create: function (className, args) {
          const page = new Control('FormPage', className, ['Load', 'Unload']);
          page.Title = '';
          page.args = args;
          page.Show = function () { return 'host shows ' + page.Title; };
          pages.push(page);
          return page;
        },
        events: ['Load', 'Unload'],
        selfName: 'Page'
      }
    },
    types: { Control: function (value) { return value instanceof Control; } }
  }, extra);
  const t = make(source, options);
  t.pages = pages;
  return t;
}

const HOME = [
  'Class Home',
  '    Inherits FormPage',
  '    Private visits As Long',
  '    Public Sub Greet()',
  '        visits = visits + 1',
  '        Me.Title = "Visit " & visits',
  '    End Sub',
  '    Public Function Summary()',
  '        Summary = Title & "/" & Me.Name & "/" & Describe()',
  '    End Function',
  'End Class',
  ''
].join('\n');

test('a class on a host class: each instance owns a host base object, and members not in the script chain reach it', async function () {
  const t = pageRuntime(HOME + 'Dim h As New Home, o As Object\nh.Greet : h.Greet\nDebug.Print h.Title; " "; h.Summary(); " "; h.Describe()\nSet o = h\no.Title = "set from outside"\nDebug.Print o.Title; TypeName(h); TypeOf h Is Home');
  await t.runtime.run();
  assert.deepEqual(t.printed, ['Visit 2 Visit 2/Home/FormPage Home FormPage Home', 'set from outsideHomeTrue']);
  assert.equal(t.pages.length, 1);
  assert.equal(t.pages[0].Title, 'set from outside');
  assert.deepEqual(t.pages[0].args, []);
});

test('the arguments of MyBase.New go to create, with the name of the class', async function () {
  const source = 'Class Home\n  Inherits FormPage\n  Public Sub New(ByVal title)\n    MyBase.New title, 2, Array("a")\n    Me.Title = title\n  End Sub\nEnd Class\nClass Special\n  Inherits Home\n  Public Sub New()\n    MyBase.New "special"\n  End Sub\nEnd Class\nDim h As New Home("plain"), s As New Special\nDebug.Print h.Title; s.Title; s.Name';
  const t = pageRuntime(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['plainspecialSpecial']);
  assert.deepEqual(t.pages.map(function (p) { return [p.Name, p.args]; }), [['Home', ['plain', 2, ['a']]], ['Special', ['special', 2, ['a']]]]);
});

test('construction order with a host base: field defaults, MyBase.New arguments, create, Class_Initialize, Sub New, event binding', async function () {
  const order = [];
  const source = [
    'Class Part',
    '  Public Sub New()',
    '    Note "field"',
    '  End Sub',
    'End Class',
    'Class Home',
    '  Inherits FormPage',
    '  Private p As New Part',
    '  Private Sub Class_Initialize()',
    '    Note "Class_Initialize of Home, Title is [" & Title & "]"',
    '  End Sub',
    '  Public Sub New()',
    '    MyBase.New Arg()',
    '    Note "Sub New of Home"',
    '  End Sub',
    '  Private Function Arg()',
    '    Note "arguments"',
    '  End Function',
    '  Private Sub Page_Load()',
    '  End Sub',
    'End Class',
    'Class Derived',
    '  Inherits Home',
    '  Private Sub Class_Initialize()',
    '    Note "Class_Initialize of Derived"',
    '  End Sub',
    '  Public Sub New()',
    '    Note "Sub New of Derived"',
    '  End Sub',
    'End Class',
    'Dim d As New Derived',
    'Note "created"'
  ].join('\n');
  const t = pageRuntime(source, { globals: { Note: function (text) { order.push(text); } } });
  const create = t.runtime._hostClass('FormPage').def.create;
  t.runtime._hostClass('FormPage').def.create = function (className, args) {
    order.push('create ' + className);
    const page = create(className, args);
    page.Title = 'fresh';
    const listen = page[BasicScript.hostListen];
    page[BasicScript.hostListen] = function (event, callback) {
      order.push('listen ' + event);
      return listen.call(page, event, callback);
    };
    return page;
  };
  await t.runtime.run();
  assert.deepEqual(order, ['field', 'arguments', 'create Derived', 'Class_Initialize of Home, Title is [fresh]', 'Class_Initialize of Derived', 'Sub New of Home', 'Sub New of Derived', 'listen Load', 'created']);
});

test('create may return a promise', async function () {
  const t = pageRuntime('Class Slow\n  Inherits Later\n  Public Sub New()\n    Debug.Print "constructing, Title is " & Title\n  End Sub\nEnd Class\nDebug.Print "before"\nDim s As New Slow\nDebug.Print "after " & s.Title', {
    hostClasses: {
      Later: {
        create: function (className) {
          return new Promise(function (resolve) { setTimeout(function () { resolve({ Title: 'made for ' + className }); }, 5); });
        }
      }
    }
  });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['before', 'constructing, Title is made for Slow', 'after made for Slow']);
});

test('the two are one object to scripts: a linked host object that comes into a script is the script instance', async function () {
  const source = HOME + [
    'Public home As New Home',
    'Function Check(ByVal x)',
    '  Check = (x Is home) & " " & TypeName(x) & " " & (TypeOf x Is Home) & " " & (TypeOf x Is Control)',
    '  x.Greet',
    'End Function',
    'Function FromGlobal()',
    '  FromGlobal = Check(Registry.First)',
    'End Function',
    'Function Typed(h As Home)',
    '  Typed = h.Summary()',
    'End Function',
    'Sub Store()',
    '  Set Registry.Kept = home',
    '  Registry.Keep home',
    'End Sub'
  ].join('\n');
  const registry = { First: null, Kept: null, args: [], Keep: function (x) { this.args.push(x); } };
  const t = pageRuntime(source, { globals: { Registry: registry } });
  await t.runtime.run();
  const page = t.pages[0];
  const instance = t.runtime.scriptObjectOf(page);
  assert.ok(instance instanceof BasicScript.Instance);
  assert.equal(page[BasicScript.scriptSelf], instance);
  assert.equal(t.runtime.hostObjectOf(instance), page);
  assert.equal(t.runtime.hostObjectOf(page), page);
  assert.equal(t.runtime.scriptObjectOf(instance), instance);
  assert.equal(t.runtime.scriptObjectOf({}), null);
  assert.equal(t.runtime.hostObjectOf({}), null);
  /* From an argument, from a member of a global. */
  assert.equal(await t.runtime.call('Check', [page]), 'True Home True True');
  registry.First = page;
  assert.equal(await t.runtime.call('FromGlobal', []), 'True Home True True');
  assert.equal(await t.runtime.call('Typed', [page]), 'Visit 2/Home/FormPage Home');
  /* Passed to host code, the host receives the host base object. */
  await t.runtime.call('Store', []);
  assert.equal(registry.Kept, page);
  assert.equal(registry.args[0], page);
  assert.equal(await t.runtime.getVariable('home'), page);
  /* The API takes either. */
  assert.equal(await t.runtime.invoke(page, 'Summary', []), 'Visit 2/Home/FormPage Home');
  assert.equal(await t.runtime.get(instance, 'Title'), 'Visit 2');
  await t.runtime.set(page, 'Title', 'by host');
  assert.equal(page.Title, 'by host');
  assert.deepEqual([t.runtime.typeName(page), t.runtime.isInstance(page, 'Home'), t.runtime.isInstance(page, 'FormPage'), t.runtime.isInstance(page, 'Control'), t.runtime.hasMember(page, 'Greet'), t.runtime.hasMember(page, 'Title'), t.runtime.hasMember(page, 'Nope')],
    ['Home', true, true, true, true, true, false]);
  /* create resolves to the instance. */
  const made = await t.runtime.create('Home', []);
  assert.ok(made instanceof BasicScript.Instance);
  assert.equal(t.runtime.hostObjectOf(made), t.pages[1]);
});

test('a script member takes precedence over a host member of the same name; MyBase reaches the host object directly', async function () {
  const source = 'Class Home\n  Inherits FormPage\n  Public Function Show()\n    Show = "script shows, then " & MyBase.Show()\n  End Function\n  Public Function Describe()\n    Describe = "script describes"\n  End Function\n  Public Sub Rename(t)\n    MyBase.Title = t\n  End Sub\nEnd Class\nPublic h As New Home\nh.Rename "T"\nDebug.Print h.Show(); " / "; h.Describe()';
  const t = pageRuntime(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['script shows, then host shows T / script describes']);
  /* The host keeps calling its own. */
  assert.equal(t.pages[0].Show(), 'host shows T');
  assert.equal(t.pages[0].Describe(), 'FormPage Home');
});

test('early binding does not refuse names the script chain does not have; what the host lacks too is error 438', async function () {
  const t = pageRuntime(HOME + 'Dim h As New Home\nh.Caption = "typed receiver, host member"\nDebug.Print h.Caption\nh.Nope = 1');
  const e = await rejection(t.runtime.run());
  assert.deepEqual(t.printed, ['typed receiver, host member']);
  assert.deepEqual([e.number, e.line], [438, 15]);
  /* Inside the class, a bare name that nothing declares is a member of the host object too. */
  const inside = pageRuntime('Class Home\n  Inherits FormPage\n  Sub T()\n    Caption = "bare"\n    Debug.Print Caption & " " & Me.Caption\n    Nope = 1\n  End Sub\nEnd Class\nDim h As New Home\nh.T');
  const e2 = await rejection(inside.runtime.run());
  assert.deepEqual(inside.printed, ['bare bare']);
  assert.deepEqual([e2.number, e2.line], [438, 6]);
  /* Under Option Explicit such a name must be declared somewhere: the host class can list its members. */
  const strict = 'Option Explicit\nDim Caption\nClass Home\n  Inherits FormPage\n  Sub T()\n    Title = "listed"\n    Caption = "the module variable"\n    Debug.Print Title & " / " & Me.Title & " / " & Caption\n  End Sub\nEnd Class\nDim h As New Home\nh.T\nDebug.Print Caption';
  const e3 = await rejection(pageRuntime(strict).runtime.run());
  assert.ok(e3 instanceof BasicScript.CompileError);
  assert.deepEqual(e3.errors.map(function (x) { return x.line + ': ' + x.message; }), ['6: Variable not defined: Title']);
  const listed = pageRuntime(strict);
  listed.runtime._hostClass('FormPage').def.members = ['Title', 'Show'];
  await listed.runtime.run();
  assert.deepEqual(listed.printed, ['listed / listed / the module variable', 'the module variable']);
  /* A listed member comes before a module-level name; a name that is not listed is an ordinary name. */
  const shadow = pageRuntime('Dim Title, Other\nTitle = "module"\nClass Home\n  Inherits FormPage\n  Sub T()\n    Title = "host"\n    Other = "module too"\n    Local1 = 5\n    Debug.Print Local1\n  End Sub\nEnd Class\nDim h As New Home\nh.T\nDebug.Print Title; " "; h.Title; " "; Other');
  shadow.runtime._hostClass('FormPage').def.members = ['Title'];
  await shadow.runtime.run();
  assert.deepEqual(shadow.printed, ['5', 'module host module too']);
});

test('a class derived from a host class can itself be inherited from and overridden', async function () {
  const source = HOME + 'Class Better\n  Inherits Home\n  Public Sub Twice()\n    Greet\n    Greet\n    Title = Title & "!"\n  End Sub\nEnd Class\nDim b As New Better, h As Home\nb.Twice\nSet h = b\nDebug.Print h.Title; " "; h.Summary(); TypeOf b Is Home';
  const t = pageRuntime(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['Visit 2! Visit 2!/Better/FormPage BetterTrue']);
});

test('events of the host base object are handled by procedures named selfName_Event', async function () {
  const source = 'Class Home\n  Inherits FormPage\n  Public loads\n  Private Sub Page_Load(ByVal why)\n    loads = loads + 1\n    Debug.Print "loaded " & why & " on " & Me.Name\n  End Sub\n  Private Sub Page_Unload()\n    Debug.Print "unloaded"\n  End Sub\n  Sub Page_Resize()\n  End Sub\nEnd Class\nClass Child\n  Inherits Home\nEnd Class\nPublic h As New Home, c As New Child';
  const t = pageRuntime(source);
  await t.runtime.run();
  assert.deepEqual(t.pages[0].log, ['listen Load', 'listen Unload']);
  await t.pages[0].emit('Load', 'first');
  await t.pages[1].emit('Load', 'second');
  await t.pages[0].emit('Unload');
  assert.deepEqual(t.printed, ['loaded first on Home', 'loaded second on Child', 'unloaded']);
  assert.equal(await t.runtime.get(t.pages[0], 'loads'), 1);
  /* The host class lists its events, so a name that is none of them is known at link time. */
  assert.deepEqual(t.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['11: \'Page_Resize\' looks like an event handler, but \'FormPage\' has no event \'Resize\'; it is an ordinary procedure']);
});

test('selfName defaults to Me; without an events list the host object is asked, and warns when it has no such event', async function () {
  const made = [];
  const source = 'Class Box\n  Inherits Panel\n  Sub Me_Open()\n    Debug.Print "opened"\n  End Sub\n  Sub Me_Shut()\n  End Sub\nEnd Class\nDim b As New Box';
  const t = make(source, { hostClasses: { Panel: { create: function () { const c = new Control('Panel', 'p', ['Open']); made.push(c); return c; } } } });
  await t.runtime.run();
  await made[0].emit('Open');
  assert.deepEqual(t.printed, ['opened']);
  assert.deepEqual(t.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['6: \'Me_Shut\' looks like an event handler, but \'Panel\' has no event \'Shut\'; it is an ordinary procedure']);
  /* A host base object that cannot raise events at all is error 459 when the class has such handlers. */
  const e = await rejection(make(source, { hostClasses: { Panel: { create: function () { return { Name: 'mute' }; } } } }).runtime.run());
  assert.deepEqual([e.number, e.line], [459, 9]);
});

test('events of the members of the host base object are handled by procedures named member_Event', async function () {
  const source = [
    'Class Home',
    '  Inherits FormPage',
    '  Public log',
    '  Private Sub btnSave_Click(ByVal n)',
    '    log = log & "save" & n & " "',
    '  End Sub',
    '  Private Sub btn_Save_Click(ByVal n)',
    '    log = log & "btn_Save" & n & " "',
    '  End Sub',
    '  Private Sub btnSave_Hover()',
    '  End Sub',
    '  Private Sub lblTitle_Click()',
    '  End Sub',
    '  Private Sub Title_Click()',
    '  End Sub',
    '  Private Sub Describe_Click()',
    '  End Sub',
    '  Private Sub missing_Click()',
    '  End Sub',
    '  Public Sub Helper_()',
    '  End Sub',
    'End Class',
    'Public h As New Home'
  ].join('\n');
  const t = pageRuntime(source);
  const create = t.runtime._hostClass('FormPage').def.create;
  let described = 0;
  t.runtime._hostClass('FormPage').def.create = function (className, args) {
    const page = create(className, args);
    page.Add('Button', 'btnSave', ['Click']);
    page.Add('Button', 'btn_Save', ['Click']);
    page.Add('Label', 'lblTitle', []);
    page.Describe = function () { described++; return 'x'; };
    return page;
  };
  await t.runtime.run();
  const page = t.pages[0];
  assert.deepEqual([page.btnSave.count('Click'), page.btn_Save.count('Click')], [1, 1]);
  await page.btnSave.emit('Click', 1);
  await page.btn_Save.emit('Click', 2);
  assert.equal(await t.runtime.get(page, 'log'), 'save1 btn_Save2 ');
  assert.equal(described, 0, 'a member that is a function is not called to find out');
  /* The split is at the last underscore; members that are not objects with the hook, or do not exist, are left alone. */
  assert.deepEqual(t.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), [
    '10: \'btnSave_Hover\' looks like an event handler, but \'btnSave\' has no event \'Hover\'; it is an ordinary procedure',
    '12: \'lblTitle_Click\' looks like an event handler, but \'lblTitle\' has no event \'Click\'; it is an ordinary procedure'
  ]);
});

test('rebind drops the member subscriptions and makes them afresh', async function () {
  const source = 'Class Home\n  Inherits FormPage\n  Private Sub btnGo_Click()\n    Debug.Print "go on " & Me.btnGo.Name\n  End Sub\n  Private Sub Page_Load()\n    Debug.Print "load"\n  End Sub\nEnd Class\nPublic h As New Home';
  const t = pageRuntime(source);
  await t.runtime.run();
  const page = t.pages[0];
  const first = page.Add('Button', 'btnGo', ['Click']);
  await first.emit('Click');
  assert.deepEqual(t.printed, [], 'not bound yet: the member arrived after the instance was created');
  t.runtime.rebind(page);
  t.runtime.rebind(t.runtime.scriptObjectOf(page));
  assert.equal(first.count('Click'), 1);
  await first.emit('Click');
  const second = page.Add('Button', 'btnGo', ['Click']);
  t.runtime.rebind(page);
  assert.deepEqual([first.count('Click'), second.count('Click'), page.count('Load')], [0, 1, 1]);
  await second.emit('Click');
  await page.emit('Load');
  assert.deepEqual(t.printed, ['go on btnGo', 'go on btnGo', 'load']);
  t.runtime.rebind({});
  t.runtime.rebind(null);
});

test('a WithEvents variable of a class on a host class hears script events and host events alike', async function () {
  const source = 'Class Home\n  Inherits FormPage\n  Public Event Visited(n)\n  Public Sub Visit()\n    RaiseEvent Visited(1)\n  End Sub\nEnd Class\nDim WithEvents h As Home\nSub h_Visited(n)\n  Debug.Print "visited " & n\nEnd Sub\nSub h_Unload()\n  Debug.Print "unload heard from outside"\nEnd Sub\nSet h = New Home\nh.Visit';
  const t = pageRuntime(source);
  await t.runtime.run();
  await t.pages[0].emit('Unload');
  assert.deepEqual(t.printed, ['visited 1', 'unload heard from outside']);
});

test('a host class: what is refused', async function () {
  const e = await rejection(pageRuntime('Class Home\n  Inherits FormPage\nEnd Class\nDim h As New Home', { hostClasses: { FormPage: { create: function () { return null; } } } }).runtime.run());
  assert.deepEqual([e.number, e.line], [429, 4]);
  assert.match(e.message, /the host class 'FormPage' did not provide an object for 'Home'/);
  const e2 = await rejection(pageRuntime('Class Home\n  Inherits FormPage\nEnd Class\nDim h As New Home', { hostClasses: { FormPage: { create: function () { throw new Error('no more pages'); } } } }).runtime.run());
  assert.deepEqual([e2.number, e2.message, e2.line], [440, 'no more pages', 4]);
  const shared = { Title: 'one object' };
  const e3 = await rejection(pageRuntime('Class Home\n  Inherits FormPage\nEnd Class\nDim a As New Home\nDim b As New Home', { hostClasses: { FormPage: { create: function () { return shared; } } } }).runtime.run());
  assert.deepEqual([e3.number, e3.line], [429, 5]);
  /* Without a Runtime that knows the host class, the name is unknown. */
  const e4 = await rejection(make('Class Home\n  Inherits FormPage\nEnd Class').runtime.run());
  assert.match(e4.message, /Unknown class 'FormPage'/);
  /* For Each goes to the host object. */
  const t = pageRuntime('Class Home\n  Inherits FormPage\nEnd Class\nDim h As New Home, v\nFor Each v In h\n  Debug.Print v\nNext', { hostClasses: { FormPage: { create: function () { return { [BasicScript.hostEnumerate]: function () { return ['a', 'b']; } }; } } } });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['a', 'b']);
});

test('resolveHostClass is the fallback for host classes', async function () {
  const asked = [];
  const t = make('Class Home\n  Inherits Anything\n  Sub Top_Ping()\n    Debug.Print "ping"\n  End Sub\nEnd Class\nPublic h As New Home\nDebug.Print h.Kind', {
    resolveHostClass: function (name) {
      asked.push(name);
      return name === 'Anything' ? { selfName: 'Top', create: function () { const c = new Control('Any', 'x', ['Ping']); c.Kind = 'resolved'; return c; } } : undefined;
    }
  });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['resolved']);
  assert.ok(asked.indexOf('Anything') >= 0);
  await (await t.runtime.getVariable('h')).emit('Ping');
  assert.deepEqual(t.printed, ['resolved', 'ping']);
});

/* ---- 10 Warnings ------------------------------------------------------------------------------ */

test('runtime.warnings collects the findings of linking and binding, once each; host.warn is told as they are found', async function () {
  const heard = [];
  const t = make({
    'A.bas': 'Class S\n  Public Event E()\nEnd Class\nDim WithEvents s As S\nSub s_Typo()\nEnd Sub',
    'B.bas': 'x = 1'
  }, { host: { warn: function (w) { heard.push(w.script + ':' + w.line); throw new Error('a failing warn function is ignored'); } } });
  assert.deepEqual(t.runtime.warnings, []);
  t.runtime.link();
  assert.equal(t.runtime.warnings.length, 1);
  assert.deepEqual(Object.keys(t.runtime.warnings[0]).sort(), ['column', 'line', 'message', 'script']);
  await t.runtime.run();
  assert.deepEqual(heard, ['A.bas:5']);
  /* BasicScript.compile on its own keeps them to itself: the Runtime reports them when it links. */
  BasicScript.compile('Class S\n  Public Event E()\nEnd Class\nDim WithEvents s As S\nSub s_Typo()\nEnd Sub');
});

test('the symbols for the host are exported', function () {
  assert.equal(typeof BasicScript.hostListen, 'symbol');
  assert.equal(typeof BasicScript.scriptSelf, 'symbol');
});
