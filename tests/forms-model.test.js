'use strict';

/*
 * What a control is (forms/model.js): control types and their interfaces, properties,
 * events, containers and naming scopes, with types made up for the tests. The palette
 * BasicScript comes with is in forms-palette.test.js, and forms through the engine in
 * forms.test.js. Brought over from WebStarter's tests/unit/controls.test.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const F = require(path.join(__dirname, '..', 'forms.js'));

const BOX = { name: 'Box', extends: 'Container', properties: { Caption: 'String' } };
const BUTTON = {
  name: 'Button',
  properties: {
    Caption: { type: 'String', default: 'Go' },
    Style: { type: 'String', choices: ['primary', 'secondary'] },
    Width: { type: 'Integer', default: 10 },
    Ratio: 'Double',
    Flag: 'Boolean',
    Items: 'Array',
    Tag: 'Variant',
    Double: { type: 'Integer', readOnly: true, get: function (control) { return control.Width * 2; } },
    Shout: { type: 'String', get: function (c) { return c._values.shout || ''; }, set: function (c, v) { c._values.shout = v.toUpperCase(); } }
  },
  methods: {
    Press: function () { this.fire('Click', 'pressed'); },
    Grow: { params: ['by As Integer'], returns: 'Integer', call: function (by) { this.Width = this.Width + by; return this.Width; } }
  },
  events: { Click: ['how As String'] },
  init: function (control) { control._initialised = true; }
};

function setup() {
  const controls = new F.ControlRegistry();
  controls.define(BOX, 'test');
  controls.define(BUTTON, 'test');
  return controls;
}

/** Asserts that fn throws a forms error of the given code. */
function code(expected) {
  return function (error) {
    if (!(error instanceof F.Error) || error.code !== expected) {
      throw new Error('expected a forms error with code ' + expected + ', got: ' + (error && (error.code || error.name)) + ' - ' + (error && error.message));
    }
    return true;
  };
}

/** Runs fn with the errors that nobody takes collected, in place of the console. */
async function reporting(fn) {
  const reports = [];
  const original = F.report;
  F.report = function (error, context) { reports.push(error.message + ' | ' + context); };
  try {
    await fn();
  } finally {
    F.report = original;
  }
  return reports;
}

/* ---- types ---- */

test('a new registry knows the Control, Container and Input interfaces', function () {
  const controls = new F.ControlRegistry();
  assert.deepEqual(controls.interfaces.members('Control').map(function (m) { return m.name; }),
    ['SetFocus', 'Refresh', 'ScrollIntoView', 'Name', 'Type', 'Parent', 'Container', 'Visible', 'Enabled', 'InDesignTime',
      'ToolTip', 'Tag', 'TabStop', 'Cell', 'X', 'Y', 'Width', 'Height', 'Click', 'DblClick', 'GotFocus', 'LostFocus', 'KeyDown']);
  const own = function (name) {
    const iface = controls.interfaces.get(name);
    return iface.methods.concat(iface.properties, iface.events).map(function (m) { return m.name; });
  };
  assert.deepEqual(own('Container'), ['Add', 'Remove', 'Find', 'Validate', 'Controls']);
  assert.deepEqual(own('Input').sort(), ['Change', 'Error', 'Locked', 'Modified', 'Required', 'Reset', 'Validate', 'Validating', 'Value']);
  assert.equal(controls.interfaces.isA('Container', 'Control'), true);
  assert.deepEqual(controls.types(), []);
});

test('defining a control type also defines its interface', function () {
  const controls = setup();
  const type = controls.type('button');
  assert.equal(type.name, 'Button');
  assert.equal(type.base, 'Control');
  assert.equal(type.owner, 'test');
  assert.equal(type.container, false);
  assert.equal(controls.type('Box').container, true);
  const own = controls.interfaces.get('Button');
  assert.equal(own.extends, 'Control');
  assert.deepEqual(own.methods.map(F.signature), ['Press()', 'Grow(by As Integer) As Integer']);
  assert.deepEqual(own.properties.map(function (p) { return p.name; }), ['Caption', 'Style', 'Ratio', 'Flag', 'Items', 'Double', 'Shout'], 'Width and Tag are inherited');
  assert.deepEqual(own.events, [], 'Click is inherited');
  assert.deepEqual(type.raises, ['Click'], 'but raised by the type itself');
  assert.deepEqual(controls.types().map(function (t) { return t.name + ':' + t.base + ':' + t.container; }), ['Box:Container:true', 'Button:Control:false']);
});

test('bad control type definitions are rejected and leave nothing behind', function () {
  const controls = setup();
  const bad = [
    [{ name: 'button' }, 'E_DUPLICATE'],
    [{ name: 'Control' }, 'E_DUPLICATE'],
    [{ name: '9lives' }, 'E_DEFINITION'],
    [{ name: 'A', extends: 'Nowhere' }, 'E_DEFINITION'],
    [{ name: 'A', colour: 'red' }, 'E_DEFINITION'],
    [{ name: 'A', properties: { 'bad name': 'String' } }, 'E_DEFINITION'],
    [{ name: 'A', properties: { X: { type: 'String', readOnly: true } } }, 'E_DEFINITION'],
    [{ name: 'A', methods: { Go: { params: [] } } }, 'E_DEFINITION'],
    [{ name: 'A', methods: { Go: { params: ['not a param!'], call: function () {} } } }, 'E_INTERFACE'],
    [{ name: 'A', properties: { SetFocus: 'String' } }, 'E_DEFINITION'],
    [{ name: 'A', init: 'now' }, 'E_DEFINITION']
  ];
  bad.forEach(function (pair) {
    assert.throws(function () { controls.define(pair[0], 'test'); }, code(pair[1]), JSON.stringify(pair[0]));
  });
  assert.equal(controls.type('A'), undefined);
  assert.equal(controls.interfaces.has('A'), false);
  assert.equal(controls.types().length, 2);
});

test('a type can extend another type, inheriting and overriding', function () {
  const controls = setup();
  const calls = [];
  controls.define({
    name: 'BigButton',
    extends: 'Button',
    properties: { Caption: { type: 'String', default: 'BIG' }, Size: { type: 'Integer', default: 3 } },
    methods: { Press: function () { calls.push('big press'); } },
    events: { Held: [] },
    init: function (control) { control._big = true; }
  }, 'test');
  const big = controls.create('BigButton', 'btn');
  assert.equal(big instanceof controls.type('Button').class, true);
  assert.equal(big.Type, 'BigButton');
  assert.equal(big.Caption, 'BIG');
  assert.equal(big.Width, 10);
  assert.equal(big.Size, 3);
  assert.equal(big._initialised && big._big, true);
  big.Press();
  assert.deepEqual(calls, ['big press']);
  big.fire('Click', 'x');
  big.fire('held');
  assert.deepEqual(controls.interfaces.get('BigButton').properties.map(function (p) { return p.name; }), ['Size'], 'an overridden member is not declared again');
  assert.deepEqual(controls.interfaces.check('Button', big), []);
});

test('a type that extends an interface must implement it', function () {
  const controls = setup();
  controls.interfaces.define({ name: 'Page', extends: 'Container', properties: { Title: 'String' }, methods: { Show: [] }, events: { Load: [] } });
  assert.throws(function () { controls.define({ name: 'HalfPage', extends: 'Page', properties: { Title: 'String' } }, 'test'); }, function (error) {
    return error.code === 'E_CONFORMANCE' && /does not implement: Show\(\)/.test(error.message);
  });
  assert.throws(function () { controls.define({ name: 'OddPage', extends: 'Page', methods: { Title: function () {}, Show: function () {} } }, 'test'); },
    /"Title" is a property in "Page", so it cannot be a method here/);
  assert.equal(controls.interfaces.has('HalfPage'), false);

  let shown = 0;
  controls.define({
    name: 'SimplePage', extends: 'Page',
    properties: { title: { type: 'String', default: 'Untitled' } },   // spelling follows the interface
    methods: { Show: function () { shown++; } }
  }, 'test');
  const page = controls.create('SimplePage', 'Home');
  assert.equal(page.Title, 'Untitled');
  assert.equal(page.title, undefined);
  page.Show();
  page.fire('Load');
  assert.equal(shown, 1);
  assert.equal(page instanceof F.Container, true);
});

test('several types are defined all or none', function () {
  const controls = new F.ControlRegistry();
  controls.defineAll([BOX, BUTTON], 'kit');
  assert.equal(controls.type('Button').owner, 'kit');
  assert.throws(function () {
    controls.defineAll([{ name: 'Fine' }, { name: 'Bad', extends: 'Nowhere' }], 'broken');
  }, code('E_DEFINITION'));
  assert.equal(controls.type('Fine'), undefined);
  assert.equal(controls.interfaces.has('Fine'), false);
});

test('a type that is not defined is asked for once more before it is refused', function () {
  const controls = setup();
  const asked = [];
  controls.resolve = function (name) {
    asked.push(name);
    return name === 'Late' ? controls.define({ name: 'Late', extends: 'Button' }, 'late') : undefined;
  };
  const box = controls.create('Box', 'box');
  assert.equal(box.Add('Late', 'one').Type, 'Late');
  assert.equal(box.Add('Late', 'two').Type, 'Late');
  assert.throws(function () { box.Add('Never', 'three'); }, code('E_NOT_FOUND'));
  assert.deepEqual(asked, ['Late', 'Never'], 'a type that is defined is not asked for again');
});

/* ---- properties ---- */

test('properties have defaults, convert what they are given, and refuse what does not fit', function () {
  const controls = setup();
  const b = controls.create('Button', 'btnGo');
  assert.deepEqual([b.Name, b.Type, b.Caption, b.Style, b.Width, b.Ratio, b.Flag, b.Items, b.Tag, b.Visible, b.Enabled],
    ['btnGo', 'Button', 'Go', 'primary', 10, 0, false, [], null, true, true]);

  b.Caption = 42;
  assert.equal(b.Caption, '42');
  b.Caption = null;
  assert.equal(b.Caption, '');
  b.Width = '12.6';
  assert.equal(b.Width, 13);
  b.Ratio = '0.25';
  assert.equal(b.Ratio, 0.25);
  b.Flag = 'yes';
  assert.equal(b.Flag, true);
  b.Style = 'SECONDARY';
  assert.equal(b.Style, 'secondary');
  const items = ['a', 'b'];
  b.Items = items;
  items.push('c');
  assert.deepEqual(b.Items, ['a', 'b']);
  assert.throws(function () { b.Items.push('x'); }, TypeError);
  b.Visible = 0;
  assert.equal(b.Visible, false);

  assert.throws(function () { b.Width = 'wide'; }, code('E_VALUE'));
  assert.throws(function () { b.Width = ''; }, code('E_VALUE'));
  assert.throws(function () { b.Style = 'purple'; }, /must be one of primary, secondary/);
  assert.throws(function () { b.Items = 'abc'; }, code('E_VALUE'));
  assert.equal(b.Width, 13);
});

test('computed and read-only properties', function () {
  const controls = setup();
  const b = controls.create('Button', 'btnGo', { Width: 4 });
  assert.equal(b.Double, 8);
  assert.throws(function () { b.Double = 1; }, code('E_READ_ONLY'));
  b.Shout = 'hello';
  assert.equal(b.Shout, 'HELLO');
  assert.throws(function () { b.Name = 'other'; }, function (error) { return error.code === 'E_READ_ONLY' && error.message === 'btnGo.Name is read-only.'; });
  assert.throws(function () { b.Type = 'Label'; }, code('E_READ_ONLY'));
  assert.throws(function () { b.Parent = null; }, code('E_READ_ONLY'));
  assert.throws(function () { controls.create('Box', 'box').Controls = []; }, code('E_READ_ONLY'));
});

test('set() applies several properties, ignoring case, and wires events', function () {
  const controls = setup();
  const seen = [];
  const b = controls.create('Button', 'btnGo', { caption: 'Save', WIDTH: 3, on: { click: function (how) { seen.push(how); } } });
  assert.deepEqual([b.Caption, b.Width], ['Save', 3]);
  b.Press();
  assert.deepEqual(seen, ['pressed']);
  assert.throws(function () { b.set({ Colour: 'red' }); }, /has no property "Colour". It has: Visible, Enabled, ToolTip/);
  assert.throws(function () { b.set({ on: { Hover: function () {} } }); }, /has no event "Hover"/);
  assert.throws(function () { b.set({ controls: [] }); }, code('E_NOT_CONTAINER'));
  assert.throws(function () { b.set('Caption'); }, code('E_VALUE'));
});

test('the registry announces changes, events and focus requests', function () {
  const controls = setup();
  const log = [];
  controls.on('change', function (control, property) { log.push('change ' + control.Name + '.' + property); });
  controls.on('event', function (e) { log.push('event ' + e.control.Name + '.' + e.event + '(' + e.args.join() + ')'); });
  controls.on('focus', function (control) { log.push('focus ' + control.Name); });
  const box = controls.create('Box', 'box');
  const b = box.Add('Button', 'btnGo');
  b.Caption = 'A';
  b.Caption = 'A';          // unchanged: no announcement
  b.Shout = 'x';
  b.Enabled = false;
  b.fire('CLICK', 1, 2);
  b.SetFocus();
  assert.deepEqual(log, ['change box.Controls', 'change btnGo.Caption', 'change btnGo.Shout', 'change btnGo.Enabled', 'event btnGo.Click(1,2)', 'focus btnGo']);
  assert.throws(function () { b.fire('Hover'); }, /has no event "Hover". It has: Click/);
});

test('an event handler that fails, now or later, is reported and does not stop the others', async function () {
  const controls = setup();
  const b = controls.create('Button', 'btnGo');
  const seen = [];
  b.on('Click', function () { throw new Error('sync'); });
  b.on('Click', async function () { throw new Error('async'); });
  b.on('Click', function () { seen.push('third'); });
  const reports = await reporting(async function () {
    b.fire('Click');
    await new Promise(function (resolve) { setImmediate(resolve); });
  });
  assert.deepEqual(seen, ['third']);
  assert.deepEqual(reports, ['sync | in a handler for btnGo Click', 'async | in a handler for btnGo Click']);

  // Whoever listens for "error" on the registry gets them in place of the console.
  const taken = [];
  controls.on('error', function (error, context) { taken.push(error.message + ' | ' + context); });
  const left = await reporting(async function () {
    b.fire('Click');
    await new Promise(function (resolve) { setImmediate(resolve); });
  });
  assert.deepEqual(left, []);
  assert.deepEqual(taken, ['sync | in a handler for btnGo Click', 'async | in a handler for btnGo Click']);
});

/* ---- containers ---- */

test('controls nest, and every control on a form is a member of the form', function () {
  const controls = setup();
  const page = controls.create('Box', 'Home');
  const panel = page.Add('Box', 'pnlEditor', { Caption: 'Editor' });
  const save = panel.Add('Button', 'btnSave', { Caption: 'Save' });
  const inner = panel.Add('Box', 'pnlInner');
  const deep = inner.Add('Button', 'btnDeep');

  assert.deepEqual(page.Controls, [panel]);
  assert.deepEqual(panel.Controls, [save, inner]);
  assert.throws(function () { page.Controls.push(save); }, TypeError);
  assert.equal(page.btnSave, save);
  assert.equal(page.btnDeep, deep);
  assert.equal(F.member(page, 'BTNSAVE'), 'btnSave');
  assert.equal(panel.btnSave, undefined, 'members belong to the form, not to inner containers');
  assert.throws(function () { page.btnSave = 'Save'; }, function (error) {
    return error.code === 'E_READ_ONLY' && error.message === '"btnSave" is a control, so it cannot be assigned to. Assign to one of its properties, for example btnSave.Caption.';
  });
  assert.throws(function () { page.pnlEditor = null; }, /"pnlEditor" is a control, so it cannot be assigned to. Assign to one of its properties, for example pnlEditor.Caption\./);
  assert.equal(page.btnSave, save);

  assert.equal(deep.Container, inner);
  assert.equal(deep.Parent, page);
  assert.equal(page.Parent, null);
  assert.equal(page.Container, null);

  assert.equal(page.Find('btndeep'), deep);
  assert.equal(inner.Find('btnDeep'), deep);
  assert.equal(inner.Find('btnSave'), null, 'Find looks inside the container it is called on');
  assert.equal(page.Find('nope'), null);
});

test('control names are unique per form and cannot shadow the form\'s own members', function () {
  const controls = setup();
  const page = controls.create('Box', 'Home');
  const panel = page.Add('Box', 'pnl');
  panel.Add('Button', 'btnSave');
  assert.throws(function () { page.Add('Button', 'BTNSAVE'); }, /already has a control named "btnSave"/);
  assert.throws(function () { panel.Add('Button', 'home'); }, code('E_DUPLICATE'));
  ['Caption', 'controls', 'Add', 'visible', 'toString', 'fire', 'on'].forEach(function (name) {
    assert.throws(function () { panel.Add('Button', name); }, code('E_NAME'), name);
  });
  assert.throws(function () { page.Add('Button', 'not valid'); }, code('E_NAME'));
  assert.throws(function () { page.Add('Nope', 'z'); }, /no control type "Nope". Known: Box, Button/);
  assert.throws(function () { page.btnSave.Add('Button', 'z'); }, TypeError, 'a Button is not a container');
  assert.deepEqual(page.Controls.length, 1);
  assert.equal(page.z, undefined);
});

test('a declarative definition builds the whole tree, or nothing', function () {
  const controls = setup();
  const clicks = [];
  const page = controls.create('Box', 'Home', {
    Caption: 'Notes',
    controls: [
      { type: 'Box', name: 'pnl', controls: [
        { type: 'Button', name: 'btnSave', Caption: 'Save', on: { Click: function () { clicks.push('save'); } } },
        { type: 'Button', name: 'btnDelete', Caption: 'Delete', Enabled: false }
      ] },
      { type: 'Button', name: 'btnHelp' }
    ]
  });
  assert.equal(page.Caption, 'Notes');
  assert.deepEqual(page.Controls.map(function (c) { return c.Name; }), ['pnl', 'btnHelp']);
  assert.equal(page.btnDelete.Enabled, false);
  page.btnSave.Press();
  assert.deepEqual(clicks, ['save']);

  assert.throws(function () {
    page.Add('Box', 'pnlBad', { controls: [{ type: 'Button', name: 'btnOk' }, { type: 'Button', name: 'btnOops', Width: 'wide' }] });
  }, code('E_VALUE'));
  assert.equal(page.pnlBad, undefined);
  assert.equal(page.btnOk, undefined, 'a container that could not be completed is withdrawn with what it already held');
  assert.equal(page.Find('btnOk'), null);
  assert.deepEqual(page.Controls.length, 2);
  assert.throws(function () { controls.create('Box', 'p', { controls: [{ name: 'x' }] }); }, code('E_VALUE'));
});

test('Remove takes a control out with everything in it', function () {
  const controls = setup();
  const page = controls.create('Box', 'Home');
  const panel = page.Add('Box', 'pnl');
  const save = panel.Add('Button', 'btnSave');
  const other = page.Add('Box', 'pnlOther');
  assert.throws(function () { other.Remove('btnSave'); }, /"pnlOther" has no control "btnSave"/);
  page.Remove('PNL');
  assert.deepEqual(page.Controls, [other]);
  assert.equal(page.pnl, undefined);
  assert.equal(page.btnSave, undefined);
  assert.equal(page.Find('btnSave'), null);
  assert.equal(save.Container, panel, 'the removed subtree stays intact');
  assert.equal(panel.Container, null);
  page.Add('Button', 'btnSave');   // the name is free again
  page.Remove(page.btnSave);
  assert.throws(function () { page.Remove('btnSave'); }, code('E_NOT_FOUND'));
});

test('a container marked "scope" keeps its inner controls as its own members', function () {
  const controls = setup();
  controls.define({ name: 'Composite', extends: 'Container', scope: true }, 'test');
  controls.define({ name: 'AddressBox', extends: 'Composite' }, 'test');   // inherits being a scope
  assert.equal(controls.type('AddressBox').scope, true);
  assert.equal(controls.type('Box').scope, false);

  const page = controls.create('Box', 'Home');
  const panel = page.Add('Box', 'pnl');
  const home = panel.Add('AddressBox', 'addrHome');
  const work = page.Add('AddressBox', 'addrWork');
  const streetHome = home.Add('Box', 'boxInner').Add('Button', 'txtStreet');
  const streetWork = work.Add('Button', 'txtStreet');     // the same name again: a different scope

  assert.equal(page.addrHome, home);
  assert.equal(page.txtStreet, undefined, 'inner controls are not members of the form');
  assert.equal(home.txtStreet, streetHome);
  assert.equal(work.txtStreet, streetWork);
  assert.equal(home.boxInner.Type, 'Box');

  assert.equal(home.Parent, page, 'the composite itself is on the form');
  assert.equal(streetHome.Parent, home, 'what is inside it belongs to it');
  assert.equal(streetHome.Container.Name, 'boxInner');
  assert.equal(page.Find('txtStreet'), null);
  assert.equal(home.Find('TXTSTREET'), streetHome);
  assert.equal(page.Find('addrWork'), work);
  assert.throws(function () { home.Add('Button', 'txtStreet'); }, code('E_DUPLICATE'));
  assert.throws(function () { page.Remove('txtStreet'); }, code('E_NOT_FOUND'));
  home.Add('Button', 'addrWork');                         // no clash with the form's addrWork

  page.Remove('pnl');                                     // takes the composite inside it along
  assert.equal(page.addrHome, undefined);
  assert.equal(home.txtStreet, streetHome, 'a removed composite keeps what it holds');
  page.Add('Button', 'addrHome');                         // the name is free again
  home.Remove('boxInner');
  assert.equal(home.txtStreet, undefined);
});

/* ---- waiting for handlers ---- */

test('emitAndWait waits for every handler and tells whether one failed', async function () {
  const settle = function () { return new Promise(function (resolve) { setImmediate(resolve); }); };
  const e = new F.Emitter();
  const seen = [];
  const reports = await reporting(async function () {
    assert.equal(await e.emitAndWait('Go'), true, 'no handlers');
    e.on('Go', async function (what) { await settle(); seen.push(what); });
    assert.equal(await e.emitAndWait('go', 'slow'), true);
    assert.deepEqual(seen, ['slow']);
    e.on('Go', function () { throw new Error('at once'); });
    e.on('Go', async function () { await settle(); throw new Error('later'); });
    assert.equal(await e.emitAndWait('Go', 'again'), false);
  });
  assert.deepEqual(seen, ['slow', 'again']);
  assert.deepEqual(reports, ['at once | in a "Go" handler', 'later | in a "Go" handler']);
});
