'use strict';

/*
 * The form designer without its screen: what lang/design.js reads of a Page or Control block, and what
 * it changes in a text for each thing its user does. The designer on screen is in designer.test.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLanguageService } = require('./helpers.js');

const B = loadLanguageService();

const DESK = `Option Explicit

' The desk.
Page Desk
    Title = "Desk"                  ' shown at the top
    Tag = "a" & Len("bc")

    ' ---- the list ----

    ' Saves the note.
    ' At once.
    Button btnSave
        Caption = "Save"
        Style = "danger"
    End Button

    Layout layMain
        Columns = "200, *"
        TextBox txtNote
            Cell = "A1:B1"
            Width = -5
        End TextBox
        Panel pnlSide
        End Panel
    End Layout

    Private mCount As Long

    Private Sub btnSave_Click()
        Dim btnSave2
        btnSave.Caption = "btnSave" ' btnSave
        Me.btnSave.Enabled = txtNote.Text <> ""
        btnSave_Click
    End Sub

    Private Sub txtNote_Change()
        Dim btnSave As Long
        btnSave = 1
    End Sub
End Page
`;

async function setup(texts) {
  const project = new B.Project(B.forms.create().known());
  const files = Object.assign({ 'Desk.bas': DESK }, texts);
  Object.keys(files).forEach(function (name) { project.set(name, files[name]); });
  return {
    project: project, design: B.design,
    /** Does something to Desk and returns the lines that went and came, with their numbers; text and names have the result. */
    act: function (action) {
      const before = project.text('Desk.bas');
      const result = B.design[action].apply(null, [project, 'Desk.bas', 'Desk'].concat(Array.prototype.slice.call(arguments, 1)));
      this.text = B.design.applied(before, result.steps);
      this.names = result.names;
      return difference(before, this.text);
    },
    refuses: function (message) {
      const self = this;
      const args = Array.prototype.slice.call(arguments, 1);
      assert.throws(function () { self.act.apply(self, args); }, function (error) {
        assert.equal(error.name, 'Refused', error.stack);
        assert.match(error.message, message);
        return true;
      });
    }
  };
}

/** The lines two texts do not share, by their longest common part: "-12 text" went, "+12 text" came. */
function difference(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  const common = Array.from({ length: a.length + 1 }, function () { return new Array(b.length + 1).fill(0); });
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  const lines = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) {
      lines.push('-' + (i + 1) + ' ' + a[i]);
      i++;
    } else {
      lines.push('+' + (j + 1) + ' ' + b[j]);
      j++;
    }
  }
  return lines;
}

function came(lines) {
  return lines.filter(function (line) { return line[0] === '+'; });
}

/* ---- reading ---- */

test('a form is read: its controls in order, plain values, and what has to be worked out', async function () {
  const s = await setup();
  assert.deepEqual(s.design.forms(s.project, 'Desk.bas'), [{ name: 'Desk', kind: 'Page', line: 4, lastLine: 40 }]);
  const form = s.design.read(s.project, 'Desk.bas', 'desk');
  assert.deepEqual([form.name, form.kind, form.base, form.problem], ['Desk', 'Page', 'FormPage', null]);
  assert.deepEqual(form.root.properties.map(function (p) { return [p.name, p.isFixed, p.value, p.text]; }), [['Title', true, 'Desk', '"Desk"'], ['Tag', false, undefined, '"a" & Len("bc")']]);
  assert.deepEqual(form.root.controls.map(function (c) { return c.type + ' ' + c.name; }), ['Button btnSave', 'Layout layMain']);
  assert.equal(form.controls.get('txtnote').parent.name, 'layMain');
  assert.equal(form.controls.get('txtnote').node.properties[1].value, -5);
  assert.equal(s.design.read(s.project, 'Desk.bas', 'Nowhere'), null);
});

test('values are written as a program has them, and read back the same', async function () {
  const s = await setup();
  const values = [['say "x"', '"say ""x"""'], ['a\nb', '"a" & vbLf & "b"'], ['\n', 'vbLf'], ['', '""'], [true, 'True'], [-1.5, '-1.5'], [['a', 'b'], 'Array("a", "b")'], [[], 'Array()']];
  values.forEach(function (pair) {
    assert.equal(s.design.written(pair[0]), pair[1]);
    s.project.set('V.bas', 'Page V\n    Tag = ' + pair[1] + '\nEnd Page\n');
    const property = s.design.read(s.project, 'V.bas', 'V').root.properties[0];
    assert.deepEqual([property.isFixed, property.value], [true, pair[0]]);
  });
});

test('a block that cannot be read says why; a mistake in a procedure does not matter', async function () {
  const s = await setup();
  const problem = function (text) {
    s.project.set('P.bas', text);
    const found = s.design.read(s.project, 'P.bas', 'P').problem;
    return found && found.line;
  };
  assert.equal(problem('Page P\n    Button btnA\nEnd Page\n'), 2);
  assert.equal(problem('Page P\n    Title = = 1\nEnd Page\n'), 2);
  assert.equal(problem('Page P\n'), 1);
  assert.equal(problem('Page P\n    Sub X()\n        y = = 1\n    End Sub\nEnd Page\n'), null);
  assert.equal(problem('Page P\n    Inherits Nowhere\nEnd Page\n'), 1);
  s.project.set('Desk.bas', DESK.replace('End Button', 'End Buton'));
  s.refuses(/^Line \d+: /, 'remove', ['txtNote']);
});

test('a form has what it takes over from another, and only its own can be changed', async function () {
  const s = await setup({
    'Base.bas': 'Page BaseDesk\n    Label lblTop\n    End Label\nEnd Page\n',
    'Heir.bas': 'Page Heir\n    Inherits BaseDesk\n    Button btnOwn\n    End Button\nEnd Page\n'
  });
  const form = s.design.read(s.project, 'Heir.bas', 'Heir');
  assert.deepEqual(form.levels.map(function (l) { return l.name + ' ' + l.isOwn; }), ['BaseDesk false', 'Heir true']);
  assert.equal(form.controls.get('lbltop').node.file, 'Base.bas');
  assert.throws(function () { s.design.remove(s.project, 'Heir.bas', 'Heir', ['lblTop']); }, /not declared in Heir itself/);
  assert.deepEqual(s.design.forms(s.project, 'Base.bas').map(function (f) { return f.name; }), ['BaseDesk']);
});

/* ---- changing ---- */

test('a property: its line changes, is added behind the others, or goes; a comment on the line stays', async function () {
  const s = await setup();
  assert.deepEqual(s.act('setProperty', ['Desk'], 'title', 'My desk'), ['-5     Title = "Desk"                  \' shown at the top', '+5     Title = "My desk"                  \' shown at the top']);
  assert.deepEqual(s.act('setProperty', ['btnSave'], 'enabled', false), ['+15         Enabled = False']);
  assert.deepEqual(s.act('setProperty', ['pnlSide'], 'Caption', 'Side'), ['+24             Caption = "Side"']);
  assert.deepEqual(s.act('setProperty', ['btnSave'], 'Style', undefined), ['-14         Style = "danger"']);
  assert.deepEqual(s.act('setProperty', ['btnSave'], 'Style', 'primary'), ['-14         Style = "danger"'], 'the usual value needs no line');
  assert.deepEqual(s.act('setProperty', ['btnSave'], 'Enabled', true), []);
  assert.deepEqual(s.act('setProperty', ['btnSave', 'txtNote'], 'ToolTip', 'x'), ['+15         ToolTip = "x"', '+23             ToolTip = "x"']);
});

test('a property of a control of a script keeps its line, since its usual value is not known', async function () {
  const s = await setup({ 'Own.bas': 'Control Own\n    Public Size As Long\nEnd Control\n', 'Use.bas': 'Page Use\n    Own own1\n    End Own\nEnd Page\n' });
  const result = s.design.setProperty(s.project, 'Use.bas', 'Use', ['own1'], 'Enabled', true);
  assert.equal(s.design.applied(s.project.text('Use.bas'), result.steps), 'Page Use\n    Own own1\n        Enabled = True\n    End Own\nEnd Page\n');
});

test('a new control: its name, its cell, and where its lines go', async function () {
  const s = await setup();
  assert.deepEqual(s.act('add', { type: 'button', parent: 'layMain', before: 'pnlSide', cell: 'A2' }), ['+23         Button btn1', '+24             Cell = "A2"', '+25             Caption = "btn1"', '+26         End Button']);
  assert.deepEqual(s.names, ['btn1']);
  assert.deepEqual(s.act('add', { type: 'TextBox', parent: 'pnlSide', before: '' }), ['+24             TextBox txt1', '+25             End TextBox']);
  assert.deepEqual(s.act('add', { type: 'Row', parent: 'Desk', before: 'btnSave' }), ['+10     Row row1', '+11     End Row'], 'above the comment of the button');
  assert.deepEqual(s.act('add', { type: 'Row', parent: 'Desk', before: '' }), ['+26     Row row1', '+27     End Row']);
  s.refuses(/Column cannot be put into Desk/, 'add', { type: 'Column', parent: 'Desk', before: '' });
  s.refuses(/cannot be put into btnSave/, 'add', { type: 'Label', parent: 'btnSave', before: '' });
});

test('the first control of an empty page stands apart from its properties', async function () {
  const s = await setup({ 'New.bas': 'Option Explicit\n\nPage Fresh\n    Title = "Fresh"\n\nEnd Page\n' });
  const result = s.design.add(s.project, 'New.bas', 'Fresh', { type: 'Layout', parent: 'Fresh', before: '' });
  assert.equal(s.design.applied(s.project.text('New.bas'), result.steps), 'Option Explicit\n\nPage Fresh\n    Title = "Fresh"\n\n    Layout lay1\n    End Layout\n\nEnd Page\n');
});

test('new and moved controls get the margins of the options', async function () {
  const s = await setup({ 'New.bas': 'Page Fresh\n\tLayout lay1\n\tEnd Layout\nEnd Page\n' });
  s.project.setOptions({ tabs: true, width: 4 });
  let result = s.design.add(s.project, 'New.bas', 'Fresh', { type: 'Button', parent: 'lay1', before: '', cell: 'A1' });
  let text = s.design.applied(s.project.text('New.bas'), result.steps);
  assert.equal(text, 'Page Fresh\n\tLayout lay1\n\t\tButton btn1\n\t\t\tCell = "A1"\n\t\t\tCaption = "btn1"\n\t\tEnd Button\n\tEnd Layout\nEnd Page\n');
  s.project.set('New.bas', text);
  result = s.design.move(s.project, 'New.bas', 'Fresh', ['btn1'], { parent: 'Fresh', before: '', cell: '' });
  text = s.design.applied(text, result.steps);
  assert.equal(text, 'Page Fresh\n\tLayout lay1\n\tEnd Layout\n\tButton btn1\n\t\tCaption = "btn1"\n\tEnd Button\nEnd Page\n');
  s.project.setOptions({ tabs: false, width: 2 });
  s.project.set('New.bas', 'Page Fresh\nEnd Page\n');
  result = s.design.add(s.project, 'New.bas', 'Fresh', { type: 'Label', parent: 'Fresh', before: '' });
  assert.equal(s.design.applied(s.project.text('New.bas'), result.steps), 'Page Fresh\n  Label lbl1\n    Caption = "lbl1"\n  End Label\nEnd Page\n');
});

test('moving takes the comments along, but no heading, and changes the margin', async function () {
  const s = await setup();
  s.act('move', ['btnSave'], { parent: 'pnlSide', before: '', cell: '' });
  assert.ok(s.text.includes('    \' ---- the list ----\n\n    Layout layMain'));
  assert.ok(s.text.includes('        Panel pnlSide\n            \' Saves the note.\n            \' At once.\n            Button btnSave\n                Caption = "Save"\n'));
  assert.equal(s.text.split('\n').length, DESK.split('\n').length - 1, 'one of two blank lines goes');
  assert.deepEqual(s.act('move', ['txtNote'], { parent: 'layMain', before: undefined, cell: 'B2' }), ['-20             Cell = "A1:B1"', '+20             Cell = "B2"']);
  s.act('move', ['txtNote'], { parent: 'Desk', before: 'btnSave', cell: '' });
  assert.ok(!/Cell/.test(s.text));
  assert.ok(s.text.includes('    TextBox txtNote\n        Width = -5\n    End TextBox\n    \' Saves the note.\n'));
  s.refuses(/into itself/, 'move', ['layMain'], { parent: 'pnlSide', before: '' });
  s.refuses(/whole form/, 'move', ['Desk'], { parent: 'pnlSide', before: '' });
});

test('a control on itself is refused, and a form is offered what can be put on it', async function () {
  const s = await setup({
    'Own.bas': 'Control Inner\nEnd Control\nControl Outer\n    Inner inn1\n    End Inner\nEnd Control\n'
  });
  assert.throws(function () { s.design.add(s.project, 'Own.bas', 'Inner', { type: 'Outer', parent: 'Inner', before: '' }); }, /cannot be put into/);
  const offered = function (form) { return s.design.offers(s.project, form).map(function (t) { return t.name; }); };
  assert.ok(!offered('Inner').includes('Outer') && !offered('Inner').includes('Inner') && offered('Outer').includes('Inner'));
  assert.ok(offered('Desk').includes('Column') && offered('Desk').includes('Inner') && !offered('Desk').includes('FormPage'));
});

test('removing a control leaves its event procedures', async function () {
  const s = await setup();
  const lines = s.act('remove', ['btnSave', 'layMain', 'txtNote']);
  assert.deepEqual(came(lines), []);
  assert.ok(/btnSave_Click/.test(s.text) && /txtNote_Change/.test(s.text) && /---- the list ----/.test(s.text));
  assert.ok(!/Layout|Panel|Saves the note/.test(s.text));
});

test('copying and pasting gives new names, also inside, and takes nothing but controls', async function () {
  const s = await setup();
  const text = s.design.copy(s.project, 'Desk.bas', 'Desk', ['layMain', 'txtNote']);
  assert.match(text, /^Layout layMain\n {4}Columns/);
  s.act('paste', text, { parent: 'Desk', before: 'layMain', cell: '' });
  assert.deepEqual(s.names, ['layMain1']);
  assert.ok(s.text.includes('    Layout layMain1\n        Columns = "200, *"\n        TextBox txtNote1\n            Cell = "A1:B1"\n'));
  assert.ok(s.text.includes('        Panel pnlSide1\n'));
  ['Sub X()\nEnd Sub', 'nonsense', 'Title = 1', 'Button b1', 'Private x\nButton b1\nEnd Button'].forEach(function (junk) {
    s.refuses(/not a control/, 'paste', junk, { parent: 'Desk', before: '' });
  });
});

test('renaming changes a control wherever it is meant, and nothing else that has its name', async function () {
  const s = await setup();
  assert.deepEqual(came(s.act('rename', 'btnSave', 'btnKeep')), [
    '+12     Button btnKeep', '+29     Private Sub btnKeep_Click()', '+31         btnKeep.Caption = "btnSave" \' btnSave', '+32         Me.btnKeep.Enabled = txtNote.Text <> ""', '+33         btnKeep_Click'
  ]);
  assert.deepEqual(came(s.act('rename', 'Desk', 'Table2')), ['+4 Page Table2']);
  assert.equal(came(s.act('rename', 'btnSave', 'BTNSAVE'))[0], '+12     Button BTNSAVE');
  ['txtNote', 'Title', 'mCount', 'End', 'two words', '1x', ''].forEach(function (name) { s.refuses(/./, 'rename', 'btnSave', name); });
  s.refuses(/already used/, 'rename', 'Desk', 'Button');
});

test('a line with several statements is left to the author', async function () {
  const s = await setup({ 'Desk.bas': 'Page Desk\n    Title = "a": Tag = "b"\nEnd Page\n' });
  s.refuses(/holds several statements/, 'setProperty', ['Desk'], 'Title', 'x');
});

/* ---- what a designer knows of a type ---- */

test('a type is described: its properties, which of them are for a place, and those a script adds', async function () {
  const s = await setup({ 'Own.bas': '\' Asks for a size.\nControl Own\n    Inherits Layout\n    Event Sized()\n    \' In metres.\n    Public Property Let Size(ByVal n As Long)\n    End Property\n    Public Property Get Wide()\n    End Property\n    Private mX\nEnd Control\n' });
  const button = s.design.about(s.project, 'button');
  assert.deepEqual([button.name, button.defaultEvent, button.defaultProperty, button.container, button.isOwn], ['Button', 'Click', 'Caption', false, false]);
  assert.deepEqual(button.properties.filter(function (p) { return p.isPlace; }).map(function (p) { return p.name; }), ['Cell', 'X', 'Y', 'Width', 'Height']);
  assert.ok(!button.properties.some(function (p) { return /^(Name|InDesignTime|Parent)$/.test(p.name); }));
  assert.equal(s.design.about(s.project, 'Column').properties.find(function (p) { return p.name === 'Width'; }).isPlace, false);
  const own = s.design.about(s.project, 'Own');
  assert.deepEqual([own.isOwn, own.places, own.defaultEvent, own.description], [true, true, 'Sized', 'Asks for a size.']);
  assert.deepEqual(own.properties.filter(function (p) { return p.isOwn; }).map(function (p) { return p.name; }), ['Size']);
});

test('a type says how the names of new controls begin; one that does not gives the first consonants of its name', async function () {
  const s = await setup({ 'Own.bas': 'Control AddressBox\nEnd Control\n' });
  const names = ['CheckBox', 'ComboBox', 'NumberBox', 'DateBox', 'Alert', 'Layout', 'Row', 'Composite', 'Panel', 'ListBox', 'AddressBox', 'Button'].map(function (type) {
    const result = s.design.add(s.project, 'Desk.bas', 'Desk', { type: type, parent: 'Desk', before: '' });
    return result.names[0];
  });
  assert.deepEqual(names, ['chk1', 'cmb1', 'num1', 'dat1', 'alt1', 'lay1', 'row1', 'cmp1', 'pnl1', 'lst1', 'adr1', 'btn1']);
  assert.equal(s.design.about(s.project, 'CheckBox').prefix, 'chk');
  assert.equal(s.design.about(s.project, 'AddressBox').prefix, '');
});

test('a type is described with its events, and a holder with the properties that place what it holds', async function () {
  const s = await setup();
  const box = s.design.about(s.project, 'TextBox');
  assert.deepEqual(box.events.map(function (e) { return e.name; }), ['Click', 'DblClick', 'GotFocus', 'LostFocus', 'KeyDown', 'Change', 'Validating', 'Enter']);
  assert.deepEqual(box.events[4].params.map(function (p) { return p.name; }), ['key', 'modifiers']);
  assert.deepEqual(s.design.about(s.project, 'Layout').measures, ['Cell', 'X', 'Y', 'Width', 'Height']);
  assert.deepEqual(s.design.about(s.project, 'Panel').measures, []);
  assert.equal(s.design.about(s.project, 'Nowhere'), null);
});

test('what is copied from a Page block can be pasted into a Control block', async function () {
  const s = await setup({ 'Own.bas': 'Control Own\nEnd Control\n' });
  const text = s.design.copy(s.project, 'Desk.bas', 'Desk', ['btnSave']);
  const result = s.design.paste(s.project, 'Own.bas', 'Own', text, { parent: 'Own', before: '' });
  assert.match(s.design.applied(s.project.text('Own.bas'), result.steps), /^Control Own\n {4}' Saves the note\.\n {4}' At once\.\n {4}Button btnSave\n/);
});
