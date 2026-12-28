'use strict';

/*
 * The property grid (forms/palette.js): what it lists for each kind of target, under Node with
 * no screen. What the user does is done here as the screen does it, by calls on the listing.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const F = require(path.join(__dirname, '..', 'forms.js'));
const BasicScript = require(path.join(__dirname, '..', 'index.js'));

const CUSTOMER = [
  'Option Explicit',
  'Class Person',
  '  Public Id As Long',
  '  Private mHidden As Long',
  '  Public Sub Greet()',
  '  End Sub',
  'End Class',
  'Class Customer',
  '  Inherits Person',
  '  Public Name As String',
  '  Public Active As Boolean',
  '  Public Tags() As String',
  '  Public Partner As Customer',
  '  Public Const Version = 3',
  '  Public Event Changed(what As String)',
  '  Private mCredit As Double',
  '  Public Property Get Credit() As Double',
  '    Credit = mCredit',
  '  End Property',
  '  Public Property Let Credit(amount As Double)',
  '    If amount < 0 Then Err.Raise 5, , "Credit cannot be less than nothing."',
  '    mCredit = amount',
  '  End Property',
  '  Public Property Get Shown() As String',
  '    Shown = Name & " (" & mCredit & ")"',
  '  End Property',
  '  Public Property Get Line(index As Long) As String',
  '  End Property',
  '  Private Property Get Secret() As String',
  '  End Property',
  '  Public Function Total(a, b) As Long',
  '  End Function',
  'End Class',
  'Class Entry',
  '  Public Name As String',
  '  Public Value',
  '  Public Description As String',
  'End Class'
].join('\n');

/** A property grid named "prg" beside a text box, in a program with the source given. */
async function setup(source) {
  const forms = F.create();
  const runtime = forms.runtime({});
  runtime.load(BasicScript.compile(source || 'Option Explicit', { name: 'Program.bas' }));
  await runtime.run();
  const page = forms.controls.create('FormPage', 'Lab');
  const box = page.Add('TextBox', 'txtName', { Label: 'Name' });
  const grid = page.Add('PropertyGrid', 'prg');
  const log = [];
  ['PropertyChanged', 'PropertyReset', 'PropertyOpened'].forEach(function (event) {
    grid.on(event, function () { log.push(event + '(' + Array.prototype.slice.call(arguments).join(', ') + ')'); });
  });
  return { forms: forms, runtime: runtime, page: page, box: box, grid: grid, listing: grid._listing, log: log };
}

function code(expected) {
  return function (error) {
    if (!(error instanceof F.Error) || error.code !== expected) {
      throw new Error('expected a forms error with code ' + expected + ', got: ' + (error && (error.code || error.name)) + ' - ' + (error && error.message));
    }
    return true;
  };
}

function entry(listing, name) {
  return listing.entries().find(function (e) { return e.Name === name; });
}

/* ---- The engine: the members of an object of a script ------------------------------- */

test('Runtime.members lists the public members of an object of a script, those of its base class first', async function () {
  const t = await setup(CUSTOMER);
  const customer = await t.runtime.create('Customer', []);
  const members = t.runtime.members(customer);
  assert.deepEqual(members.map(function (m) { return m.name + ' ' + m.kind + ' ' + m.type + ' ' + m.parameters + ' ' + (m.canRead ? 'r' : '-') + (m.canWrite ? 'w' : '-'); }), [
    'Id field Long 0 rw',
    'Greet method  0 --',
    'Name field String 0 rw',
    'Active field Boolean 0 rw',
    'Tags field String() 0 rw',
    'Partner field Customer 0 rw',
    'Changed event  1 --',
    'Credit property Double 0 rw',
    'Shown property String 0 r-',
    'Line property String 1 r-',
    'Total method Long 2 --'
  ]);
  /* What is not an object of a script has no such list. */
  assert.throws(function () { t.runtime.members({}); }, function (error) { return error instanceof BasicScript.RuntimeError && error.number === 438; });
  assert.throws(function () { t.runtime.members(null); }, function (error) { return error instanceof BasicScript.RuntimeError && error.number === 91; });
});

/* ---- A control -------------------------------------------------------------------------- */

test('PropertyGrid: a control as Target shows the properties that can be set, and takes what the user gives', async function () {
  const t = await setup();
  assert.deepEqual(t.listing.entries(), []);
  t.grid.Target = t.box;
  const names = t.listing.entries().map(function (e) { return e.Name; });
  assert.ok(names.indexOf('Label') >= 0 && names.indexOf('Value') >= 0 && names.indexOf('Enabled') >= 0, names.join(' '));
  assert.equal(names.indexOf('Name'), -1, 'a member that is only read is left out');
  const label = entry(t.listing, 'Label');
  assert.deepEqual([label.Type, label.Value, label.Group, label.IsSet, label.CanReset, label.Error], ['String', 'Name', 'Appearance', true, true, '']);
  assert.equal(typeof label.Description, 'string');

  await t.listing.change('Label', 'Full name');
  assert.equal(t.box.Label, 'Full name');
  await t.listing.reset('Label');
  assert.equal(t.box.Label, '');
  assert.equal(entry(t.listing, 'Label').IsSet, false);
  assert.deepEqual(t.log, ['PropertyChanged(Label, Full name)', 'PropertyReset(Label)']);

  /* What the control refuses is said at the entry, and no event tells of a change. */
  await t.listing.change('Width', 'wide');
  assert.match(entry(t.listing, 'Width').Error, /Width/);
  assert.equal(t.log.length, 2);
  await t.listing.change('Width', 120);
  assert.equal(entry(t.listing, 'Width').Error, '');
  assert.equal(t.box.Width, 120);
});

test('PropertyGrid: Target takes an object or Nothing, and nothing else', async function () {
  const t = await setup();
  assert.throws(function () { t.grid.Target = 'txtName'; }, code('E_VALUE'));
  assert.throws(function () { t.grid.Target = [t.box]; }, code('E_VALUE'));
  t.grid.Target = t.box;
  t.grid.Target = null;
  assert.equal(t.grid.Target, null);
  assert.deepEqual(t.listing.entries(), []);
});

/* ---- An object of the script ---------------------------------------------------------------- */

test('PropertyGrid: an object of the script shows its public variables and its properties without arguments', async function () {
  const t = await setup(CUSTOMER);
  const customer = await t.runtime.create('Customer', []);
  t.runtime.poke(customer, 'Name', 'Ada');
  t.grid.Target = customer;
  await t.listing.read();
  assert.deepEqual(t.listing.entries().map(function (e) { return e.Name + ' ' + e.Type + ' ' + JSON.stringify(e.Value) + (e.IsFixed ? ' fixed' : ''); }), [
    'Id Long 0',
    'Name String "Ada"',
    'Active Boolean false',
    'Tags Array []',
    'Credit Double 0',
    'Shown String "Ada (0)" fixed'
  ]);
  assert.equal(entry(t.listing, 'Shown').Text, 'Ada (0)');

  /* A variable is assigned with the conversions of its type; a property by the script's Property Let. */
  await t.listing.change('Id', '7');
  await t.listing.change('Active', true);
  await t.listing.change('Tags', ['a', 'b']);
  await t.listing.change('Credit', 12.5);
  assert.deepEqual([t.runtime.peek(customer, 'Id'), t.runtime.peek(customer, 'Active'), t.runtime.peek(customer, 'Tags'), await t.runtime.get(customer, 'Credit')], [7, true, ['a', 'b'], 12.5]);
  assert.equal(entry(t.listing, 'Credit').Value, 12.5);
  assert.equal(entry(t.listing, 'Shown').Value, 'Ada (12.5)', 'a property that follows from another is read again');
  assert.deepEqual(t.log, ['PropertyChanged(Id, 7)', 'PropertyChanged(Active, true)', 'PropertyChanged(Tags, a,b)', 'PropertyChanged(Credit, 12.5)']);

  /* What the type or the script refuses is said at the entry. */
  await t.listing.change('Id', 'many');
  assert.notEqual(entry(t.listing, 'Id').Error, '');
  assert.equal(t.runtime.peek(customer, 'Id'), 7);
  await t.listing.change('Credit', -1);
  assert.match(entry(t.listing, 'Credit').Error, /Credit cannot be less than nothing/);
  assert.equal(entry(t.listing, 'Credit').Value, 12.5);
  assert.equal(t.log.length, 4);

  /* It has no usual values to go back to. */
  await t.listing.reset('Id');
  assert.equal(t.runtime.peek(customer, 'Id'), 7);

  /* What the script changed itself is seen when the list is read again. */
  t.runtime.poke(customer, 'Name', 'Grace');
  await t.listing.read();
  assert.equal(entry(t.listing, 'Name').Value, 'Grace');
  assert.equal(entry(t.listing, 'Shown').Value, 'Grace (12.5)');
});

test('PropertyGrid: an object of the script needs the Runtime of the program', async function () {
  const t = await setup(CUSTOMER);
  const customer = await t.runtime.create('Customer', []);
  const alone = F.create();
  const grid = alone.controls.create('FormPage', 'Lab').Add('PropertyGrid', 'prg');
  assert.throws(function () { grid.Target = customer; }, code('E_FORMS'));
});

/* ---- An object of the host ------------------------------------------------------------------ */

test('PropertyGrid: an object the program hands over shows what it holds that is a plain value', async function () {
  const t = await setup();
  const born = new Date(2026, 0, 2);
  const settings = {
    Title: 'Report', Copies: 2, Draft: true, Born: born, Tags: ['a', 'b'], Nothing1: null,
    _hidden: 1, Owner: { Name: 'x' }, Rows: [[1, 2]], Print: function () {}
  };
  Object.defineProperty(settings, 'Fixed', { enumerable: true, get: function () { return 'as it is'; }, set: function () { throw new Error('Fixed cannot be changed.'); } });
  t.grid.Target = settings;
  assert.deepEqual(t.listing.entries().map(function (e) { return e.Name + ' ' + e.Type; }), [
    'Title String', 'Copies Double', 'Draft Boolean', 'Born Date', 'Tags Array', 'Nothing1 Variant', 'Fixed String'
  ]);
  await t.listing.change('Copies', 3);
  await t.listing.change('Fixed', 'other');
  assert.equal(settings.Copies, 3);
  assert.equal(entry(t.listing, 'Fixed').Error, 'Fixed cannot be changed.');
  assert.deepEqual(t.log, ['PropertyChanged(Copies, 3)']);
});

/* ---- Properties ------------------------------------------------------------------------------- */

test('PropertyGrid: with no Target, Properties is the list, and the grid only says what the user wants', async function () {
  const t = await setup(CUSTOMER);
  const given = [{ Name: 'Colour', Value: 'red', Choices: ['red', 'green'], Group: 'Look' }, { Name: 'Size', Value: 3, Type: 'Long', IsFixed: true, Text: 'three' }];
  t.grid.Properties = given;
  assert.deepEqual(t.listing.entries(), given);
  await t.listing.change('Colour', 'green');
  await t.listing.reset('Colour');
  await t.grid.fire('PropertyOpened', 'Size');
  assert.deepEqual(t.log, ['PropertyChanged(Colour, green)', 'PropertyReset(Colour)', 'PropertyOpened(Size)']);
  assert.equal(given[0].Value, 'red', 'the list is not changed: the program gives a new one');

  assert.throws(function () { t.grid.Properties = [{ Value: 1 }]; }, code('E_VALUE'));
  assert.throws(function () { t.grid.Properties = [null]; }, code('E_VALUE'));
  assert.throws(function () { t.grid.Properties = 'Colour'; }, code('E_VALUE'));

  /* Objects of a class of the script are taken by their public variables. */
  const first = await t.runtime.create('Entry', []);
  t.runtime.poke(first, 'Name', 'Depth');
  t.runtime.poke(first, 'Value', 4);
  t.runtime.poke(first, 'Description', 'How deep it goes.');
  t.grid.Properties = [first];
  assert.deepEqual(t.listing.entries(), [{ Name: 'Depth', Value: 4, Description: 'How deep it goes.', Type: 'Double' }]);
  const nameless = await t.runtime.create('Person', []);
  assert.throws(function () { t.grid.Properties = [nameless]; }, code('E_VALUE'));
});

/* ---- From a script ------------------------------------------------------------------------------ */

test('a Page block with a property grid: a script sets Target to a control and to an object of its own', async function () {
  const source = [
    'Option Explicit',
    'Class Customer',
    '  Public Name As String',
    '  Public Credit As Double',
    'End Class',
    'Public Who As Customer',
    'Public frm As Home',
    'Page Home',
    '  TextBox txtName',
    '    Label = "Name"',
    '  End TextBox',
    '  PropertyGrid prgBox',
    '  End PropertyGrid',
    '  Sub Page_Load()',
    '    Set prgBox.Target = txtName',
    '  End Sub',
    '  Sub ShowCustomer()',
    '    Set Who = New Customer',
    '    Who.Name = "Ada"',
    '    Set prgBox.Target = Who',
    '  End Sub',
    '  Function Shown() As String',
    '    Shown = TypeName(prgBox.Target)',
    '  End Function',
    '  Sub prgBox_PropertyChanged(name As String, value)',
    '    Debug.Print name; " is now "; value',
    '  End Sub',
    'End Page',
    'Sub Main()',
    '  Set frm = New Home',
    '  frm.Show',
    'End Sub'
  ].join('\n');
  const forms = F.create();
  const printed = [];
  const runtime = forms.runtime({ host: { print: function (text) { printed.push(text); } } });
  runtime.load(BasicScript.compile(source, { name: 'Program.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  const page = await runtime.getVariable('frm');
  const grid = runtime.hostObjectOf(page).prgBox;
  const box = runtime.hostObjectOf(page).txtName;
  // Page_Load may not be finished when Show returns.
  while (grid.Target !== box) await new Promise(function (resolve) { setImmediate(resolve); });
  assert.equal(grid.Target, box);
  await grid._listing.change('Label', 'Full name');
  assert.equal(box.Label, 'Full name');

  await runtime.invoke(page, 'ShowCustomer', []);
  assert.equal(await runtime.invoke(page, 'Shown', []), 'Customer');
  assert.deepEqual(grid._listing.entries().map(function (e) { return e.Name + '=' + e.Value; }), ['Name=Ada', 'Credit=0']);
  await grid._listing.change('Credit', 9);
  const who = await runtime.getVariable('Who');
  assert.equal(runtime.peek(who, 'Credit'), 9);
  assert.deepEqual(printed, ['Label is now Full name', 'Credit is now 9']);
});
