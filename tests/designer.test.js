'use strict';

/*
 * Page and Control blocks (docs/specs/basic-spec-designer.md), with fake host classes: the syntax
 * and its errors, creation order, property lines, child blocks, bare names, adopt, peek and
 * poke, activity, inheritance between designer classes, event binding and rebind.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { BasicScript, FIXED_NOW, refused, refusedAll, lines } = require('./helpers/basic');

function rejection(promise) {
  return promise.then(function (value) { throw new Error('expected a rejection, got ' + JSON.stringify(value)); }, function (e) { return e; });
}

/** A fake control: properties are whatever is assigned, children are members of the top control, events go through hostListen. */
class Control {
  constructor(type, name, top) {
    this.Type = type;
    this.Name = name;
    this._top = top || this;
    this._listeners = {};
    this._children = [];
    this._known = null;
  }
  on(event, fn) {
    const list = this._listeners[event] = this._listeners[event] || [];
    list.push(fn);
    const self = this;
    return function () { self._listeners[event] = self._listeners[event].filter(function (f) { return f !== fn; }); };
  }
  emit(event) {
    const args = Array.prototype.slice.call(arguments, 1);
    return Promise.all((this._listeners[event] || []).map(function (fn) { return fn.apply(null, args); }));
  }
  count(event) {
    return (this._listeners[event] || []).length;
  }
  [BasicScript.hostListen](event, callback) {
    const canonical = event.charAt(0).toUpperCase() + event.slice(1).toLowerCase();
    if (this._known && this._known.indexOf(canonical) < 0) return BasicScript.noSuchMember;
    return this.on(canonical, callback);
  }
  [BasicScript.hostSet](name, value) {
    if (!/^[A-Za-z]/.test(name) || name === 'Locked') return false;
    this[name] = value;
    return true;
  }
  Add(type, name) {
    const child = new Control(type, name, this._top);
    this._children.push(child);
    Object.defineProperty(this._top, name, { configurable: true, get: function () { return child; } });
    return child;
  }
  SetFocus() {
    this.Focused = true;
  }
  /** The control and what is inside it, one line each, with the properties that were set. */
  tree(indent) {
    const pad = indent || '';
    const self = this;
    const props = Object.keys(this).filter(function (k) { return /^[A-Z]/.test(k) && k !== 'Type' && k !== 'Name'; }).map(function (k) {
      return k + '=' + (self[k] instanceof Control ? '<' + self[k].Name + '>' : JSON.stringify(self[k]));
    });
    return [pad + this.Type + ' ' + this.Name + (props.length ? ' ' + props.join(' ') : '')].concat(this._children.map(function (c) { return c.tree(pad + '  '); })).join('\n');
  }
}

/** A Runtime with the host classes FormPage (for Page blocks) and Composite (for Control blocks). */
function host(source, extra) {
  const printed = [];
  const made = [];
  const log = [];
  function hostClass(name, selfName) {
    return {
      selfName: selfName,
      create: function (className, args) {
        log.push('create ' + name + ' for ' + className + (args.length ? ' ' + JSON.stringify(args) : ''));
        const control = new Control(name, className);
        made.push(control);
        return control;
      },
      addChild: function (parent, typeName, childName) {
        log.push('addChild ' + typeName + ' ' + childName + ' in ' + parent.Name);
        return parent.Add(typeName, childName);
      }
    };
  }
  const options = Object.assign({
    designers: { Page: 'FormPage', Control: 'Composite' },
    hostClasses: { FormPage: hostClass('FormPage', 'Page'), Composite: hostClass('Composite', 'Control'), Bare: { create: function (className) { const c = new Control('Bare', className); made.push(c); return c; } } }
  }, extra);
  options.host = Object.assign({ print: function (line) { printed.push(line); }, now: function () { return FIXED_NOW; } }, options.host);
  const runtime = new BasicScript.Runtime(options);
  const sources = typeof source === 'string' ? { 'Test.bas': source } : source;
  Object.keys(sources).forEach(function (name) { runtime.load(BasicScript.compile(sources[name], { name: name })); });
  return { runtime: runtime, printed: printed, made: made, log: log, classes: options.hostClasses };
}

const HOME = [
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
  '        Disk.Write "note.txt", txtNote.Text',
  '        Title = "Saved " & saves & " times"',
  '    End Sub',
  '',
  '    Sub Page_Load()',
  '        txtNote.SetFocus',
  '    End Sub',
  'End Page',
  ''
].join('\n');

/* ---- The example ------------------------------------------------------------------------ */

test('the example of the specification', async function () {
  const written = [];
  const t = host(HOME, { globals: { Disk: { Write: function (name, text) { written.push(name + ': ' + text); } } } });
  const instance = await t.runtime.create('Home', []);
  const page = t.runtime.hostObjectOf(instance);
  assert.equal(page.tree(), [
    'FormPage Home Title="Notes"',
    '  Panel pnlEditor Caption="Editor"',
    '    TextBox txtNote Label="Note" Rows=4',
    '    Button btnSave Caption="Save"'
  ].join('\n'));
  page.txtNote.Text = 'remember';
  await page.btnSave.emit('Click');
  await page.btnSave.emit('Click');
  await page.emit('Load');
  assert.deepEqual(written, ['note.txt: remember', 'note.txt: remember']);
  assert.equal(page.Title, 'Saved 2 times');
  assert.equal(page.txtNote.Focused, true);
  assert.equal(t.runtime.typeName(instance), 'Home');
});

/* ---- Syntax ------------------------------------------------------------------------------ */

test('Page and Control blocks are classes: fields, procedures, properties, events, Implements, visibility', async function () {
  const source = [
    'Interface ICounted',
    '  Function Total() As Long',
    'End Interface',
    'Public Page Counter',
    '  Implements ICounted',
    '  Title = "Counter"',
    '  Public Count As Long',
    '  Private step1 As Long',
    '  Const Start = 10',
    '  Public Event Changed(ByVal n As Long)',
    '  Private Sub Class_Initialize()',
    '    Count = Start : step1 = 2',
    '  End Sub',
    '  Public Sub Up()',
    '    Count = Count + step1',
    '    RaiseEvent Changed(Count)',
    '  End Sub',
    '  Public Property Get Twice() As Long',
    '    Twice = Count * 2',
    '  End Property',
    '  Public Function Total() As Long',
    '    Total = Me.Count',
    '  End Function',
    'End Page',
    'Private Control Gauge',
    '  Public Level As Long',
    'End Control',
    'Dim WithEvents c As Counter, i As ICounted, g As New Gauge',
    'Sub c_Changed(ByVal n As Long)',
    '  Debug.Print "changed to " & n',
    'End Sub',
    'Set c = New Counter',
    'c.Up',
    'Set i = c',
    'g.Level = 3',
    'Debug.Print c.Twice; i.Total(); c.Title; TypeName(c); TypeOf c Is ICounted; g.Level; TypeName(g); g.Type'
  ].join('\n');
  const t = host(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['changed to 12', '2412CounterCounterTrue3GaugeComposite']);
  assert.deepEqual(t.runtime.designerClasses(), [{ kind: 'Page', name: 'Counter', base: 'FormPage' }, { kind: 'Control', name: 'Gauge', base: 'Composite' }]);
  assert.deepEqual(t.runtime.classNames(), ['Counter']);
});

test('Page and Control are keywords only in the header line of a block at module level', async function () {
  /* As variables, as members, as a global, as procedures. */
  assert.deepEqual(await lines('Dim page, control\npage = 1 : control = 2\nDebug.Print page + control\nDim o As Object\nSet o = Book\nDebug.Print o.Page; Book.Control', { globals: { Book: { Page: 7, Control: 'c' } } }), ['3', '7c']);
  assert.deepEqual(await lines('Sub Page(x)\n  Debug.Print "page " & x\nEnd Sub\nFunction Control(x)\n  Control = x * 2\nEnd Function\nDim Home\nHome = 4\nPage Home\nPage Control(Home)'), ['page 4', 'page 8']);
  const shown = [];
  assert.deepEqual(await lines('Page.Home.Show\nx = Page.Count\nDebug.Print x', { globals: { Page: { Home: { Show: function () { shown.push('home'); } }, Count: 2 } } }), ['2']);
  assert.deepEqual(shown, ['home']);
  /* Inside a designer block the global stays reachable, and Page is a fine name for a child type. */
  const t = host('Page Home\n  Page inner\n    Caption = "a child of type Page"\n  End Page\n  Function Other()\n    Other = Page.Count\n  End Function\nEnd Page', { globals: { Page: { Count: 5 } } });
  const instance = await t.runtime.create('Home', []);
  assert.equal(await t.runtime.invoke(instance, 'Other', []), 5);
  assert.equal(t.runtime.hostObjectOf(instance).tree(), 'FormPage Home\n  Page inner Caption="a child of type Page"');
});

test('designer blocks: what the parser refuses', async function () {
  await refusedAll([
    ['Page Home\n  Title = "x"', 1, /Page without End Page/],
    ['Control Box\n  Sub S()\n  End Sub', 1, /Control without End Control/],
    ['Page Home\n  Button btnSave\n    Caption = "Save"\n  Sub btnSave_Click()\n  End Sub\nEnd Page', 2, /Button btnSave without End Button/],
    ['Page Home\n  Button btnSave\nEnd Page', 2, /Button btnSave without End Button/],
    ['Page Home\n  Button btnSave\n  End Buton\nEnd Page', 3, /Expected End Button but found End Buton/],
    ['Page Home\n  End Button\nEnd Page', 2, /End Button without Button/],
    ['Page Home\n  Debug.Print "hi"\nEnd Page', 2, /Expected a property line \(Name = value\), a child block \(Type name \.\.\. End Type\) or a declaration/],
    ['Page Home\n  Setup\nEnd Page', 2, /Expected a property line/],
    ['Page Home\n  If x Then y = 1\nEnd Page', 2, /Expected a property line/],
    ['Page Home\n  Font.Bold = True\nEnd Page', 2, /A property line assigns to one name: Name = value/],
    ['Page Home\n  Cell(1) = 2\nEnd Page', 2, /A property line assigns to one name: Name = value/],
    ['Page Home\n  Title =\nEnd Page', 2, /Expected an expression/],
    ['Page Home\n  Button b\n    Dim x\n  End Button\nEnd Page', 3, /Inside Button b only property lines \(Name = value\) and child blocks are allowed; found 'Dim'/],
    ['Page Home\n  Button b\n    Helper\n  End Button\nEnd Page', 3, /Inside Button b only property lines/],
    ['Page Home\n  Title = "x"\n  Inherits Other\nEnd Page', 3, /Inherits must be the first statement in the Page block/],
    ['Page Home Inherits Other\nEnd Page', 1, /Inherits goes on a line of its own, as the first statement of the Page block/],
    ['Sub S()\n  Page Home\n    Title = "x"\n  End Page\nEnd Sub', 2, /A Page block must be declared at module level, outside any procedure or block/],
    ['If x Then\n  Control Box\n  End Control\nEnd If', 2, /A Control block must be declared at module level/],
    ['Class C\n  Title = "x"\nEnd Class', 2, /Property lines \(Name = value\) are only allowed in Page and Control blocks/],
    ['Class C\n  Button btnSave\n    Caption = "Save"\n  End Button\n  Public n\nEnd Class', 2, /Child blocks are only allowed in Page and Control blocks/],
    ['Page Home\n  Class Inner\n  End Class\nEnd Page', 2, /Nested classes are not supported/],
    ['End Page', 1, /End Page without Page/]
  ]);
});

test('designer blocks: what linking refuses', async function () {
  const link = async function (source, options) { return host(source, options).runtime.run(); };
  const errors = async function (source, options) {
    const e = await rejection(link(source, options));
    assert.ok(e instanceof BasicScript.CompileError, String(e));
    return e.errors.map(function (x) { return x.line + ': ' + x.message; });
  };
  /* A block without Inherits in a runtime that names no base for it. */
  assert.deepEqual(await errors('x = 1\nPage Home\nEnd Page', { designers: {} }), ['2: A Page block needs a base class, and this host names none for Page blocks; add Inherits']);
  assert.deepEqual(await errors('Control Box\nEnd Control', { designers: { Page: 'FormPage' } }), ['1: A Control block needs a base class, and this host names none for Control blocks; add Inherits']);
  await refused('Page Home\nEnd Page', 1, /A Page block needs a base class/);
  assert.deepEqual(await errors('Page Home\nEnd Page', { designers: { Page: 'Nowhere' } }), ['1: Unknown class \'Nowhere\'']);
  assert.deepEqual(await errors('Page Home\n  Inherits Nowhere\nEnd Page'), ['2: Unknown class \'Nowhere\'']);
  /* Child names: unique in the block, ignoring case, and not a member the block declares. */
  assert.deepEqual(await errors('Page Home\n  Button btnGo\n  End Button\n  Panel p\n    Label BTNGO\n    End Label\n  End Panel\nEnd Page'), ['5: \'BTNGO\' is already the name of a child block in this Page block']);
  assert.deepEqual(await errors('Page Home\n  Button total\n  End Button\n  Public Total As Long\nEnd Page'), ['2: \'total\' is already declared in this Page block as a field']);
  assert.deepEqual(await errors('Control Box\n  Sub go()\n  End Sub\n  Button Go\n  End Button\nEnd Control'), ['4: \'Go\' is already declared in this Control block as a Sub']);
  /* A host class without addChild cannot take child blocks; nor can a class with no host base at all. */
  assert.deepEqual(await errors('Page Home\n  Inherits Bare\n  Title = "fine"\n  Button btnGo\n  End Button\nEnd Page'), ['4: The host class \'Bare\' cannot take child blocks']);
  assert.deepEqual(await errors('Class Plain\n  Public Title\nEnd Class\nPage Home\n  Inherits Plain\n  Title = "fine"\n  Button btnGo\n  End Button\nEnd Page'), ['7: Child blocks need a host base class; \'Home\' has none']);
  /* A property line is Me.Name = value: for a class with no host base the member must exist. */
  assert.deepEqual(await errors('Class Plain\n  Public Title\nEnd Class\nPage Home\n  Inherits Plain\n  Title = "fine"\n  Caption = "no such member"\nEnd Page'), ['7: The class \'Home\' has no member \'Caption\'']);
  /* BasicScript.compile alone knows neither the designers option nor the host classes. */
  BasicScript.compile('Page Home\n  Button b\n  End Button\nEnd Page\nControl Box\n  Inherits Elsewhere\n  Label l\n  End Label\nEnd Control');
});

/* ---- Creation ------------------------------------------------------------------------------ */

test('creation order: fields, host base object, designer content, Class_Initialize, Sub New, event binding', async function () {
  const source = [
    'Class Part',
    '  Public Sub New()',
    '    Note "field"',
    '  End Sub',
    'End Class',
    'Page Home',
    '  Title = Noted("property line of Home")',
    '  Panel pnl',
    '    Caption = Noted("property line of pnl")',
    '    Button btn',
    '    End Button',
    '  End Panel',
    '  Width = Noted("second property line of Home, parts is " & TypeName(parts))',
    '  Private parts As New Part',
    '  Private Function Noted(text)',
    '    Note text',
    '    Noted = text',
    '  End Function',
    '  Private Sub Class_Initialize()',
    '    Note "Class_Initialize, Title is " & Title',
    '  End Sub',
    '  Public Sub New()',
    '    Note "Sub New, pnl is " & pnl.Caption',
    '  End Sub',
    '  Private Sub Page_Load()',
    '  End Sub',
    '  Private Sub btn_Click()',
    '  End Sub',
    'End Page',
    'Dim h As New Home',
    'Note "created"'
  ].join('\n');
  const order = [];
  const t = host(source, { globals: { Note: function (text) { order.push(text); } } });
  const listen = Control.prototype[BasicScript.hostListen];
  const create = t.classes.FormPage.create;
  const add = t.classes.FormPage.addChild;
  function watch(control) {
    control[BasicScript.hostListen] = function (event, callback) {
      order.push('listen ' + control.Name + '.' + event);
      return listen.call(control, event, callback);
    };
    return control;
  }
  t.classes.FormPage.create = function (className, args) { order.push('create'); return watch(create(className, args)); };
  t.classes.FormPage.addChild = function (parent, typeName, name) { order.push('addChild ' + name); return watch(add(parent, typeName, name)); };
  await t.runtime.run();
  assert.deepEqual(order, [
    'field', 'create',
    'property line of Home', 'addChild pnl', 'property line of pnl', 'addChild btn', 'second property line of Home, parts is Part',
    'Class_Initialize, Title is property line of Home', 'Sub New, pnl is property line of pnl',
    'listen Home.Load', 'listen btn.Click', 'created'
  ]);
});

test('property lines reach host members, fields and properties of the class; Set assigns objects', async function () {
  const source = [
    'Page Settings',
    '  Title = "host member"',
    '  Count = "12"',
    '  Label = prefix & "!"',
    '  Set Helper = New Collection',
    '  Set Owner = Helper',
    '  Limit = Twice(Count) + Base1',
    '  Public Count As Long, Helper As Object',
    '  Private mLabel As String, prefix As String',
    '  Const Base1 = 1000',
    '  Private Sub Class_Initialize()',
    '    prefix = "set too late for the property line"',
    '  End Sub',
    '  Public Property Get Label() As String',
    '    Label = mLabel',
    '  End Property',
    '  Public Property Let Label(ByVal value As String)',
    '    mLabel = "[" & value & "]"',
    '  End Property',
    '  Private Function Twice(n)',
    '    Twice = n * 2',
    '  End Function',
    'End Page',
    'Dim s As New Settings',
    'Debug.Print s.Title; s.Count; s.Label; TypeName(s.Helper); s.Owner Is s.Helper; s.Limit'
  ].join('\n');
  const t = host(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['host member12[!]CollectionTrue1024']);
  assert.equal(t.made[0].Title, 'host member');
  assert.equal(t.made[0].Limit, 1024);
  assert.ok(t.made[0].Owner instanceof BasicScript.Collection);
});

test('child blocks nest; lines and blocks are applied in the order written, depth first', async function () {
  const source = 'Page Layout\n  Row top\n    Column left\n      Width = 4\n      Label a\n        Text = "a"\n      End Label\n    End Column\n    Column right\n      Label b\n      End Label\n      Width = 8\n    End Column\n    Gap = 2\n  End Row\n  Footer foot\n  End Footer\n  Title = "after the children"\nEnd Page';
  const t = host(source);
  const page = t.runtime.hostObjectOf(await t.runtime.create('Layout', []));
  assert.deepEqual(t.log, ['create FormPage for Layout', 'addChild Row top in Layout', 'addChild Column left in top', 'addChild Label a in left', 'addChild Column right in top', 'addChild Label b in right', 'addChild Footer foot in Layout']);
  assert.equal(page.tree(), [
    'FormPage Layout Title="after the children"',
    '  Row top Gap=2',
    '    Column left Width=4',
    '      Label a Text="a"',
    '    Column right Width=8',
    '      Label b',
    '  Footer foot'
  ].join('\n'));
});

test('addChild and create may return promises', async function () {
  const t = host('Page Slow\n  Panel p\n    Button b\n      Caption = "late"\n    End Button\n  End Panel\n  Title = "done"\nEnd Page\nDebug.Print "before"\nDim s As New Slow\nDebug.Print "after " & s.Title & " " & s.b.Caption');
  const add = t.classes.FormPage.addChild;
  const create = t.classes.FormPage.create;
  t.classes.FormPage.create = function (className, args) { return new Promise(function (resolve) { setTimeout(function () { resolve(create(className, args)); }, 3); }); };
  t.classes.FormPage.addChild = function (parent, typeName, name) { return new Promise(function (resolve) { setTimeout(function () { resolve(add(parent, typeName, name)); }, 3); }); };
  await t.runtime.run();
  assert.deepEqual(t.printed, ['before', 'after done late']);
});

test('an error in designer content is the error of the creating statement, placed at the line that failed', async function () {
  const source = 'Page Broken\n  Title = "ok"\n  Button b\n    Locked = True\n  End Button\nEnd Page\nSub Make()\n  Dim p As Broken\n  Set p = New Broken\nEnd Sub\nOn Error Resume Next\nMake\nDebug.Print Err.Number; Err.Line\nOn Error GoTo 0\nMake';
  const t = host(source);
  const e = await rejection(t.runtime.run());
  assert.deepEqual(t.printed, ['4384']);
  assert.deepEqual([e.number, e.line], [438, 4]);
  assert.deepEqual(e.basicStack.map(function (f) { return f.procedure + ':' + f.line; }), ['Broken.(designer):4', 'Make:9', '(module):15']);
  /* The host refusing a child, or making none. */
  const refuse = host('Page P\n  Title = "x"\n  Gadget g\n  End Gadget\nEnd Page\nDim p As New P');
  refuse.classes.FormPage.addChild = function (parent, typeName) { throw new Error('no control type ' + typeName); };
  const e2 = await rejection(refuse.runtime.run());
  assert.deepEqual([e2.number, e2.message, e2.line], [440, 'no control type Gadget', 3]);
  const none = host('Page P\n  Gadget g\n    Size = 1\n  End Gadget\nEnd Page\nDim p As New P');
  none.classes.FormPage.addChild = function () { return undefined; };
  const e3 = await rejection(none.runtime.run());
  assert.deepEqual([e3.number, e3.line], [429, 2]);
  assert.match(e3.message, /the host made no Gadget 'g'/);
});

/* ---- Names ---------------------------------------------------------------------------------- */

test('a child block declares its name for the class: bare names work under Option Explicit', async function () {
  const source = 'Option Explicit\nPage Form1\n  Panel pnl\n    TextBox txtName\n    End TextBox\n  End Panel\n  Public Function Read() As String\n    txtName.Text = "typed"\n    pnl.Caption = "panel"\n    Read = txtName.Text & "/" & Me.txtName.Text & "/" & pnl.Caption\n  End Function\nEnd Page\nDim f As New Form1\nDebug.Print f.Read(); f.txtName.Text';
  const t = host(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['typed/typed/paneltyped']);
  /* Other names of the host object need the members list under Option Explicit; Me.anything is always late bound. */
  const strict = 'Option Explicit\nPage Form1\n  Sub Rename()\n    Title = "bare"\n    Me.Caption = "through Me"\n  End Sub\nEnd Page';
  const e = await rejection(host(strict).runtime.run());
  assert.deepEqual(e.errors.map(function (x) { return x.line + ': ' + x.message; }), ['4: Variable not defined: Title']);
  const listed = host(strict + '\nDim f As New Form1\nf.Rename\nDebug.Print f.Title; f.Caption');
  listed.classes.FormPage.members = ['Title', 'Show', 'Close'];
  await listed.runtime.run();
  assert.deepEqual(listed.printed, ['barethrough Me']);
});

test('bare names resolve in the order: locals, the class, child blocks, host members, the module', async function () {
  const source = [
    'Dim Title, txt, Free1',
    'Title = "module Title" : txt = "module txt" : Free1 = "module Free1"',
    'Page Form1',
    '  TextBox txt',
    '  End TextBox',
    '  Public Function Report(ByVal own)',
    '    Dim local1',
    '    local1 = "local"',
    '    Title = "host Title"',
    '    txt.Text = "child"',
    '    Report = local1 & "," & own & "," & Title & "," & txt.Text & "," & Free1',
    '  End Function',
    'End Page',
    'Dim f As New Form1',
    'Debug.Print f.Report("param")',
    'Debug.Print Title; ","; txt'
  ].join('\n');
  const t = host(source);
  t.classes.FormPage.members = ['Title'];
  await t.runtime.run();
  assert.deepEqual(t.printed, ['local,param,host Title,child,module Free1', 'module Title,module txt']);
});

/* ---- Inheritance ------------------------------------------------------------------------------ */

test('inheritance between designer classes: the content of the base comes first, and its child names are known', async function () {
  const source = [
    'Option Explicit',
    'Page BasePage',
    '  Title = "base"',
    '  Panel header',
    '    Label lblTitle',
    '      Text = "from the base"',
    '    End Label',
    '  End Panel',
    '  Public Overridable Function Describe() As String',
    '    Describe = "base with " & lblTitle.Text',
    '  End Function',
    '  Private Sub lblTitle_Click()',
    '    Debug.Print "title clicked on " & Me.Name',
    '  End Sub',
    'End Page',
    'Page Orders',
    '  Inherits BasePage',
    '  Title = "orders"',
    '  Grid grdOrders',
    '    Rows = 3',
    '  End Grid',
    '  Public Overrides Function Describe() As String',
    '    lblTitle.Text = "changed by Orders"',
    '    Describe = MyBase.Describe() & " and " & grdOrders.Rows & " rows"',
    '  End Function',
    '  Private Sub grdOrders_Click()',
    '    Debug.Print "grid clicked"',
    '  End Sub',
    'End Page',
    'Class Special',
    '  Inherits Orders',
    'End Class',
    'Dim o As New Orders, b As BasePage, s As New Special',
    'Set b = o',
    'Debug.Print b.Describe(); " / "; o.Title; " / "; TypeOf o Is BasePage; TypeName(s); s.grdOrders.Rows'
  ].join('\n');
  const t = host(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['base with changed by Orders and 3 rows / orders / TrueSpecial3']);
  assert.equal(t.made[0].tree(), ['FormPage Orders Title="orders"', '  Panel header', '    Label lblTitle Text="changed by Orders"', '  Grid grdOrders Rows=3'].join('\n'));
  assert.deepEqual(t.log.slice(0, 4), ['create FormPage for Orders', 'addChild Panel header in Orders', 'addChild Label lblTitle in header', 'addChild Grid grdOrders in Orders']);
  await t.made[0].lblTitle.emit('Click');
  await t.made[0].grdOrders.emit('Click');
  assert.deepEqual(t.printed.slice(1), ['title clicked on Orders', 'grid clicked']);
  assert.deepEqual(t.runtime.designerClasses(), [{ kind: 'Page', name: 'BasePage', base: 'FormPage' }, { kind: 'Page', name: 'Orders', base: 'BasePage' }]);
});

test('a designer block may inherit from a script class on a host class, or from a host class by name', async function () {
  const source = 'Class Themed\n  Inherits FormPage\n  Public Sub New()\n    Me.Theme = "dark"\n  End Sub\nEnd Class\nPage Home\n  Inherits Themed\n  Title = "home"\n  Button b\n  End Button\nEnd Page\nControl Box\n  Inherits FormPage\n  Label l\n  End Label\nEnd Control\nDim h As New Home, x As New Box\nDebug.Print h.Theme; h.Title; TypeOf h Is Themed; x.Type; x.l.Type';
  const t = host(source);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['darkhomeTrueFormPageLabel']);
  assert.deepEqual(t.runtime.designerClasses(), [{ kind: 'Page', name: 'Home', base: 'Themed' }, { kind: 'Control', name: 'Box', base: 'FormPage' }]);
});

/* ---- Events ------------------------------------------------------------------------------------ */

test('handlers are bound to the children and to the host base object; rebind after the children change', async function () {
  const source = 'Page Home\n  Button btnGo\n  End Button\n  Public log\n  Private Sub btnGo_Click()\n    log = log & "go "\n  End Sub\n  Private Sub btnLater_Click()\n    log = log & "later "\n  End Sub\n  Private Sub Page_Load()\n    log = log & "load "\n  End Sub\nEnd Page';
  const t = host(source);
  const instance = await t.runtime.create('Home', []);
  const page = t.runtime.hostObjectOf(instance);
  await page.btnGo.emit('Click');
  await page.emit('Load');
  assert.equal(t.runtime.peek(instance, 'log'), 'go load ');
  /* The host adds a control later (an HTML fragment arriving, say). */
  const later = page.Add('Button', 'btnLater');
  await later.emit('Click');
  assert.equal(t.runtime.peek(instance, 'log'), 'go load ');
  t.runtime.rebind(instance);
  assert.deepEqual([page.btnGo.count('Click'), later.count('Click'), page.count('Load')], [1, 1, 1]);
  await later.emit('Click');
  await page.btnGo.emit('Click');
  assert.equal(t.runtime.peek(instance, 'log'), 'go load later go ');
});

test('a member that is a script object: its script events first, then the events of the host object behind it', async function () {
  const source = [
    'Control Counter',
    '    Button btnUp',
    '    End Button',
    '    Private mValue As Long',
    '    Public Event Changed(ByVal newValue As Long)',
    '    Public Event Asking(ByRef allow As Boolean)',
    '    Public Property Get Value() As Long',
    '        Value = mValue',
    '    End Property',
    '    Private Sub btnUp_Click()',
    '        Dim allow As Boolean',
    '        allow = True',
    '        RaiseEvent Asking(allow)',
    '        If Not allow Then Exit Sub',
    '        mValue = mValue + 1',
    '        Debug.Print Me.Name & " raises Changed"',
    '        RaiseEvent Changed(mValue)',
    '        Debug.Print Me.Name & " has raised it"',
    '    End Sub',
    'End Control',
    'Page Home',
    '    Counter cntA',
    '    End Counter',
    '    Panel pnl',
    '        Counter cntB',
    '        End Counter',
    '    End Panel',
    '    Public log',
    '    Private Sub cntA_Changed(ByVal newValue As Long)',
    '        Debug.Print "the page hears A = " & newValue',
    '        log = log & "A=" & newValue & " "',
    '        If newValue = 3 Then Err.Raise 700, "Home", "three is too many"',
    '    End Sub',
    '    Private Sub cntB_Changed(ByVal newValue As Long)',
    '        log = log & "B=" & newValue & " "',
    '    End Sub',
    '    Private Sub cntB_Asking(ByRef allow As Boolean)',
    '        If cntB.Value >= 1 Then allow = False',
    '    End Sub',
    '    Private Sub cntA_Click()',
    '        log = log & "A clicked "',
    '    End Sub',
    '    Private Sub cntB_Hover()',
    '    End Sub',
    'End Page',
    'Public WithEvents watched As Counter',
    'Public heard',
    'Sub watched_Changed(ByVal newValue As Long)',
    '    heard = heard & "changed " & newValue & " "',
    'End Sub',
    'Sub watched_Click()',
    '    heard = heard & "click "',
    'End Sub'
  ].join('\n');
  const t = host(source);
  const add = t.classes.FormPage.addChild;
  /* As the kernel does: a child of a type that a Control block defines is adopted, and addChild answers when that is done. */
  const backed = function (parent, typeName, name) {
    const child = add(parent, typeName, name);
    if (typeName !== 'Counter') return child;
    child._known = ['Click'];
    child._top = child;   // a control type defined by a Control block is a naming scope of its own
    return t.runtime.adopt('Counter', child).then(function () { return child; });
  };
  t.classes.FormPage.addChild = backed;
  t.classes.Composite.addChild = backed;
  await t.runtime.run();
  const page = t.runtime.hostObjectOf(await t.runtime.create('Home', []));
  assert.equal(t.runtime.typeName(page.cntA), 'Counter');

  /* The page's handler runs synchronously inside the control's RaiseEvent. */
  await page.cntA.btnUp.emit('Click');
  assert.deepEqual(t.printed, ['cntA raises Changed', 'the page hears A = 1', 'cntA has raised it']);
  /* Two children of the same type have their own handlers; a ByRef result goes back to the control. */
  await page.cntB.btnUp.emit('Click');
  await page.cntB.btnUp.emit('Click');
  await page.cntA.btnUp.emit('Click');
  assert.equal(t.runtime.peek(page, 'log'), 'A=1 B=1 A=2 ');
  assert.equal(await t.runtime.get(page.cntB, 'Value'), 1);
  /* A host event of the composite itself still reaches the page. */
  await page.cntA.emit('Click');
  assert.equal(t.runtime.peek(page, 'log'), 'A=1 B=1 A=2 A clicked ');
  /* Neither a script event nor a host event: an ordinary procedure, with a warning; the others give none. */
  assert.deepEqual(t.runtime.warnings.map(function (w) { return w.line + ': ' + w.message; }), ['43: \'cntB_Hover\' looks like an event handler, but \'cntB\' has no event \'Hover\'; it is an ordinary procedure']);
  /* An error in the page's handler propagates to the code that raised the event. */
  const e = await rejection(page.cntA.btnUp.emit('Click'));
  assert.deepEqual([e.number, e.message, e.line], [700, 'three is too many', 32]);
  assert.deepEqual(e.basicStack.map(function (f) { return f.procedure; }), ['Home.cntA_Changed', 'Counter.btnUp_Click']);
  assert.equal(t.printed[t.printed.length - 1], 'the page hears A = 3');

  /* rebind makes the subscriptions afresh, not twice; a replaced child is heard and the old one is not. */
  t.runtime.rebind(page);
  t.runtime.rebind(page);
  const oldA = page.cntA;
  await oldA.btnUp.emit('Click');
  assert.equal(t.runtime.peek(page, 'log'), 'A=1 B=1 A=2 A clicked A=3 A=4 ');
  assert.equal(oldA.count('Click'), 1);
  const newA = await backed(page, 'Counter', 'cntA');
  t.runtime.rebind(page);
  await oldA.btnUp.emit('Click');
  await newA.btnUp.emit('Click');
  await newA.emit('Click');
  assert.equal(t.runtime.peek(page, 'log'), 'A=1 B=1 A=2 A clicked A=3 A=4 A=1 A clicked ');
  assert.equal(oldA.count('Click'), 0);

  /* A WithEvents variable holding such an object: script events and host events alike, and no warning. */
  await t.runtime.setVariable('watched', newA);
  await newA.btnUp.emit('Click');
  await newA.emit('Click');
  assert.equal(t.runtime.peekVariable('heard'), 'changed 2 click ');
  assert.equal(t.runtime.peek(page, 'log'), 'A=1 B=1 A=2 A clicked A=3 A=4 A=1 A clicked A=2 A clicked ', 'the page still hears it too');
  await t.runtime.setVariable('watched', null);
  await page.cntB.btnUp.emit('Click');
  await newA.emit('Click');
  assert.equal(t.runtime.peekVariable('heard'), 'changed 2 click ');
  assert.equal(t.runtime.warnings.length, 1);
});

test('a handler for a script event of a member must take as many parameters as the event: error 450 when it is raised', async function () {
  const source = 'Control Counter\n  Public Event Changed(ByVal n As Long)\n  Public Sub Bump()\n    RaiseEvent Changed(1)\n  End Sub\nEnd Control\nPage Home\n  Counter cnt\n  End Counter\n  Private Sub cnt_Changed()\n  End Sub\nEnd Page';
  const t = host(source);
  const add = t.classes.FormPage.addChild;
  t.classes.FormPage.addChild = function (parent, typeName, name) {
    const child = add(parent, typeName, name);
    return t.runtime.adopt('Counter', child).then(function () { return child; });
  };
  const page = t.runtime.hostObjectOf(await t.runtime.create('Home', []));
  const e = await rejection(t.runtime.invoke(page.cnt, 'Bump', []));
  assert.deepEqual([e.number, e.line], [450, 4]);
});

/* ---- adopt ---------------------------------------------------------------------------------------- */

test('adopt: the instance takes a host object that exists already; everything else is as for create', async function () {
  const source = 'Control AddressBox\n  TextBox txtStreet\n    Label = "Street"\n  End TextBox\n  Public City As String\n  Public Sub New(Optional ByVal city = "nowhere")\n    Me.City = city\n    Caption = "Address in " & city\n  End Sub\n  Private Sub txtStreet_Change()\n    City = City & "*"\n  End Sub\n  Private Sub Control_Resize()\n    City = City & "~"\n  End Sub\nEnd Control';
  const t = host(source);
  const existing = new Control('Composite', 'addrHome');
  const instance = await t.runtime.adopt('AddressBox', existing, ['Paris']);
  assert.ok(instance instanceof BasicScript.Instance);
  assert.equal(t.runtime.hostObjectOf(instance), existing);
  assert.equal(t.runtime.scriptObjectOf(existing), instance);
  assert.deepEqual(t.log, ['addChild TextBox txtStreet in addrHome'], 'the host class is not asked to create anything');
  assert.equal(existing.tree(), 'Composite addrHome Caption="Address in Paris"\n  TextBox txtStreet Label="Street"');
  await existing.txtStreet.emit('Change');
  await existing.emit('Resize');
  assert.equal(t.runtime.peek(existing, 'City'), 'Paris*~');
  /* Without arguments; and what is refused. */
  const second = await t.runtime.adopt('addressbox', new Control('Composite', 'second'));
  assert.equal(t.runtime.peek(second, 'City'), 'nowhere');
  assert.equal((await rejection(t.runtime.adopt('AddressBox', existing))).number, 429);
  assert.equal((await rejection(t.runtime.adopt('AddressBox', null))).number, 429);
  assert.equal((await rejection(t.runtime.adopt('Nope', new Control('Composite', 'x')))).number, 438);
  assert.equal((await rejection(t.runtime.adopt('AddressBox', new Control('Composite', 'x'), [1, 2]))).number, 450);
  const plain = host('Class Plain\nEnd Class');
  const e = await rejection(plain.runtime.adopt('Plain', new Control('Composite', 'x')));
  assert.deepEqual([e.number, e.message], [429, 'Object cannot be created: \'Plain\' is not built on a host class, so it cannot adopt a host object']);
});

test('a child that the host backs with a script class of its own comes into the script as that instance', async function () {
  const source = 'Control Stepper\n  Public Value As Long\n  Public Property Let Start(ByVal v As Long)\n    Value = v * 10\n  End Property\nEnd Control\nPage Home\n  Stepper stp\n    Start = 4\n    Caption = "host member of the child"\n  End Stepper\n  Public Function Read()\n    Read = stp.Value & " " & TypeName(stp) & " " & stp.Caption\n  End Function\nEnd Page';
  const t = host(source);
  const add = t.classes.FormPage.addChild;
  t.classes.FormPage.addChild = function (parent, typeName, name) {
    const child = add(parent, typeName, name);
    /* The kernel does this for a control type that a Control block defines. */
    return typeName === 'Stepper' ? t.runtime.adopt('Stepper', child).then(function () { return child; }) : child;
  };
  const home = await t.runtime.create('Home', []);
  assert.equal(await t.runtime.invoke(home, 'Read', []), '40 Stepper host member of the child');
});

/* ---- peek, poke, fieldNames ------------------------------------------------------------------------ */

test('fieldNames, peek and poke: synchronous access to public fields, with the conversions of their types', async function () {
  const source = 'Class Base1\n  Public Id As Long\n  Private hidden As Long\n  Protected guarded As Long\nEnd Class\nPage About\n  Inherits Wrapped\n  Public Disk As String, UserName As String\n  Public Visits As Integer, Tags(), Partner As About, Anything\n  Public Const Version = 3\n  Private secret As String\n  Public Property Get Shown()\n    Shown = UserName\n  End Property\nEnd Page\nClass Wrapped\n  Inherits FormPage\n  Public Theme As String\nEnd Class';
  const t = host(source);
  const rt = t.runtime;
  const instance = await rt.create('About', []);
  const page = rt.hostObjectOf(instance);
  assert.deepEqual(rt.fieldNames(instance), ['Theme', 'Disk', 'UserName', 'Visits', 'Tags', 'Partner', 'Anything']);
  assert.deepEqual(rt.fieldNames(page), rt.fieldNames(instance));
  assert.deepEqual([rt.peek(instance, 'Disk'), rt.peek(instance, 'visits'), rt.peek(page, 'Partner'), rt.peek(instance, 'Anything'), rt.peek(instance, 'Tags')], ['', 0, null, undefined, []]);
  rt.poke(instance, 'Disk', 42);
  rt.poke(page, 'VISITS', '7.6');
  rt.poke(instance, 'Tags', ['a', 'b']);
  rt.poke(instance, 'Partner', page);
  rt.poke(instance, 'Anything', new Date(2026, 0, 2));
  assert.deepEqual([rt.peek(instance, 'Disk'), rt.peek(instance, 'Visits'), rt.peek(instance, 'Tags'), rt.peek(instance, 'Partner') === page, rt.peek(instance, 'Anything').getTime()], ['42', 8, ['a', 'b'], true, new Date(2026, 0, 2).getTime()]);
  rt.poke(instance, 'Partner', null);
  rt.poke(instance, 'Anything', null);
  assert.deepEqual([rt.peek(instance, 'Partner'), rt.peek(instance, 'Anything')], [null, null]);
  /* The script sees what was poked, at once. */
  assert.equal(await rt.get(instance, 'Visits'), 8);
  /* Errors are thrown, as RuntimeErrors. */
  const thrown = function (fn) {
    try { fn(); } catch (e) { assert.ok(e instanceof BasicScript.RuntimeError, String(e)); return e.number; }
    return 'nothing thrown';
  };
  assert.equal(thrown(function () { rt.peek(instance, 'secret'); }), 438);
  assert.equal(thrown(function () { rt.poke(instance, 'secret', 'x'); }), 438);
  assert.equal(thrown(function () { rt.peek(instance, 'Nope'); }), 438);
  assert.equal(thrown(function () { rt.peek(instance, 'Shown'); }), 438);
  assert.equal(thrown(function () { rt.peek(instance, 'Version'); }), 438);
  assert.equal(thrown(function () { rt.peek(instance, 'Title'); }), 438);
  assert.equal(thrown(function () { rt.poke(instance, 'Visits', 'many'); }), 13);
  assert.equal(thrown(function () { rt.poke(instance, 'Visits', 99999); }), 6);
  assert.equal(thrown(function () { rt.poke(instance, 'Partner', {}); }), 13);
  assert.equal(thrown(function () { rt.poke(instance, 'Disk', page); }), 13);
  assert.equal(thrown(function () { rt.poke(instance, 'Tags', 5); }), 13);
  assert.equal(thrown(function () { rt.peek({}, 'x'); }), 438);
  assert.equal(thrown(function () { rt.fieldNames(null); }), 91);
  assert.equal(rt.peek(instance, 'Visits'), 8, 'a refused value leaves the field as it was');
  /* A class without a host base works the same. */
  const b = await rt.create('Base1', []);
  assert.deepEqual(rt.fieldNames(b), ['Id']);
  rt.poke(b, 'Id', 5);
  assert.equal(rt.peek(b, 'Id'), 5);
});

test('poke on a WithEvents field attaches its handlers; peekVariable and pokeVariable do the same for module variables', async function () {
  const source = 'Class Bell\n  Public Event Rang()\n  Public Sub Ring()\n    RaiseEvent Rang\n  End Sub\nEnd Class\nClass Ear\n  Public WithEvents Source As Bell\n  Public Heard As Long\n  Private Sub Source_Rang()\n    Heard = Heard + 1\n  End Sub\nEnd Class\nPublic Total As Long, Names()';
  const t = host(source);
  const rt = t.runtime;
  await rt.run();
  const bell = await rt.create('Bell', []);
  const ear = await rt.create('Ear', []);
  rt.poke(ear, 'Source', bell);
  await rt.invoke(bell, 'Ring', []);
  rt.poke(ear, 'Source', null);
  await rt.invoke(bell, 'Ring', []);
  assert.equal(rt.peek(ear, 'Heard'), 1);
  rt.pokeVariable('Total', '41');
  rt.pokeVariable('names', ['x']);
  assert.deepEqual([rt.peekVariable('TOTAL'), rt.peekVariable('Names')], [41, ['x']]);
  assert.throws(function () { rt.peekVariable('Nope'); }, function (e) { return e instanceof BasicScript.RuntimeError && e.number === 438; });
  assert.throws(function () { rt.pokeVariable('Total', 'x'); }, function (e) { return e.number === 13; });
});

/* ---- activity, link, designerClasses ----------------------------------------------------------------- */

test('host.activity is called each time a thread finishes, fails, or suspends on a promise', async function () {
  let count = 0;
  let release;
  const gate = new Promise(function (resolve) { release = resolve; });
  const source = 'Public n\nFunction Quick()\n  n = n + 1\nEnd Function\nFunction Waits()\n  n = Gate.Value\n  n = n + 1\nEnd Function\nFunction Fails()\n  Error 5\nEnd Function\nFunction Spins()\n  Dim i\n  For i = 1 To 200000\n  Next\nEnd Function';
  const t = host(source, { sliceMs: 1, globals: { Gate: { get Value() { return gate; } } }, host: { activity: function () { count++; if (count === 2) throw new Error('a failing activity function is ignored'); } } });
  await t.runtime.run();
  assert.equal(count, 1, 'the module-level code finished');
  await t.runtime.call('Quick', []);
  assert.equal(count, 2);
  const waiting = t.runtime.call('Waits', []);
  assert.equal(count, 3, 'suspended on the promise');
  release(10);
  await waiting;
  assert.equal(count, 4);
  await rejection(t.runtime.call('Fails', []));
  assert.equal(count, 5);
  await t.runtime.call('Spins', []);
  assert.equal(count, 6, 'time slices are not activity');
  assert.equal(t.runtime.peekVariable('n'), 11);
});

test('link resolves or throws without running anything, so that designerClasses can be read before run', async function () {
  const t = host({ 'A.bas': 'Debug.Print "A runs"\nPage One\nEnd Page\nClass NotADesigner\nEnd Class', 'B.bas': 'Control Two\n  Inherits FormPage\nEnd Control\nPrivate Page Three\nEnd Page' });
  assert.deepEqual(t.runtime.designerClasses(), [], 'nothing is linked yet');
  assert.equal(t.runtime.link(), undefined);
  assert.deepEqual(t.runtime.designerClasses(), [{ kind: 'Page', name: 'One', base: 'FormPage' }, { kind: 'Control', name: 'Two', base: 'FormPage' }, { kind: 'Page', name: 'Three', base: 'FormPage' }]);
  assert.deepEqual(t.printed, []);
  await t.runtime.run();
  assert.deepEqual(t.printed, ['A runs']);
  const bad = host('Page One\n  Inherits Nowhere\nEnd Page');
  assert.throws(function () { bad.runtime.link(); }, BasicScript.CompileError);
  assert.deepEqual(bad.runtime.designerClasses(), []);
});

test('the designers option ignores case, and a block may name its base itself', async function () {
  const t = host('Page One\nEnd Page\nControl Two\nEnd Control\nDim a As New One, b As New Two\nDebug.Print a.Type; b.Type', { designers: { page: 'formpage', CONTROL: 'Composite' } });
  await t.runtime.run();
  assert.deepEqual(t.printed, ['FormPageComposite']);
});
