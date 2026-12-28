'use strict';

/*
 * The default palette (forms/palette.js): what every control type has, what every input
 * has, the form, and the Layout container. The first tests run the same checks against
 * every type of the palette, so a type added to it is covered without writing more.
 * Brought over from WebStarter's tests/unit/control-interface.test.js and pages.test.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const F = require(path.join(__dirname, '..', 'forms.js'));

const NAMES = ['FormPage', 'Panel', 'Row', 'Column', 'Composite', 'Layout', 'Tabs', 'Tab', 'SplitPane', 'Label', 'TextBox', 'NumberBox', 'DateBox', 'Button', 'CheckBox', 'ComboBox', 'ListBox', 'Tree', 'Alert', 'PropertyGrid', 'Grid', 'Table', 'TableColumn'];

function setup() {
  const forms = F.create();
  return { forms: forms, controls: forms.controls, page: forms.controls.create('FormPage', 'Lab') };
}

function code(expected) {
  return function (error) {
    if (!(error instanceof F.Error) || error.code !== expected) {
      throw new Error('expected a forms error with code ' + expected + ', got: ' + (error && (error.code || error.name)) + ' - ' + (error && error.message));
    }
    return true;
  };
}

function settle() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}

/** Runs a check for every control type; says which type failed. */
async function forEveryType(check) {
  const { controls } = setup();
  for (const type of controls.types()) {
    try {
      await check(type, controls);
    } catch (error) {
      error.message = type.name + ': ' + error.message;
      throw error;
    }
  }
}

/** A control of a type, named "one": alone, or inside what the type says it must be put in. */
function one(controls, type) {
  const placedIn = controls.describe(type.name).placedIn;
  if (!placedIn || !placedIn.length) return controls.create(type.name, 'one');
  return controls.create(placedIn[0], 'holder').Add(type.name, 'one');
}

/* ---- the palette ---- */

test('the palette is the form and twenty-two controls', function () {
  const { controls } = setup();
  assert.deepEqual(controls.types().map(function (type) { return type.name; }), NAMES);
  assert.deepEqual(controls.types().filter(function (type) { return type.container; }).map(function (type) { return type.name; }),
    ['FormPage', 'Panel', 'Row', 'Column', 'Composite', 'Layout', 'Tabs', 'Tab', 'SplitPane']);
  assert.equal(controls.type('Composite').scope, true);
  controls.types().forEach(function (type) { assert.equal(type.owner, 'palette'); });
});

/* ---- every control type ---- */

test('every control type conforms to its interface and has the shared members, with their defaults', async function () {
  await forEveryType(function (type, controls) {
    const control = one(controls, type);
    assert.deepEqual(controls.interfaces.check(type.name, control), []);
    assert.deepEqual([control.ToolTip, control.Tag, control.TabStop, control.Cell, control.X, control.Y, control.Height], ['', '', true, '', '', '', '']);
    if (type.name !== 'Column') assert.equal(control.Width, '');
    control.ToolTip = 'tip';
    control.Tag = { any: 'thing' };
    control.TabStop = false;
    control.Cell = 'b2';
    control.X = '10 %';
    control.Y = -5;
    control.Height = '40';
    assert.deepEqual([control.ToolTip, control.Tag, control.TabStop, control.Cell, control.X, control.Y, control.Height],
      ['tip', { any: 'thing' }, false, 'B2', '10%', -5, 40]);
    control.X = '';
    assert.equal(control.X, '');
  });
});

test('every control type raises the shared events', async function () {
  await forEveryType(function (type, controls) {
    const control = one(controls, type);
    const seen = [];
    ['Click', 'DblClick', 'GotFocus', 'LostFocus'].forEach(function (event) {
      control.on(event, function () { seen.push(event); });
      control.fire(event);
    });
    control.on('KeyDown', function (key, modifiers) { seen.push(key + '/' + modifiers); });
    control.fire('KeyDown', 'a', 'Ctrl');
    assert.deepEqual(seen, ['Click', 'DblClick', 'GotFocus', 'LostFocus', 'a/Ctrl']);
  });
});

test('every control type announces Refresh and ScrollIntoView', async function () {
  await forEveryType(function (type, controls) {
    const control = one(controls, type);
    const seen = [];
    controls.on('change', function (c) { if (c === control) seen.push('change'); });
    controls.on('scroll', function (c) { if (c === control) seen.push('scroll'); });
    control.ScrollIntoView();
    assert.deepEqual(seen, ['scroll']);
    control.Refresh();
    assert.deepEqual(seen, ['scroll', 'change']);
  });
});

test('every control type describes itself to a designer', async function () {
  await forEveryType(function (type, controls) {
    const about = controls.describe(type.name);
    assert.equal(about.name, type.name);
    assert.notEqual(about.group, '');
    assert.notEqual(about.group, 'Other');
    assert.ok(type.events.has(about.defaultEvent));
    if (about.defaultProperty) assert.ok(type.properties.has(about.defaultProperty));
    if (!type.container) assert.deepEqual(about.contains, type.holds || []);
    ['contains', 'placedIn'].forEach(function (key) {
      (about[key] || []).forEach(function (name) { assert.ok(controls.type(name), key + ' names ' + name); });
    });
    assert.deepEqual(about.properties.map(function (p) { return p.name; }), type.properties.names());
    about.properties.forEach(function (p) {
      assert.notEqual(p.group, '', p.name);
      assert.ok(['', 'multiline', 'list'].indexOf(p.editor) >= 0, p.name);
      assert.notEqual(p.description, '', p.name);
    });
    assert.equal(about.places, type.name === 'Layout');
    assert.deepEqual(about.measures, type.name === 'Layout' ? ['Cell', 'X', 'Y', 'Width', 'Height'] : []);
  });
});

const INPUTS = {
  TextBox: ['Text', 'typed'], CheckBox: ['Value', true], ComboBox: ['Text', 'b'], ListBox: ['Text', 'b'],
  NumberBox: ['Value', 3], DateBox: ['Value', new Date(2026, 11, 14)],
  Grid: ['Value', 'a\tb\tc\td\te'], Table: ['Value', 'colNote\nseen']
};

test('every input type: Value, Locked, Required, Error, Modified, Reset, Validate', async function () {
  const covered = [];
  await forEveryType(async function (type, controls) {
    if (!controls.interfaces.isA(type.name, 'Input')) return;
    covered.push(type.name);
    const given = INPUTS[type.name];
    assert.ok(given, 'add it to INPUTS in this test');
    const input = controls.create(type.name, 'one');
    if ('List' in input) input.List = ['a', 'b'];
    if (type.name === 'Table') input.Add('TableColumn', 'colNote');
    const empty = input.Value;
    assert.deepEqual([input.Locked, input.Required, input.Error, input.Modified], [false, false, '', false]);
    assert.equal(await input.Validate(), true, 'nothing to be checked by');

    input.Required = true;
    assert.equal(await input.Validate(), false);
    assert.equal(input.Error, 'This is required.');
    input[given[0]] = given[1];
    assert.deepEqual(input.Value, given[1]);
    assert.equal(input.Modified, true);
    assert.equal(await input.Validate(), true);
    assert.equal(input.Error, '');
    input.Reset();
    assert.equal(input.Modified, false);
    input.Value = empty;
    assert.deepEqual([input.Value, input.Modified], [empty, true]);
    input.Value = given[1];
    assert.equal(input.Modified, false, 'back at the starting point');
    assert.throws(function () { input.Modified = true; }, code('E_READ_ONLY'));

    input.on('Validating', async function () { await settle(); input.Error = 'no good'; });
    assert.equal(await input.Validate(), false, 'the answer waits for a slow handler');
    assert.equal(input.Error, 'no good');
  });
  assert.deepEqual(covered.sort(), Object.keys(INPUTS).sort());
});

/* ---- the controls ---- */

test('the standard controls: their properties, as a script sets them', function () {
  const { page } = setup();
  const panel = page.Add('Panel', 'pnl', { Caption: 'Editor' });
  assert.deepEqual([panel.Caption, panel.Border], ['Editor', false]);
  const row = page.Add('Row', 'row');
  const column = row.Add('Column', 'col', { Width: 4 });
  assert.equal(column.Width, 4);

  const label = page.Add('Label', 'lbl', { Caption: 'Hello', Style: 'HEADING' });
  assert.equal(label.Style, 'heading');
  const text = page.Add('TextBox', 'txt', { Label: 'Note', Multiline: true });
  assert.deepEqual([text.Text, text.Rows, text.Password, text.Placeholder], ['', 4, false, '']);
  text.Value = 'typed';
  assert.equal(text.Text, 'typed');
  const seen = [];
  text.on('Enter', function () { seen.push('enter'); });
  text.fire('Enter');
  assert.deepEqual(seen, ['enter']);

  const button = page.Add('Button', 'btn', { Caption: 'Save' });
  assert.equal(button.Style, 'primary');
  button.Style = 'outline-danger';
  assert.throws(function () { button.Style = 'purple'; }, code('E_VALUE'));

  const check = page.Add('CheckBox', 'chk', { Caption: 'Agree' });
  assert.equal(check.Value, false);
  const alert = page.Add('Alert', 'alt', { Text: 'Saved', Style: 'success' });
  assert.deepEqual([alert.Text, alert.Style], ['Saved', 'success']);
});

test('NumberBox and DateBox: what they hold, what is typed into them, and their limits', async function () {
  const { page } = setup();
  const number = page.Add('NumberBox', 'num', { Min: 0, Max: '10', Decimals: 1 });
  assert.equal(number.Value, undefined);
  number.Value = '1,234.5';
  assert.equal(number.Value, 1234.5);
  assert.equal(await number.Validate(), false);
  assert.equal(number.Error, 'This must be from 0 to 10.');
  number._enter('7.26');                       // as the user types it
  assert.equal(number.Value, 7.3, 'rounded to the decimals');
  assert.equal(await number.Validate(), true);
  number._enter('abc');
  assert.equal(number.Value, undefined);
  assert.equal(await number.Validate(), false);
  assert.equal(number.Error, 'Enter a number.');
  assert.throws(function () { number.Value = 'abc'; }, code('E_VALUE'));
  assert.throws(function () { number.Decimals = 1.5; }, code('E_VALUE'));
  assert.throws(function () { number.Min = 'low'; }, code('E_VALUE'));

  const date = page.Add('DateBox', 'dat', { Min: '2026-01-01' });
  date.Value = '2026-12-14';
  assert.equal(F.isoDate(date.Value), '2026-12-14');
  date.Value = new Date(2026, 11, 14, 15, 30);
  assert.equal(F.isoDate(date.Value), '2026-12-14', 'the time of day is dropped');
  date.Value = '2025-06-01';
  assert.equal(await date.Validate(), false);
  assert.match(date.Error, /or later\.$/);
  date._enter('', true);                       // the user is half way through a date
  assert.equal(await date.Validate(), false);
  assert.equal(date.Error, 'Enter a date.');
  assert.throws(function () { date.Value = 'tomorrow'; }, code('E_VALUE'));
});

test('ComboBox and ListBox: the list, the selection, and the changes that are announced', function () {
  const { controls, page } = setup();
  ['ComboBox', 'ListBox'].forEach(function (typeName, index) {
    const list = page.Add(typeName, 'lst' + index, { List: ['a', 'b', 'c'] });
    assert.deepEqual([list.ListCount, list.ListIndex, list.Text], [3, -1, '']);
    list.Text = 'b';
    assert.deepEqual([list.ListIndex, list.Value], [1, 'b']);
    const seen = [];
    const off = controls.on('change', function (control, property) { if (control === list) seen.push(property); });
    list.AddItem('first', 0);
    assert.deepEqual([list.List, list.ListIndex, list.Text], [['first', 'a', 'b', 'c'], 2, 'b'], 'the selection moves with its item');
    list.AddItem('last');
    list.RemoveItem(0);
    assert.deepEqual([list.List, list.ListIndex], [['a', 'b', 'c', 'last'], 1]);
    list.RemoveItem(1);
    assert.equal(list.ListIndex, -1, 'the selected item is gone');
    list.ListIndex = 2;
    list.Clear();
    assert.deepEqual([list.ListCount, list.ListIndex], [0, -1]);
    assert.deepEqual(seen, ['List', 'List', 'List', 'List', 'ListIndex', 'List']);
    off();
    assert.throws(function () { list.ListIndex = 0; }, code('E_VALUE'));
    assert.throws(function () { list.RemoveItem(0); }, code('E_VALUE'));
    assert.throws(function () { list.AddItem('x', 5); }, code('E_VALUE'));
    assert.throws(function () { list.ListCount = 2; }, code('E_READ_ONLY'));
  });
});

/* ---- the form ---- */

test('the Page interface is a Container with a title, Show, Close, Load and Unload', function () {
  const { controls } = setup();
  const own = controls.interfaces.get('Page');
  assert.equal(own.extends, 'Container');
  assert.deepEqual(own.methods.concat(own.properties, own.events).map(function (m) { return m.name; }), ['Show', 'Close', 'Title', 'Load', 'Unload']);
  assert.equal(controls.interfaces.isA('FormPage', 'Page'), true);
  assert.deepEqual(controls.describe('FormPage').placedIn, [], 'a form is put in nothing');
});

test('a form: Show and Close raise Load and Unload, and tell whoever puts forms on screen', function () {
  const { controls, page } = setup();
  const log = [];
  page.on('Load', function () { log.push('Load'); });
  page.on('Unload', function () { log.push('Unload'); });
  controls.on('show', function (form) { log.push('show ' + form.Name); });
  controls.on('close', function (form) { log.push('close ' + form.Name); });
  assert.deepEqual([page.Title, page.ShowTitle, controls.isOpen(page)], ['', true, false]);

  page.Close();
  assert.deepEqual(log, [], 'closing a form that is not open does nothing');
  page.Show();
  page.Show();
  assert.deepEqual(log, ['Load', 'show Lab', 'show Lab'], 'Load when it opens, not when it is brought to the front');
  assert.equal(controls.isOpen(page), true);
  page.Close();
  assert.equal(controls.isOpen(page), false);
  page.Show();
  assert.deepEqual(log.slice(3), ['Unload', 'close Lab', 'Load', 'show Lab']);
});

test('Modified counts from when the form is first shown, or from the last Reset', function () {
  const { page } = setup();
  const box = page.Add('TextBox', 'txt');
  const other = page.Add('TextBox', 'other');
  box.Text = 'declared';                       // as the property lines of a Page block do
  other.Reset();
  other.Text = 'changed';
  page.Show();
  assert.deepEqual([box.Modified, other.Modified], [false, true], 'a Reset of the script\'s own stands');
  box.Text = 'typed';
  page.Close();
  page.Show();
  assert.equal(box.Modified, true, 'showing the form again changes nothing');
});

/* ---- checking ---- */

test('Validate of a container checks everything inside and goes to the first that is wrong', async function () {
  const { controls, page } = setup();
  const panel = page.Add('Panel', 'pnl');
  const first = page.Add('TextBox', 'txtFirst');
  const inside = panel.Add('TextBox', 'txtInside', { Required: true });
  first.Required = true;
  const focus = [];
  controls.on('focus', function (c) { focus.push(c.Name); });

  assert.equal(await page.Validate(), false);
  assert.deepEqual([inside.Error, first.Error], ['This is required.', 'This is required.'], 'all are checked, not only the first');
  assert.deepEqual(focus, ['txtInside'], 'the order on the form counts');
  inside.Text = 'x';
  assert.equal(await panel.Validate(), true);
  assert.equal(await page.Validate(), false);
  assert.deepEqual(focus, ['txtInside', 'txtFirst']);
  first.Text = 'y';
  assert.equal(await page.Validate(), true);
  assert.equal(focus.length, 2);

  // What the user cannot change is passed over.
  inside.Text = '';
  for (const [control, property, value] of [[inside, 'Visible', false], [inside, 'Enabled', false], [inside, 'Locked', true], [panel, 'Visible', false], [panel, 'Enabled', false]]) {
    const before = control[property];
    control[property] = value;
    assert.equal(await page.Validate(), true, control.Name + '.' + property);
    control[property] = before;
    assert.equal(await page.Validate(), false);
  }
});

test('a control without rules keeps the error a script gave it; one whose handler fails is refused', async function () {
  const { controls, page } = setup();
  const box = page.Add('TextBox', 'txt');
  box.Error = 'taken';
  assert.equal(await box.Validate(), false);
  assert.equal(box.Error, 'taken');
  box.Error = '';

  const reported = [];
  controls.on('error', function (error) { reported.push(error.message); });
  box.on('Validating', function () { throw new Error('oops'); });
  assert.equal(await box.Validate(), false);
  assert.deepEqual(reported, ['oops']);
});

test('leaving an input checks it only after a change', async function () {
  const { page } = setup();
  const box = page.Add('TextBox', 'txt', { Required: true });
  await box._leave();
  assert.equal(box.Error, '', 'the user only passed through');
  box.fire('Change');
  await box._leave();
  assert.equal(box.Error, 'This is required.');
  box.Error = '';
  await box._leave();
  assert.equal(box.Error, '', 'not again');
});

/* ---- designer ---- */

test('a type that says nothing is listed under Other, and a wrong description is refused', function () {
  const { controls } = setup();
  controls.define({ name: 'Plain', properties: { B: 'String', A: 'String' } }, 'test');
  const about = controls.describe('plain');
  assert.deepEqual([about.group, about.icon, about.defaultEvent, about.defaultProperty, about.placedIn], ['Other', '', 'Click', '', null]);
  assert.deepEqual(about.properties.slice(-2).map(function (p) { return p.name + ':' + p.group; }), ['B:Other', 'A:Other']);
  assert.equal(controls.describe('Column').placedIn[0], 'Row');
  [{ colour: 'red' }, { defaultEvent: 'Nope' }, { defaultProperty: 'Nope' }, { contains: 'Row' }].forEach(function (designer) {
    assert.throws(function () { controls.define({ name: 'Wrong', designer: designer }, 'test'); }, code('E_DEFINITION'));
    assert.equal(controls.interfaces.has('Wrong'), false, 'nothing is left behind');
  });
  assert.throws(function () { controls.describe('Nope'); }, code('E_NOT_FOUND'));
});

test('known() describes the palette as plain data for an editor', function () {
  const { forms } = setup();
  const known = forms.known();
  assert.deepEqual(known.designers, { Page: 'FormPage', Control: 'Composite' });
  assert.deepEqual(known.globals, []);
  assert.deepEqual(known.types.filter(function (t) { return t.kind === 'control'; }).map(function (t) { return t.name; }), NAMES);
  assert.deepEqual(known.types.filter(function (t) { return t.kind === 'interface'; }).map(function (t) { return t.name; }), ['Control', 'Container', 'Input', 'Page']);
  assert.deepEqual(JSON.parse(JSON.stringify(known)), known, 'nothing in it but data');

  const byName = function (name) { return known.types.find(function (t) { return t.name === name; }); };
  const form = byName('FormPage');
  assert.deepEqual([form.base, form.isPage, form.open, form.container, form.placedIn], ['Page', true, true, true, []]);
  assert.deepEqual([byName('Composite').open, byName('Panel').open, byName('Button').container], [true, false, false]);
  assert.deepEqual(byName('Column').placedIn, ['Row']);
  assert.deepEqual([byName('Layout').places, byName('Layout').measures], [true, ['Cell', 'X', 'Y', 'Width', 'Height']]);

  const button = byName('Button');
  assert.deepEqual([button.group, button.icon, button.defaultEvent, button.defaultProperty], ['Standard', 'button', 'Click', 'Caption']);
  const member = function (type, name) { return type.members.find(function (m) { return m.name === name; }); };
  assert.deepEqual(member(button, 'Caption'), { name: 'Caption', kind: 'property', type: 'String', description: 'The text on the button.', group: 'Appearance', default: '' });
  assert.equal(member(button, 'Style').choices.length, 17);
  assert.deepEqual(member(button, 'Name').readOnly, true);
  assert.deepEqual(member(button, 'KeyDown').params, [{ name: 'key', type: 'String', optional: false }, { name: 'modifiers', type: 'String', optional: false }]);
  assert.deepEqual(member(byName('ListBox'), 'AddItem').params.map(function (p) { return p.name + ':' + p.optional; }), ['item:false', 'index:true']);
  assert.equal(member(byName('Container'), 'Find').type, 'Control');
});

/* ---- Layout ---- */

/** The cell a control of a layout is in, as "top / left / bottom / right" with the far sides one beyond, or null. */
function place(controls, layout, child) {
  const found = controls.type('Layout').place.arrange(layout)[child._uid];
  if (!found || !found.cell) return null;
  return [found.cell.top, found.cell.left, found.cell.bottom + 1, found.cell.right + 1].join(' / ');
}

test('Layout: cells, ranges, and the next free cell', function () {
  const { controls, page } = setup();
  const layout = page.Add('Layout', 'lay', { Columns: '200, *, 2*' });
  const list = layout.Add('ListBox', 'lst', { Cell: 'a3:A1' });
  const one = layout.Add('Label', 'one');
  const wide = layout.Add('Label', 'wide', { Cell: 'B2:C2' });
  const two = layout.Add('Label', 'two');
  const three = layout.Add('Label', 'three');
  const loose = layout.Add('Label', 'loose', { X: 5 });
  assert.equal(list.Cell, 'A1:A3');
  assert.deepEqual([list, one, wide, two, three, loose].map(function (c) { return place(controls, layout, c); }),
    ['1 / 1 / 4 / 2', '1 / 2 / 2 / 3', '2 / 2 / 3 / 4', '1 / 3 / 2 / 4', '3 / 2 / 4 / 3', null]);
  one.Visible = false;                         // a hidden control leaves its cell free
  assert.equal(place(controls, layout, two), '1 / 2 / 2 / 3');

  const type = controls.type('Layout');
  assert.equal(type.place.columns(layout), 3);
  assert.deepEqual(type.place.tracks('lay.Columns', layout.Columns), [{ kind: 'pixels', value: 200 }, { kind: 'share', value: 1 }, { kind: 'share', value: 2 }]);
  assert.deepEqual(type.place.tracks('x', 'auto, 33.3%'), [{ kind: 'auto' }, { kind: 'percent', value: 33.3 }]);
});

test('Layout: wrong sizes, cells and places are refused and change nothing', function () {
  const { page } = setup();
  const layout = page.Add('Layout', 'lay', { Columns: '100, *' });
  const label = layout.Add('Label', 'lbl', { Cell: 'B7' });
  assert.equal(label.Cell, 'B7', 'rows are added as needed');
  assert.throws(function () { label.Cell = 'C1'; }, /lbl\.Cell is C1, but lay has only the columns A to B/);
  assert.equal(label.Cell, 'B7');
  assert.throws(function () { layout.Columns = '*'; }, /only column A/);
  assert.equal(layout.Columns, '100, *');
  ['B0', '2B', 'B', 'A1:B'].forEach(function (cell) { assert.throws(function () { label.Cell = cell; }, code('E_VALUE'), cell); });
  ['wide', '10px', '-5', '0*', '*,,*'].forEach(function (sizes) {
    assert.throws(function () { layout.Columns = sizes; }, code('E_VALUE'), sizes);
    assert.throws(function () { layout.Rows = sizes; }, code('E_VALUE'), sizes);
  });
  assert.throws(function () { layout.Columns = new Array(27).fill('*').join(','); }, /up to 26 columns/);
  layout.Rows = 'auto, 2 *, 33.3%';
  assert.throws(function () { label.Width = -1; }, code('E_VALUE'));
  assert.throws(function () { label.X = true; }, code('E_VALUE'));
});

test('Layout: a cell outside its columns is refused whatever the order things are said in', function () {
  const { page } = setup();
  const layout = page.Add('Layout', 'lay');
  layout.Add('Label', 'lbl', { Cell: 'D1' });  // fine: no columns declared yet
  assert.throws(function () { layout.Columns = '*, *'; }, code('E_VALUE'));
  const second = page.Add('Layout', 'second', { Columns: '*' });
  assert.throws(function () { second.Add('Label', 'l2', { Cell: 'B1' }); }, code('E_VALUE'));
});

/* ---- Tabs and split panes ---- */

test('Tabs: the tab in front, and what Current takes', function () {
  const { controls, page } = setup();
  const tabs = page.Add('Tabs', 'tabsMain');
  assert.equal(tabs.Current, '', 'no tab, none in front');
  const first = tabs.Add('Tab', 'tabFirst', { Caption: 'First' });
  const second = tabs.Add('Tab', 'tabSecond');
  const third = tabs.Add('Tab', 'tabThird', { Marked: true, CanClose: true });
  assert.deepEqual([first.Caption, second.Caption, second.Marked, second.CanClose, third.Marked, third.CanClose], ['First', '', false, false, true, true]);
  assert.equal(tabs.Current, 'tabFirst', 'the first is in front to begin with');

  const changes = [];
  controls.on('change', function (control, property) { if (control === tabs) changes.push(property); });
  tabs.Current = 'TABSECOND';
  assert.equal(tabs.Current, 'tabSecond', 'names ignore case');
  assert.deepEqual(changes, ['Current'], 'whoever draws it is told');

  assert.throws(function () { tabs.Current = 'tabNone'; }, /tabsMain\.Current must be the name of one of its visible tabs \(got "tabNone"\)/);
  third.Visible = false;
  assert.throws(function () { tabs.Current = 'tabThird'; }, code('E_VALUE'), 'a tab that is not visible cannot come to the front');
  assert.equal(tabs.Current, 'tabSecond');

  // The tab in front goes: the one that takes its place is in front.
  second.Visible = false;
  assert.equal(tabs.Current, 'tabFirst');
  second.Visible = true;
  third.Visible = true;
  tabs.Current = 'tabSecond';
  tabs.Remove('tabSecond');
  assert.equal(tabs.Current, 'tabThird');
  tabs.Remove('tabThird');
  assert.equal(tabs.Current, 'tabFirst');
  tabs.Remove('tabFirst');
  assert.equal(tabs.Current, '');
});

test('Tabs hold only tabs, a Tab sits only in Tabs, and what is inside a tab is a member of the form', function () {
  const { page } = setup();
  const tabs = page.Add('Tabs', 'tabsMain');
  assert.throws(function () { tabs.Add('Button', 'btnWrong'); }, /Tabs "tabsMain" can hold only tabs, not Button\. Put it in a Tab\./);
  assert.throws(function () { page.Add('Tab', 'tabLoose'); }, /Tab "tabLoose" belongs in a Tabs control, not in FormPage "Lab"\./);
  assert.throws(function () { page.Add('Panel', 'pnl').Add('Tab', 'tabLoose'); }, code('E_VALUE'));
  assert.equal(page.Find('btnWrong'), null);
  assert.equal(page.Find('tabLoose'), null, 'what was refused is not there');
  const tab = tabs.Add('Tab', 'tabFirst');
  const button = tab.Add('Button', 'btnGo');
  assert.equal(page.btnGo, button);
  assert.equal(button.Container, tab);
  assert.equal(tab.Container, tabs);
});

test('Tabs raise TabChanged and TabClose to whoever listens', function () {
  const { page } = setup();
  const tabs = page.Add('Tabs', 'tabsMain');
  tabs.Add('Tab', 'tabFirst');
  const seen = [];
  tabs.on('TabChanged', function () { seen.push('changed'); });
  tabs.on('TabClose', function (name) { seen.push('close ' + name); });
  tabs.fire('TabChanged');
  tabs.fire('TabClose', 'tabFirst');
  assert.deepEqual(seen, ['changed', 'close tabFirst']);
  assert.equal(tabs.Controls.length, 1, 'the tab stays until a script removes it');
});

test('SplitPane: two controls and no more, and what Position takes', function () {
  const { page } = setup();
  const split = page.Add('SplitPane', 'splMain');
  assert.deepEqual([split.Direction, split.Sized, split.Position, split.MinSize], ['Horizontal', 'First', '50%', 60]);
  split.Add('Panel', 'pnlLeft');
  split.Add('Panel', 'pnlRight');
  assert.throws(function () { split.Add('Button', 'btnThird'); }, /SplitPane "splMain" holds two controls and is full\. To put more in a pane, put a container there\./);
  assert.equal(split.Controls.length, 2);
  split.Remove('pnlRight');
  split.Add('Label', 'lblRight');

  split.Position = 200;
  assert.equal(split.Position, 200);
  split.Position = ' 30 % ';
  assert.equal(split.Position, '30%');
  split.Position = '120';
  assert.equal(split.Position, 120);
  ['wide', '', '101%', -1, true, null, '10px'].forEach(function (value) {
    assert.throws(function () { split.Position = value; }, /splMain\.Position must be a number of pixels, or a percentage such as "30%"/, String(value));
  });
  assert.equal(split.Position, 120, 'what was refused changed nothing');
  assert.throws(function () { split.Direction = 'Diagonal'; }, code('E_VALUE'));
  assert.throws(function () { split.Sized = 'Third'; }, code('E_VALUE'));
  const seen = [];
  split.on('Resized', function () { seen.push('resized'); });
  split.fire('Resized');
  assert.deepEqual(seen, ['resized']);
});

test('a script lays out tabs and a split pane in a Page block, and hears TabChanged', async function () {
  const BasicScript = require(path.join(__dirname, '..', 'index.js'));
  const forms = F.create();
  const printed = [];
  const runtime = forms.runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(BasicScript.compile([
    'Page Home',
    '    Tabs tabsMain',
    '        Tab tabNotes',
    '            Caption = "Notes"',
    '            SplitPane splNotes',
    '                Position = "30%"',
    '                ListBox lstNotes',
    '                End ListBox',
    '                TextBox txtNote',
    '                End TextBox',
    '            End SplitPane',
    '        End Tab',
    '        Tab tabLog',
    '            CanClose = True',
    '        End Tab',
    '    End Tabs',
    '',
    '    Sub tabsMain_TabChanged()',
    '        Debug.Print "front: " & tabsMain.Current',
    '    End Sub',
    '',
    '    Sub tabsMain_TabClose(tab As String)',
    '        tabsMain.Remove tab',
    '        Debug.Print "closed " & tab & ", front: " & tabsMain.Current',
    '    End Sub',
    'End Page',
    '',
    'Public frmHome As Home',
    '',
    'Sub Main()',
    '    Set frmHome = New Home',
    '    frmHome.Show',
    '    frmHome.tabsMain.Current = "tabLog"',
    '    Debug.Print frmHome.tabsMain.Current; " "; frmHome.splNotes.Position; " "; frmHome.txtNote.Container.Name',
    'End Sub'
  ].join('\n'), { name: 'Home.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  assert.deepEqual(printed, ['tabLog 30% splNotes']);
  const home = runtime.hostObjectOf(await runtime.getVariable('frmHome'));
  home.tabsMain.Current = 'tabNotes';
  await home.tabsMain.fireAndWait('TabChanged');
  await home.tabsMain.fireAndWait('TabClose', 'tabLog');
  assert.deepEqual(printed.slice(1), ['front: tabNotes', 'closed tabLog, front: tabNotes']);
});

/* ---- Tree ---- */

test('Tree: paths make branches, and the items on screen are those whose branches are open', function () {
  const { controls, page } = setup();
  const tree = page.Add('Tree', 'treFiles', { Items: ['pages/about.html', 'pages/blog/first.html', '/images/', 'readme.txt', 'pages/index.html', ''] });
  const shown = function () {
    return F.treeRows(tree).map(function (row) { return row.level + ' ' + row.path + (row.branch ? (row.open ? ' open' : ' closed') : '') + (row.branch && !row.filled ? ' empty' : ''); });
  };
  assert.deepEqual(tree.Items, ['pages/about.html', 'pages/blog/first.html', '/images/', 'readme.txt', 'pages/index.html', '']);
  assert.deepEqual(shown(), ['1 pages closed', '1 images closed empty', '1 readme.txt'], 'a new tree shows its branches closed');
  assert.deepEqual([tree.IsBranch('pages'), tree.IsBranch('images/'), tree.IsBranch('/pages/blog/'), tree.IsBranch('readme.txt'), tree.IsBranch('pages/about.html')], [true, true, true, false, false]);

  const changes = [];
  controls.on('change', function (control, property) { if (control === tree) changes.push(property); });
  tree.Expand('pages/blog');
  assert.deepEqual(shown(), ['1 pages open', '2 pages/about.html', '2 pages/blog open', '3 pages/blog/first.html', '2 pages/index.html', '1 images closed empty', '1 readme.txt'], 'in the order given, and the branches that lead there open too');
  tree.Collapse('pages/blog');
  tree.Collapse('pages/blog');
  tree.Expand('readme.txt');
  assert.deepEqual(changes, ['Items', 'Items', 'Items'], 'whoever draws it is told; closing what is closed tells nothing');
  assert.deepEqual(shown().slice(0, 4), ['1 pages open', '2 pages/about.html', '2 pages/blog closed', '2 pages/index.html']);

  assert.throws(function () { tree.Expand('nowhere'); }, /treFiles has no item "nowhere"\./);
  assert.throws(function () { tree.IsBranch(''); }, code('E_NOT_FOUND'));
  assert.throws(function () { tree.Items = 'pages'; }, code('E_VALUE'));
});

test('Tree: Selected opens the way to an item, and stays out of a closed branch', function () {
  const { page } = setup();
  const tree = page.Add('Tree', 'treFiles', { Items: ['pages/blog/first.html', 'pages/index.html', 'readme.txt'] });
  const paths = function () { return F.treeRows(tree).map(function (row) { return row.path; }); };
  assert.equal(tree.Selected, '');
  tree.Selected = '/pages/blog/first.html';
  assert.equal(tree.Selected, 'pages/blog/first.html');
  assert.deepEqual(paths(), ['pages', 'pages/blog', 'pages/blog/first.html', 'pages/index.html', 'readme.txt']);
  assert.throws(function () { tree.Selected = 'pages/none.html'; }, /treFiles has no item "pages\/none\.html"\./);
  assert.equal(tree.Selected, 'pages/blog/first.html');

  tree.Collapse('pages');
  assert.equal(tree.Selected, 'pages', 'what is selected does not disappear into a closed branch');
  tree.Selected = '';
  assert.equal(tree.Selected, '');

  // Items given anew: what was open and what was selected stay, if they are still there.
  tree.Selected = 'pages/blog/first.html';
  tree.Items = ['pages/blog/first.html', 'pages/blog/second.html', 'notes/'];
  assert.equal(tree.Selected, 'pages/blog/first.html');
  assert.deepEqual(paths(), ['pages', 'pages/blog', 'pages/blog/first.html', 'pages/blog/second.html', 'notes']);
  tree.Items = ['pages/index.html', 'pages/blog'];
  assert.equal(tree.Selected, '');
  assert.deepEqual(paths(), ['pages', 'pages/index.html', 'pages/blog'], 'what is no branch any more is not open');
});

test('a Page block with a tree: a script fills it, asks it and hears its events', async function () {
  const B = require(path.join(__dirname, '..', 'index.js'));
  const printed = [];
  const forms = F.create();
  const runtime = forms.runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(B.compile([
    'Option Explicit',
    'Page Home',
    '    Tree treFiles',
    '        Items = Array("pages/about.html", "images/", "readme.txt")',
    '    End Tree',
    '',
    '    Sub Page_Load()',
    '        treFiles.Selected = "pages/about.html"',
    '        Debug.Print treFiles.Selected & " " & treFiles.IsBranch("pages") & " " & treFiles.IsBranch("readme.txt") & " " & UBound(treFiles.Items)',
    '    End Sub',
    '',
    '    Sub treFiles_ItemSelected(path As String)',
    '        Debug.Print "selected " & path',
    '    End Sub',
    '',
    '    Sub treFiles_ItemOpened(path As String)',
    '        Debug.Print "opened " & path',
    '    End Sub',
    'End Page',
    'Public frm As Home',
    'Sub Main()',
    '    Set frm = New Home',
    '    frm.Show',
    'End Sub'
  ].join('\n'), { name: 'Home.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  const tree = runtime.hostObjectOf(await runtime.getVariable('frm')).treFiles;
  await tree.fireAndWait('ItemSelected', 'readme.txt');
  await tree.fireAndWait('ItemOpened', 'readme.txt');
  assert.deepEqual(printed, ['pages/about.html True False 2', 'selected readme.txt', 'opened readme.txt']);
});
