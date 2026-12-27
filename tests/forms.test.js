'use strict';

/*
 * Forms through the engine (forms/forms.js): a forms runtime makes the Runtime, and Page
 * and Control blocks of scripts become forms and control types of the default palette.
 * Nothing is drawn: a form made where there is no screen works as far as its code goes.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BasicScript = require(path.join(__dirname, '..', 'index.js'));
const F = require(path.join(__dirname, '..', 'forms.js'));

/** A forms runtime and its Runtime, with the sources loaded and their module code run. */
async function program(source, options) {
  const printed = [];
  const forms = F.create();
  const given = Object.assign({}, options);
  given.host = Object.assign({ print: function (line) { printed.push(line); } }, given.host);
  const runtime = forms.runtime(given);
  const sources = typeof source === 'string' ? { 'Test.bas': source } : source;
  Object.keys(sources).forEach(function (name) { runtime.load(BasicScript.compile(sources[name], { name: name })); });
  await runtime.run();
  /** Makes a form of a Page block and gives the form itself, a control. */
  async function form(name) {
    return runtime.hostObjectOf(await runtime.create(name, []));
  }
  return { forms: forms, runtime: runtime, printed: printed, form: form };
}

function rejection(promise) {
  return promise.then(function (value) { throw new Error('expected a rejection, got ' + JSON.stringify(value)); }, function (e) { return e; });
}

/** The control and what is inside it, one line each. */
function tree(control, indent) {
  const pad = indent || '';
  return [pad + control.Type + ' ' + control.Name].concat((control.Controls || []).map(function (c) { return tree(c, pad + '  '); })).join('\n');
}

const HOME = [
  'Option Explicit',
  '',
  'Page Home',
  '    Title = "Notes"',
  '    Panel pnlEditor',
  '        Caption = "Editor"',
  '        TextBox txtNote',
  '            Label = "Note"',
  '            Rows = 2 + 2',
  '        End TextBox',
  '        Button btnSave',
  '            Caption = "Save"',
  '        End Button',
  '    End Panel',
  '',
  '    Private saves As Long',
  '',
  '    Sub btnSave_Click()',
  '        saves = saves + 1',
  '        Title = "Saved " & saves & " times: " & txtNote.Text',
  '    End Sub',
  '',
  '    Sub Page_Load()',
  '        Debug.Print "loaded " & Title',
  '        txtNote.SetFocus',
  '    End Sub',
  '',
  '    Sub Page_Unload()',
  '        Debug.Print "unloaded"',
  '    End Sub',
  'End Page',
  ''
].join('\n');

/* ---- A form ------------------------------------------------------------------------------ */

test('a Page block becomes a form of the palette, with its controls, property lines and event procedures', async function () {
  const t = await program(HOME);
  const home = await t.form('Home');
  assert.equal(tree(home), [
    'FormPage Home',
    '  Panel pnlEditor',
    '    TextBox txtNote',
    '    Button btnSave'
  ].join('\n'));
  assert.deepEqual([home.Title, home.pnlEditor.Caption, home.txtNote.Label, home.txtNote.Rows, home.btnSave.Caption], ['Notes', 'Editor', 'Note', 4, 'Save']);
  assert.equal(home instanceof F.Container, true);

  const focused = [];
  t.forms.controls.on('focus', function (control) { focused.push(control.Name); });
  home.Show();
  await home.fireAndWait('Click');             // lets the handler of Load finish
  assert.deepEqual(t.printed, ['loaded Notes']);
  assert.deepEqual(focused, ['txtNote']);

  home.txtNote.Text = 'milk';
  await home.btnSave.fireAndWait('Click');
  await home.btnSave.fireAndWait('Click');
  assert.equal(home.Title, 'Saved 2 times: milk');

  home.Close();
  await home.fireAndWait('Click');
  assert.deepEqual(t.printed, ['loaded Notes', 'unloaded']);
});

test('a script makes, shows and changes a form itself', async function () {
  const t = await program([
    'Option Explicit',
    'Page Lab',
    '    Button btnGo',
    '    End Button',
    '    Sub New()',
    '        Dim panel',
    '        Set panel = Add("Panel", "pnlLate")',
    '        panel.Add "Label", "lblLate"',
    '        Me.lblLate.Caption = "added at run time"',
    '        Debug.Print "made"',
    '    End Sub',
    '    Sub Page_Load()',
    '        Debug.Print "load"',
    '    End Sub',
    'End Page',
    '',
    'Sub Main()',
    '    Dim form As Lab',
    '    Set form = New Lab',
    '    form.Show',                               // from outside New: the event procedures are joined by now
    '    Debug.Print form.Controls(1).Name; " "; form.lblLate.Caption; " "; TypeName(form)',
    '    form.btnGo.Caption = "Go"',
    '    form.Remove "pnlLate"',
    '    Debug.Print UBound(form.Controls)',
    '    form.Close',
    'End Sub'
  ].join('\n'));
  const shown = [];
  t.forms.controls.on('show', function (form) { shown.push('show ' + form.Name + ' ' + tree(form).split('\n').length); });
  t.forms.controls.on('close', function (form) { shown.push('close ' + form.Name); });
  await t.runtime.call('Main', []);
  assert.deepEqual(t.printed, ['made', 'load', 'pnlLate added at run time Lab', '0']);
  assert.deepEqual(shown, ['show Lab 4', 'close Lab']);
});

test('the types of the palette are types of the language', async function () {
  const t = await program([
    'Option Explicit',
    'Page Lab',
    '    TextBox txt',
    '    End TextBox',
    '    Panel pnl',
    '    End Panel',
    'End Page',
    '',
    'Function Kinds() As String',
    '    Dim form As New Lab',
    '    Dim box As TextBox',
    '    Dim holder As Container',
    '    Set box = form.txt',
    '    Set holder = form.pnl',
    '    Kinds = TypeName(box) & " " & (TypeOf box Is Input) & " " & (TypeOf box Is Control) & " " & (TypeOf box Is Container) & " " & (TypeOf form Is Page)',
    'End Function',
    '',
    'Sub Wrong()',
    '    Dim form As New Lab',
    '    Dim box As TextBox',
    '    Set box = form.pnl',
    'End Sub'
  ].join('\n'));
  assert.equal(await t.runtime.call('Kinds', []), 'TextBox True True False True');
  const error = await rejection(t.runtime.call('Wrong', []));
  assert.equal(error.number, 13, 'a Panel is not a TextBox');
});

test('one Page block can be based on another', async function () {
  const t = await program([
    'Page Base',
    '    Title = "Base"',
    '    Button btnClose',
    '        Caption = "Close"',
    '    End Button',
    '    Public Closed As Long',
    '    Sub btnClose_Click()',
    '        Closed = Closed + 1',
    '    End Sub',
    'End Page',
    '',
    'Page Details',
    '    Inherits Base',
    '    Title = "Details"',
    '    Label lblMore',
    '    End Label',
    'End Page'
  ].join('\n'));
  const details = await t.form('Details');
  assert.equal(tree(details), ['FormPage Details', '  Button btnClose', '  Label lblMore'].join('\n'));
  assert.equal(details.Title, 'Details');
  await details.btnClose.fireAndWait('Click');
  assert.equal(t.runtime.peek(t.runtime.scriptObjectOf(details), 'Closed'), 1);
});

/* ---- Control blocks ------------------------------------------------------------------------ */

const ADDRESS = [
  'Option Explicit',
  '',
  'Control AddressBox',
  '    TextBox txtStreet',
  '        Label = "Street"',
  '    End TextBox',
  '    Button btnClear',
  '        Caption = "Clear"',
  '    End Button',
  '',
  '    Public Function Street() As String',
  '        Street = txtStreet.Text',
  '    End Function',
  '',
  '    Sub btnClear_Click()',
  '        txtStreet.Text = ""',
  '    End Sub',
  'End Control',
  '',
  'Page Customer',
  '    AddressBox addrHome',
  '    End AddressBox',
  '    Panel pnlWork',
  '        AddressBox addrWork',
  '        End AddressBox',
  '    End Panel',
  '',
  '    Public Function Streets() As String',
  '        Streets = addrHome.Street() & " / " & addrWork.Street()',
  '    End Function',
  'End Page',
  ''
].join('\n');

test('a Control block becomes a control type that forms can hold, each with its own members', async function () {
  const t = await program(ADDRESS);
  assert.equal(t.forms.controls.type('AddressBox'), undefined, 'defined when it is first needed');
  const customer = await t.form('Customer');
  assert.equal(tree(customer), [
    'FormPage Customer',
    '  AddressBox addrHome',
    '    TextBox txtStreet',
    '    Button btnClear',
    '  Panel pnlWork',
    '    AddressBox addrWork',
    '      TextBox txtStreet',
    '      Button btnClear'
  ].join('\n'));
  const type = t.forms.controls.type('AddressBox');
  assert.deepEqual([type.base, type.scope, type.owner], ['Composite', true, 'script']);
  assert.equal(customer.txtStreet, undefined, 'what is inside belongs to the control, not to the form');

  customer.addrHome.txtStreet.Text = 'Main St';
  customer.addrWork.txtStreet.Text = 'High St';
  assert.equal(await t.runtime.invoke(t.runtime.scriptObjectOf(customer), 'Streets', []), 'Main St / High St');
  await customer.addrHome.btnClear.fireAndWait('Click');
  assert.deepEqual([customer.addrHome.txtStreet.Text, customer.addrWork.txtStreet.Text], ['', 'High St']);
});

test('a control of a Control block added later gets its script object too', async function () {
  const t = await program(ADDRESS);
  const customer = await t.form('Customer');
  const late = customer.Add('AddressBox', 'addrLate');
  const instance = await t.forms.adopted(late);
  assert.equal(t.runtime.hostObjectOf(instance), late);
  assert.equal(t.forms.adopted(customer.pnlWork), undefined, 'a control of the palette has none');
  late.txtStreet.Text = 'Late Lane';
  assert.equal(await t.runtime.invoke(instance, 'Street', []), 'Late Lane');
});

/* ---- What is wrong ---------------------------------------------------------------------------- */

test('what a form gets wrong is the error of the statement that makes it', async function () {
  const cases = [
    ['Page Home\n  Whatever w\n  End Whatever\nEnd Page', 440, /There is no control type "Whatever"\. Known: FormPage, Panel/],
    ['Page Home\n  Button b\n    Style = "purple"\n  End Button\nEnd Page', 440, /b\.Style must be one of primary/],
    ['Page Home\n  Button b\n    Colour = "red"\n  End Button\nEnd Page', 438, /Colour/],
    ['Page Home\n  Button b\n    Label x\n    End Label\n  End Button\nEnd Page', 440, /Button "b" cannot hold other controls, so "x" cannot be placed in it/],
    ['Page Home\n  Button b\n  End Button\n  Label B\n  End Label\nEnd Page', null, /b/i]
  ];
  for (const [source, number, message] of cases) {
    let error;
    try {
      const t = await program(source);
      error = await rejection(t.runtime.create('Home', []));
    } catch (e) {
      error = e;                                  // found when the program was compiled or linked
    }
    if (number === null) assert.ok(error instanceof BasicScript.CompileError, source);
    else assert.equal(error.number, number, source);
    assert.match(error.errors ? error.errors[0].message : error.message, message, source);
  }
});

test('a script can handle what a control refuses', async function () {
  const t = await program([
    'Page Lab',
    '    Button btn',
    '    End Button',
    '    Function Try() As String',
    '        On Error Resume Next',
    '        btn.Style = "purple"',
    '        Try = Err.Number & ": " & Left(Err.Description, 32)',
    '    End Function',
    'End Page'
  ].join('\n'));
  const lab = await t.form('Lab');
  assert.equal(await t.runtime.invoke(t.runtime.scriptObjectOf(lab), 'Try', []), '440: btn.Style must be one of primary');
  assert.equal(lab.btn.Style, 'primary');
});

test('an event procedure that fails is reported, and the form goes on', async function () {
  const t = await program([
    'Page Lab',
    '    Button btn',
    '    End Button',
    '    Public Clicks As Long',
    '    Sub btn_Click()',
    '        Clicks = Clicks + 1',
    '        If Clicks = 1 Then Err.Raise 5',
    '    End Sub',
    'End Page'
  ].join('\n'));
  const lab = await t.form('Lab');
  const reported = [];
  t.forms.controls.on('error', function (error, context) { reported.push(error.number + ' ' + context); });
  assert.equal(await lab.btn.fireAndWait('Click'), false);
  assert.equal(await lab.btn.fireAndWait('Click'), true);
  assert.deepEqual(reported, ['5 in a handler for btn Click']);
});

test('a program with forms that is run with no forms runtime is refused, and told why', function () {
  const runtime = new BasicScript.Runtime({});
  runtime.load(BasicScript.compile('Page Home\nEnd Page', { name: 'Test.bas' }));
  assert.throws(function () { runtime.link(); }, function (error) {
    return error instanceof BasicScript.CompileError && /A Page block needs a base class, and this host names none for Page blocks/.test(error.errors[0].message);
  });
});

/* ---- The program's own options ------------------------------------------------------------------ */

test('what the program gives its Runtime still counts beside the forms', async function () {
  const made = [];
  const t = await program([
    'Class Gadget',
    '    Inherits Device',
    'End Class',
    '',
    'Page Home',
    '    Button btn',
    '    End Button',
    'End Page',
    '',
    'Function Check() As String',
    '    Dim thing As Device',
    '    Set thing = Maker.Make()',
    '    Check = Maker.Name & " " & (TypeOf thing Is Device)',
    'End Function'
  ].join('\n'), {
    globals: { Maker: { Name: 'maker', Make: function () { return { isDevice: true }; } } },
    resolveHostClass: function (name) {
      return name.toLowerCase() === 'device' ? { create: function (className) { made.push(className); return { isDevice: true }; } } : undefined;
    },
    resolveType: function (name) {
      return name.toLowerCase() === 'device' ? function (value) { return !!value && value.isDevice === true; } : undefined;
    }
  });
  assert.equal(await t.runtime.call('Check', []), 'maker True');
  await t.runtime.create('Gadget', []);
  assert.deepEqual(made, ['Gadget']);
  assert.equal((await t.form('Home')).btn.Type, 'Button');
});

test('a forms runtime serves one Runtime', function () {
  const forms = F.create();
  forms.runtime();
  assert.throws(function () { forms.runtime(); }, function (error) { return error instanceof F.Error && error.code === 'E_FORMS'; });
});

test('under Node the forms runtime comes from the package, and says where its files are', function () {
  const fs = require('fs');
  assert.equal(F, BasicScript.forms);
  assert.deepEqual(F.FILES, ['model.js', 'palette.js', 'grid.js', 'view.js', 'forms.js']);
  F.FILES.forEach(function (file) { assert.ok(fs.existsSync(path.join(F.FOLDER, file)), file); });
  assert.ok(fs.existsSync(path.join(F.FOLDER, F.STYLESHEET)), 'the stylesheet of the forms lies beside them');
  const listed = require(path.join(__dirname, '..', 'package.json')).files;
  assert.ok(listed.indexOf('forms') >= 0 && listed.indexOf('forms.js') >= 0, 'the package ships the forms runtime');
});

/* ---- Where there is no screen ------------------------------------------------------------------- */

test('what draws forms is loaded under Node too, and does nothing until a form has a place', function () {
  assert.equal(typeof F.draw, 'function');
  assert.equal(F.drawers.has('Button'), true);
  assert.equal(F.drawers.has('button'), true, 'names ignore case, as everywhere');
  assert.equal(F.drawers.has('Nope'), false);

  const forms = F.create();
  const form = forms.controls.create('FormPage', 'Lab', { controls: [{ type: 'Button', name: 'btn' }] });
  form.Show();
  assert.equal(forms.controls.isOpen(form), true);
  assert.equal(forms.viewOf(form), undefined, 'no place was given, so nothing is drawn');
  form.btn.Caption = 'still works';
  form.Close();

  assert.throws(function () { F.draw(form, null); }, function (error) { return error instanceof F.Error && error.code === 'E_ARGUMENT'; });
  assert.throws(function () { F.draw({}, {}); }, function (error) { return error instanceof F.Error && error.code === 'E_ARGUMENT'; });
});

test('a forms runtime asks for the place of a form when the form opens, and a place that is none draws nothing', function () {
  const asked = [];
  const forms = F.create({ place: function (form) { asked.push(form.Name); return null; } });
  const form = forms.controls.create('FormPage', 'Lab');
  form.Show();
  form.Show();
  assert.deepEqual(asked, ['Lab', 'Lab'], 'asked again while it has no place');
  assert.equal(forms.viewOf(form), undefined);
  form.Close();
  assert.throws(function () { F.create({ place: 'here' }); }, function (error) { return error instanceof F.Error && error.code === 'E_ARGUMENT'; });
});

/* ---- Modal forms, and being told of forms ------------------------------------------------------- */

test('a form shown modal holds the script until it is closed, and whoever gives the places is told of each form', async function () {
  const printed = [];
  const told = [];
  const forms = F.create({
    shown: function (form, isModal) { told.push('shown ' + form.Name + (isModal ? ' modal' : '')); },
    closed: function (form) { told.push('closed ' + form.Name); }
  });
  const runtime = forms.runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(BasicScript.compile([
    'Option Explicit',
    'Public frmAsk As Ask',
    'Page Home',
    'End Page',
    'Page Ask',
    '    Button btnOk',
    '    End Button',
    '    Sub btnOk_Click()',
    '        Debug.Print "ok"',
    '        Me.Close',
    '    End Sub',
    'End Page',
    'Sub Main()',
    '    Dim frmHome As Home',
    '    Set frmHome = New Home',
    '    frmHome.Show',
    '    frmHome.Show vbModeless',
    '    Debug.Print "home is shown"',
    '    Set frmAsk = New Ask',
    '    frmAsk.Show vbModal',
    '    Debug.Print "asked"',
    '    frmHome.Close',
    'End Sub'
  ].join('\n'), { name: 'Test.bas' }));
  await runtime.run();
  let returned = false;
  const main = runtime.call('Main', []).then(function () { returned = true; });
  for (let i = 0; i < 20 && told.length < 3; i++) await new Promise(function (done) { setTimeout(done, 5); });
  assert.deepEqual(printed, ['home is shown']);
  assert.deepEqual(told, ['shown Home', 'shown Home', 'shown Ask modal']);
  assert.equal(returned, false, 'Main waits for the modal form');
  const ask = runtime.hostObjectOf(await runtime.getVariable('frmAsk'));
  ask.btnOk.fire('Click');
  await main;
  assert.deepEqual(printed, ['home is shown', 'ok', 'asked']);
  assert.deepEqual(told, ['shown Home', 'shown Home', 'shown Ask modal', 'closed Ask', 'closed Home']);
  assert.throws(function () { F.create({ shown: 1 }); }, function (error) { return error instanceof F.Error && error.code === 'E_ARGUMENT'; });
});

test('a form cannot be shown from its own Sub New, and says how it is shown', async () => {
  const forms = F.create();
  const runtime = forms.runtime({});
  runtime.load(BasicScript.compile([
    'Page Early',
    '    Public Sub New()',
    '        Show',
    '    End Sub',
    'End Page',
    '',
    'Page Late',
    '    Public loads As Long',
    '    Sub Page_Load()',
    '        loads = loads + 1',
    '    End Sub',
    'End Page',
    '',
    'Public frmLate As Late',
    '',
    'Sub Wrong()',
    '    Dim frm As Early',
    '    Set frm = New Early',
    'End Sub',
    '',
    'Sub Right()',
    '    Set frmLate = New Late',
    '    frmLate.Show',
    'End Sub'
  ].join('\n'), { name: 'Early.bas' }));
  await runtime.run();
  await assert.rejects(runtime.call('Wrong', []), /Early cannot be shown from its own Sub New.*Show the form from outside, after New\./);
  await runtime.call('Right', []);
  const late = runtime.hostObjectOf(await runtime.getVariable('frmLate'));
  assert.equal(forms.controls.isOpen(late), true);
});
