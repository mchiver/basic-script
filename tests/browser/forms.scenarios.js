/*
 * Browser scenarios: the forms runtime drawing forms in a real browser (tests/browser/forms.html),
 * with no host around it: each control of the palette drawn, properties seen as they change,
 * what a person does reaching the controls, the Layout, and a form in its place.
 */
'use strict';

const { scenario } = require('./run');

/** Opens the page of the forms runtime, with helpers of its own under window.lab. */
async function openForms(context, t, options) {
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', function (error) { page.problems.push('page error: ' + error.message); });
  page.on('console', function (message) { if (message.type() === 'error') page.problems.push('console error: ' + message.text()); });
  if (options && options.dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(t.base + 'tests/browser/forms.html');
  await page.waitForFunction(function () { return window.BasicScript && BasicScript.forms && BasicScript.forms.draw; });
  await page.evaluate(function () {
    var lab = window.lab = { log: [], forms: null, form: null };
    var place = document.getElementById('place');

    function listen(forms) {
      forms.controls.on('event', function (e) { lab.log.push(e.control.Name + '.' + e.event + (e.args.length ? '(' + e.args.join(', ') + ')' : '')); });
      forms.controls.on('error', function (error, context) { lab.log.push('ERROR ' + error.message + ' | ' + context); });
    }

    /** A form made from a description, shown in the place of the page. */
    lab.make = function (properties) {
      lab.forms = BasicScript.forms.create({ place: function () { return place; } });
      listen(lab.forms);
      lab.form = lab.forms.controls.create('FormPage', 'Lab', properties);
      lab.form.Show();
    };

    /** A program run, and its Page block "Home" made and shown. What it prints is in the log. */
    lab.run = async function (source) {
      lab.forms = BasicScript.forms.create({ place: function () { return place; } });
      listen(lab.forms);
      var runtime = lab.runtime = lab.forms.runtime({ host: { print: function (line) { lab.log.push('print ' + line); } } });
      runtime.load(BasicScript.compile(source, { name: 'Home.bas' }));
      await runtime.run();
      lab.form = runtime.hostObjectOf(await runtime.create('Home', []));
      lab.form.Show();
    };

    /** An element of a control: its own, or the first inside it that a selector finds. */
    lab.el = function (name, selector) {
      var element = lab.forms.viewOf(lab.form).elementOf(lab.form.Find(name) || lab.form);
      return selector ? element.querySelector(selector) : element;
    };

    /** Where a control is, in whole pixels from the corner of the form: "left,top width x height". */
    lab.at = function (name) {
      var view = lab.forms.viewOf(lab.form);
      var origin = view.rectOf(lab.form);
      var rect = view.rectOf(lab.form.Find(name));
      return Math.round(rect.left - origin.left) + ',' + Math.round(rect.top - origin.top) + ' ' + Math.round(rect.width) + 'x' + Math.round(rect.height);
    };

    /** What happened since this was last asked. */
    lab.happened = function () {
      return lab.log.splice(0);
    };
  });
  return page;
}

/** Lets event procedures and checks that take a moment finish. */
function settle(page) {
  return page.evaluate(function () { return new Promise(function (resolve) { setTimeout(resolve, 30); }); });
}

scenario('forms: every control of the palette is drawn with its properties', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  const drawn = await page.evaluate(function () {
    lab.make({ Title: 'Everything', controls: [
      { type: 'Panel', name: 'pnl', Caption: 'A panel', controls: [
        { type: 'Label', name: 'lbl', Caption: 'Two\nlines', Style: 'heading', ToolTip: 'a tip' },
        { type: 'TextBox', name: 'txt', Label: 'Name', Placeholder: 'Your name', Text: 'Ann', Required: true },
        { type: 'TextBox', name: 'txtSecret', Password: true },
        { type: 'TextBox', name: 'txtNote', Multiline: true, Rows: 3, Text: 'a\nb' },
        { type: 'NumberBox', name: 'num', Label: 'Amount', Value: 1234.5, NumberFormat: '#,##0.00' },
        { type: 'DateBox', name: 'dat', Label: 'When', Value: '2026-12-14', Min: '2026-01-01' },
        { type: 'CheckBox', name: 'chk', Caption: 'I agree', Value: true },
        { type: 'ComboBox', name: 'cbo', Label: 'Colour', List: ['red', 'green'], ListIndex: 1 },
        { type: 'ListBox', name: 'lst', List: ['one', 'two', 'three'] },
        { type: 'Alert', name: 'alt', Text: 'Careful', Style: 'warning' },
        { type: 'Button', name: 'btn', Caption: 'Save', Style: 'outline-danger' },
        { type: 'Button', name: 'btnGone', Caption: 'Gone', Visible: false }
      ] },
      { type: 'Panel', name: 'pnlPlain' },
      { type: 'Panel', name: 'pnlBorder', Border: true },
      { type: 'Composite', name: 'cmp', controls: [{ type: 'Label', name: 'inner', Caption: 'inside' }] }
    ] });
    var text = function (name, selector) { return lab.el(name, selector).textContent; };
    return {
      form: [lab.el('Lab').className, text('Lab', '.bs-title'), lab.el('Lab').parentNode.id],
      panels: [text('pnl', '.bs-caption'), lab.el('pnl').classList.contains('bs-boxed'), lab.el('pnlPlain').classList.contains('bs-boxed'), lab.el('pnlPlain', '.bs-caption').hidden, lab.el('pnlBorder').classList.contains('bs-boxed')],
      label: [text('lbl'), lab.el('lbl').dataset.style, lab.el('lbl').title, getComputedStyle(lab.el('lbl')).whiteSpace],
      text: [text('txt', 'label'), lab.el('txt', 'label').classList.contains('bs-required'), lab.el('txt', 'input').value, lab.el('txt', 'input').placeholder, lab.el('txt', 'input').type, lab.el('txt', 'label').htmlFor === lab.el('txt', 'input').id],
      secret: [lab.el('txtSecret', 'input').type, lab.el('txtSecret', 'label').hidden],
      note: [lab.el('txtNote', 'textarea').value, lab.el('txtNote', 'textarea').rows],
      number: [lab.el('num', 'input').value, text('num', 'label')],
      date: [lab.el('dat', 'input').type, lab.el('dat', 'input').value, lab.el('dat', 'input').min, lab.el('dat', 'input').max],
      check: [lab.el('chk', 'input').checked, text('chk', 'span')],
      combo: [Array.from(lab.el('cbo', 'select').options).map(function (o) { return o.text; }), lab.el('cbo', 'select').value, lab.el('cbo', 'select').size],
      list: [Array.from(lab.el('lst', 'select').options).map(function (o) { return o.text; }), lab.el('lst', 'select').selectedIndex, lab.el('lst', 'select').size],
      alert: [text('alt'), lab.el('alt').dataset.style, lab.el('alt').getAttribute('role')],
      button: [text('btn'), lab.el('btn').dataset.style, lab.el('btn').localName, lab.el('btn').type],
      gone: [lab.el('btnGone').hidden, getComputedStyle(lab.el('btnGone')).display],
      composite: [lab.el('cmp').className, lab.el('cmp').querySelector('[data-name=inner]').parentNode === lab.el('cmp')],
      names: Array.from(lab.el('pnl', '.bs-body').children).map(function (e) { return e.dataset.type + ' ' + e.dataset.name; }).slice(0, 3)
    };
  });
  assert.deepEqual(drawn, {
    form: ['bs-form bs-control', 'Everything', 'place'],
    panels: ['A panel', true, false, true, true],
    label: ['Two\nlines', 'heading', 'a tip', 'pre-wrap'],
    text: ['Name', true, 'Ann', 'Your name', 'text', true],
    secret: ['password', true],
    note: ['a\nb', 3],
    number: ['1,234.50', 'Amount'],
    date: ['date', '2026-12-14', '2026-01-01', ''],
    check: [true, 'I agree'],
    combo: [['', 'red', 'green'], 'green', 0],
    list: [['one', 'two', 'three'], -1, 6],
    alert: ['Careful', 'warning', 'alert'],
    button: ['Save', 'outline-danger', 'button', 'button'],
    gone: [true, 'none'],
    composite: ['bs-composite bs-control', true],
    names: ['Label lbl', 'TextBox txt', 'TextBox txtSecret']
  });
  assert.deepEqual(page.problems, []);
});

scenario('forms: a property set by a script is seen at once, and only that control is drawn again', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ Title: 'Before', controls: [
      { type: 'TextBox', name: 'txt', Label: 'Name' },
      { type: 'Button', name: 'btn', Caption: 'Go' },
      { type: 'Label', name: 'lbl', Caption: 'text' },
      { type: 'Alert', name: 'alt', Text: 'note' },
      { type: 'ComboBox', name: 'cbo', List: ['a', 'b'] },
      { type: 'CheckBox', name: 'chk', Caption: 'Tick' }
    ] });
    window.before = { txt: lab.el('txt'), input: lab.el('txt', 'input'), btn: lab.el('btn'), form: lab.el('Lab') };
  });
  await page.focus('[data-name=txt] input');
  await page.keyboard.type('typing');
  const seen = await page.evaluate(function () {
    var form = lab.form;
    form.Title = 'After';
    form.btn.Caption = 'Went';
    form.btn.Style = 'success';
    form.btn.ToolTip = 'done';
    form.lbl.Caption = 'changed';
    form.lbl.Style = 'muted';
    form.alt.Text = 'saved';
    form.alt.Style = 'success';
    form.cbo.AddItem('c');
    form.cbo.Text = 'c';
    form.chk.Value = true;
    form.txt.Label = 'Full name';
    form.txt.Placeholder = 'here';
    return {
      title: lab.el('Lab', '.bs-title').textContent,
      button: [lab.el('btn').textContent, lab.el('btn').dataset.style, lab.el('btn').title],
      label: [lab.el('lbl').textContent, lab.el('lbl').dataset.style],
      alert: [lab.el('alt').textContent, lab.el('alt').dataset.style],
      combo: [lab.el('cbo', 'select').options.length, lab.el('cbo', 'select').value],
      check: lab.el('chk', 'input').checked,
      text: [lab.el('txt', 'label').textContent, lab.el('txt', 'input').placeholder, lab.el('txt', 'input').value],
      sameElements: [lab.el('txt') === before.txt, lab.el('txt', 'input') === before.input, lab.el('btn') === before.btn, lab.el('Lab') === before.form],
      focusKept: document.activeElement === before.input
    };
  });
  assert.deepEqual(seen, {
    title: 'After',
    button: ['Went', 'success', 'done'],
    label: ['changed', 'muted'],
    alert: ['saved', 'success'],
    combo: [4, 'c'],
    check: true,
    text: ['Full name', 'here', 'typing'],
    sameElements: [true, true, true, true],
    focusKept: true
  });
  // The title can be hidden, and a text box can change between one line and several.
  const more = await page.evaluate(function () {
    lab.form.ShowTitle = false;
    lab.form.txt.Multiline = true;
    lab.form.txt.Text = 'one\ntwo';
    var box = lab.el('txt', '.bs-input');
    return [lab.el('Lab', '.bs-title').hidden, box.localName, box.value, lab.el('txt', 'label').htmlFor === box.id];
  });
  assert.deepEqual(more, [true, 'textarea', 'one\ntwo', true]);
  assert.deepEqual(page.problems, []);
});

const NOTES = [
  'Option Explicit',
  'Page Home',
  '    Title = "Notes"',
  '    TextBox txtNote',
  '        Label = "Note"',
  '    End TextBox',
  '    CheckBox chkDone',
  '        Caption = "Done"',
  '    End CheckBox',
  '    ListBox lstNotes',
  '    End ListBox',
  '    Button btnAdd',
  '        Caption = "Add"',
  '    End Button',
  '    Label lblCount',
  '    End Label',
  '',
  '    Sub btnAdd_Click()',
  '        lstNotes.AddItem txtNote.Text & IIf(chkDone.Value, " (done)", "")',
  '        lblCount.Caption = lstNotes.ListCount & " notes"',
  '        txtNote.Text = ""',
  '        txtNote.SetFocus',
  '    End Sub',
  '',
  '    Sub txtNote_Enter()',
  '        btnAdd_Click',
  '    End Sub',
  '',
  '    Sub chkDone_Click()',
  '        Debug.Print "done is " & chkDone.Value',
  '    End Sub',
  '',
  '    Sub lstNotes_Click()',
  '        Title = "Chosen: " & lstNotes.Text',
  '    End Sub',
  '',
  '    Sub txtNote_KeyDown(ByVal key As String, ByVal modifiers As String)',
  '        If key = "F2" Then Debug.Print "F2 with " & modifiers',
  '    End Sub',
  'End Page'
].join('\n');

scenario('forms: typing, clicking, keys and the focus reach the control and its event procedures', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function (source) { return lab.run(source); }, NOTES);
  assert.deepEqual(await page.evaluate(function () { return lab.happened(); }), ['Home.Load']);

  await page.click('[data-name=txtNote] label');            // the caption hands the click on to its box
  await page.keyboard.type('milk');
  await page.keyboard.press('Shift+F2');
  await page.click('[data-name=chkDone] span');
  await page.click('[data-name=btnAdd]');
  await settle(page);
  assert.deepEqual(await page.evaluate(function () { return lab.happened(); }), [
    'txtNote.GotFocus', 'txtNote.Click',
    'txtNote.KeyDown(m, )', 'txtNote.Change', 'txtNote.KeyDown(i, )', 'txtNote.Change', 'txtNote.KeyDown(l, )', 'txtNote.Change', 'txtNote.KeyDown(k, )', 'txtNote.Change',
    'txtNote.KeyDown(Shift, Shift)', 'print F2 with Shift', 'txtNote.KeyDown(F2, Shift)',
    'txtNote.LostFocus', 'chkDone.GotFocus', 'chkDone.Change', 'print done is True', 'chkDone.Click',
    // The procedure of the button gives the focus back to the box before it ends; an event is listed when its procedures have run.
    'chkDone.LostFocus', 'btnAdd.GotFocus', 'btnAdd.LostFocus', 'txtNote.GotFocus', 'btnAdd.Click'
  ]);
  assert.deepEqual(await page.evaluate(function () {
    return [Array.from(lab.el('lstNotes', 'select').options).map(function (o) { return o.text; }), lab.el('lblCount').textContent, lab.el('txtNote', 'input').value, document.activeElement === lab.el('txtNote', 'input')];
  }), [['milk (done)'], '1 notes', '', true]);

  // Enter in a text box of one line, a choice in a list, and a double click.
  await page.keyboard.type('eggs');
  await page.keyboard.press('Enter');
  await settle(page);
  await page.selectOption('[data-name=lstNotes] select', 'eggs (done)');
  await page.dblclick('[data-name=lblCount]');
  await settle(page);
  const log = await page.evaluate(function () { return lab.happened(); });
  assert.deepEqual(log.filter(function (line) { return !/KeyDown|Change|Focus/.test(line) || /lst/.test(line); }), ['txtNote.Enter', 'lstNotes.Change', 'lstNotes.Click', 'lblCount.Click', 'lblCount.Click', 'lblCount.DblClick']);
  assert.deepEqual(await page.evaluate(function () { return [lab.el('Lab', '.bs-title').textContent, lab.form.lstNotes.ListIndex, lab.el('lblCount').textContent]; }), ['Chosen: eggs (done)', 1, '2 notes']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: an event procedure that fails is reported, and the form goes on', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function (source) { return lab.run(source); }, [
    'Page Home',
    '    Button btn',
    '        Caption = "Go"',
    '    End Button',
    '    Public Clicks As Long',
    '    Sub btn_Click()',
    '        Clicks = Clicks + 1',
    '        btn.Caption = "Clicked " & Clicks',
    '        If Clicks = 1 Then Err.Raise 5',
    '    End Sub',
    'End Page'
  ].join('\n'));
  await page.click('[data-name=btn]');
  await settle(page);
  await page.click('[data-name=btn]');
  await settle(page);
  const log = await page.evaluate(function () { return lab.happened(); });
  assert.equal(log.filter(function (line) { return /^ERROR/.test(line); }).length, 1);
  assert.match(log.join('\n'), /ERROR .* \| in a handler for btn Click/);
  assert.equal(await page.evaluate(function () { return lab.el('btn').textContent; }), 'Clicked 2');
  assert.deepEqual(page.problems, []);
});

scenario('forms: leaving an input that was changed checks it, and what is wrong is shown beside it', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ controls: [
      { type: 'TextBox', name: 'txt', Label: 'Name', Required: true },
      { type: 'NumberBox', name: 'num', Min: 0, Max: 10 },
      { type: 'DateBox', name: 'dat', Min: '2026-01-01' },
      { type: 'Button', name: 'btn', Caption: 'Elsewhere' }
    ] });
  });
  const shown = function () {
    return page.evaluate(function () {
      return ['txt', 'num', 'dat'].map(function (name) {
        var error = lab.el(name, '.bs-error');
        return name + ': ' + (error.hidden ? '' : error.textContent) + (lab.el(name, '.bs-input').classList.contains('bs-invalid') ? ' !' : '');
      });
    });
  };
  // Passing through changes nothing.
  await page.focus('[data-name=txt] input');
  await page.focus('[data-name=num] input');
  await page.focus('[data-name=btn]');
  await settle(page);
  assert.deepEqual(await shown(), ['txt: ', 'num: ', 'dat: ']);

  await page.fill('[data-name=txt] input', 'x');
  await page.fill('[data-name=txt] input', '');
  await page.fill('[data-name=num] input', '12');
  await page.focus('[data-name=dat] input');
  await page.keyboard.type('12');                           // half a date
  await page.focus('[data-name=btn]');
  await settle(page);
  assert.deepEqual(await shown(), ['txt: This is required. !', 'num: This must be from 0 to 10. !', 'dat: Enter a date. !']);

  await page.fill('[data-name=txt] input', 'Ann');
  await page.fill('[data-name=num] input', 'abc');
  await page.fill('[data-name=dat] input', '2025-06-01');
  await page.focus('[data-name=btn]');
  await settle(page);
  const early = await shown();
  assert.deepEqual(early.slice(0, 2), ['txt: ', 'num: Enter a number. !']);
  assert.match(early[2], /^dat: This must be .* or later\. !$/);

  // Validate of the form checks all, shows what is wrong, and goes to the first that is.
  const result = await page.evaluate(async function () {
    lab.form.num.Value = 5;
    lab.form.dat.Value = '2026-03-01';
    lab.form.txt.Text = '';
    var ok = await lab.form.Validate();
    return [ok, document.activeElement === lab.el('txt', 'input'), lab.el('txt', 'input').getAttribute('aria-invalid'), lab.el('txt', 'input').getAttribute('aria-describedby') === lab.el('txt', '.bs-error').id];
  });
  assert.deepEqual(result, [false, true, 'true', true]);
  assert.deepEqual(await shown(), ['txt: This is required. !', 'num: ', 'dat: ']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a NumberBox shows what is typed while the person is in it, and the number formatted when not', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ controls: [
      { type: 'NumberBox', name: 'num', Decimals: 1, Increment: 0.5, NumberFormat: '#,##0.00', Placeholder: 'amount' },
      { type: 'NumberBox', name: 'plain' },
      { type: 'Button', name: 'btn', Caption: 'Elsewhere' }
    ] });
  });
  const state = function () {
    return page.evaluate(function () { return [lab.el('num', 'input').value, lab.form.num.Value === undefined ? 'Empty' : lab.form.num.Value]; });
  };
  assert.deepEqual(await page.evaluate(function () { return [lab.el('num', 'input').placeholder, lab.el('num', 'input').getAttribute('inputmode')]; }), ['amount', 'decimal']);
  await page.focus('[data-name=num] input');
  await page.keyboard.type('1234.56');
  assert.deepEqual(await state(), ['1234.56', 1234.6]);
  await page.keyboard.press('ArrowUp');
  assert.deepEqual(await state(), ['1235.1', 1235.1]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.deepEqual(await state(), ['1234.1', 1234.1]);
  await page.focus('[data-name=btn]');
  assert.deepEqual(await state(), ['1,234.10', 1234.1]);
  await page.focus('[data-name=num] input');
  assert.deepEqual(await state(), ['1234.1', 1234.1]);
  await page.evaluate(function () { lab.form.num.Value = 7; lab.form.plain.Value = 2.5; });
  assert.deepEqual(await state(), ['7', 7]);
  await page.focus('[data-name=btn]');
  assert.deepEqual(await state(), ['7.00', 7]);
  assert.equal(await page.evaluate(function () { return lab.el('plain', 'input').value; }), '2.5');
  await page.focus('[data-name=num] input');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  assert.deepEqual(await state(), ['', 'Empty']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a ComboBox and a ListBox follow their list and their selection both ways', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ controls: [
      { type: 'ComboBox', name: 'cbo', Label: 'Colour', List: ['red', 'green', 'blue'] },
      { type: 'ListBox', name: 'lst', List: ['one', 'two'] }
    ] });
  });
  const state = function () {
    return page.evaluate(function () {
      return ['cbo', 'lst'].map(function (name) {
        var select = lab.el(name, 'select');
        return [Array.from(select.options).map(function (o) { return o.text; }).join('|'), select.selectedIndex, lab.form[name].ListIndex, lab.form[name].Text];
      });
    });
  };
  assert.deepEqual(await state(), [['|red|green|blue', 0, -1, ''], ['one|two', -1, -1, '']]);
  await page.selectOption('[data-name=cbo] select', 'green');
  await page.selectOption('[data-name=lst] select', 'two');
  assert.deepEqual(await state(), [['|red|green|blue', 2, 1, 'green'], ['one|two', 1, 1, 'two']]);
  assert.deepEqual(await page.evaluate(function () { return lab.happened().filter(function (line) { return !/Focus|Load/.test(line); }); }), ['cbo.Change', 'cbo.Click', 'lst.Change', 'lst.Click']);
  await page.selectOption('[data-name=cbo] select', '');     // nothing chosen
  assert.deepEqual((await state())[0], ['|red|green|blue', 0, -1, '']);
  await page.evaluate(function () {
    lab.form.cbo.Text = 'blue';
    lab.form.cbo.AddItem('first', 0);
    lab.form.lst.RemoveItem(1);
    lab.form.lst.AddItem('three');
    lab.form.lst.ListIndex = 1;
  });
  assert.deepEqual(await state(), [['|first|red|green|blue', 4, 3, 'blue'], ['one|three', 1, 1, 'three']]);
  await page.dblclick('[data-name=lst] option >> nth=0');
  assert.deepEqual(await page.evaluate(function () { return lab.happened().filter(function (line) { return /DblClick/.test(line); }); }), ['lst.DblClick']);
  await page.evaluate(function () { lab.form.cbo.Clear(); });
  assert.deepEqual((await state())[0], ['', 0, -1, '']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a Layout puts its controls in cells, ranges, the next free cell and exact places', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [
      { type: 'Layout', name: 'lay', Columns: '200, *, 2*', Rows: '40, 60', controls: [
        { type: 'ListBox', name: 'lst', Cell: 'A1:A3' },
        { type: 'Label', name: 'one', Caption: 'one' },
        { type: 'Label', name: 'wide', Caption: 'wide', Cell: 'B2:C2' },
        { type: 'Label', name: 'two', Caption: 'two' },
        { type: 'Label', name: 'three', Caption: 'three', Height: 30 },
        { type: 'Button', name: 'loose', Caption: 'loose', X: '50%', Y: 5 },
        { type: 'Button', name: 'pinned', Caption: 'pinned', Cell: 'C3', X: 10, Y: 4, Width: 100 }
      ] }
    ] });
  });
  const places = function (names) {
    return page.evaluate(function (list) { return list.map(function (name) { return name + ' ' + lab.at(name); }); }, names);
  };
  // The form is 800 wide with 12 around it: the layout is 776, its gaps 12, so the shares are 184 and 368.
  assert.deepEqual(await page.evaluate(function () { return [lab.el('lay').style.gridTemplateColumns, lab.el('lay').style.gridTemplateRows, lab.at('lay').split(' ')[0]]; }),
    ['200px minmax(0px, 1fr) minmax(0px, 2fr)', '40px 60px', '12,12']);
  const first = await places(['lst', 'one', 'wide', 'two', 'three', 'loose', 'pinned']);
  assert.deepEqual(first.map(function (line) { return line.split(' ').slice(0, 2).join(' '); }),
    ['lst 12,12', 'one 224,12', 'wide 224,64', 'two 420,12', 'three 224,136', 'loose 400,17', 'pinned 430,140']);
  assert.match(first[0], / 200x\d+$/);
  assert.match(first[2], / 564x\d+$/, 'a range takes its cells and the gap between them');
  assert.match(first[4], / 184x30$/);
  assert.match(first[6], / 100x\d+$/);

  // A hidden control leaves its cell free; a control can be moved; columns can change.
  await page.evaluate(function () { lab.form.one.Visible = false; });
  assert.deepEqual((await places(['two']))[0].split(' ')[1], '224,12');
  await page.evaluate(function () { lab.form.one.Visible = true; lab.form.wide.Cell = 'B4'; lab.form.lay.Columns = '100, 100, 100'; lab.form.lay.Rows = ''; });
  const second = await places(['one', 'two', 'wide']);
  assert.deepEqual(second.map(function (line) { return line.split(' ')[1].split(',')[0]; }), ['124', '236', '124']);

  // With no columns said, there are as many equal ones as the cells in use need.
  await page.evaluate(function () { lab.form.lay.Columns = ''; });
  assert.equal(await page.evaluate(function () { return lab.el('lay').style.gridTemplateColumns; }), 'repeat(3, minmax(0px, 1fr))');
  assert.deepEqual(page.problems, []);
});

scenario('forms: the columns of a Row share its width in twelfths, and go one below the other on a narrow form', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [
      { type: 'Row', name: 'row', controls: [
        { type: 'Column', name: 'a', Width: 3, controls: [{ type: 'Label', name: 'la', Caption: 'a' }] },
        { type: 'Column', name: 'b', Width: 6, controls: [{ type: 'Label', name: 'lb', Caption: 'b' }] },
        { type: 'Column', name: 'c', controls: [{ type: 'Label', name: 'lc', Caption: 'c' }] }
      ] },
      { type: 'Layout', name: 'lay', Columns: '*, *', controls: [{ type: 'Label', name: 'g1', Caption: 'g1' }, { type: 'Label', name: 'g2', Caption: 'g2' }] },
      { type: 'Layout', name: 'kept', Columns: '*, *', Stack: false, controls: [{ type: 'Label', name: 'k1', Caption: 'k1' }, { type: 'Label', name: 'k2', Caption: 'k2' }] }
    ] });
  });
  const lefts = function (names) {
    return page.evaluate(function (list) { return list.map(function (name) { return lab.at(name).split(' ')[0]; }); }, names);
  };
  // 776 across, two gaps of 12: three and six twelfths of the row, less their part of the gaps.
  assert.deepEqual(await page.evaluate(function () { return ['a', 'b', 'c'].map(function (name) { return lab.at(name).split(' ')[1].split('x')[0]; }); }), ['185', '382', '185']);
  const wide = await lefts(['a', 'b', 'c', 'g1', 'g2']);
  assert.deepEqual(wide.map(function (place) { return place.split(',')[0]; }), ['12', '209', '603', '12', '406']);
  assert.equal(wide[3].split(',')[1], wide[4].split(',')[1], 'side by side');
  await page.evaluate(function () { document.getElementById('place').style.width = '400px'; });
  const narrow = await lefts(['a', 'b', 'c', 'g1', 'g2', 'k1', 'k2']);
  assert.deepEqual(narrow.map(function (place) { return place.split(',')[0]; }), ['12', '12', '12', '12', '12', '12', '206']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: what cannot be used: a holder that is not enabled, Locked, Visible and TabStop', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ controls: [
      { type: 'TextBox', name: 'first' },
      { type: 'Panel', name: 'pnl', controls: [
        { type: 'TextBox', name: 'txt' },
        { type: 'CheckBox', name: 'chk', Caption: 'Tick' },
        { type: 'ComboBox', name: 'cbo', List: ['a'] },
        { type: 'Button', name: 'btn', Caption: 'Go' },
        { type: 'Label', name: 'lbl', Caption: 'text' }
      ] },
      { type: 'Button', name: 'skipped', Caption: 'Skipped', TabStop: false },
      { type: 'Button', name: 'last', Caption: 'Last' }
    ] });
  });
  const disabled = function () {
    return page.evaluate(function () {
      return ['txt', 'chk', 'cbo', 'btn'].map(function (name) { return (lab.el(name, 'input, select') || lab.el(name)).disabled; }).concat(lab.el('lbl').classList.contains('bs-disabled'));
    });
  };
  await page.evaluate(function () { lab.form.pnl.Enabled = false; lab.happened(); });
  assert.deepEqual(await disabled(), [true, true, true, true, true]);
  await page.click('[data-name=lbl]');
  await page.click('[data-name=btn]', { force: true });
  assert.deepEqual(await page.evaluate(function () { return lab.happened(); }), [], 'nothing is raised for what cannot be used');
  await page.evaluate(function () { lab.form.pnl.Enabled = true; lab.form.btn.Enabled = false; });
  assert.deepEqual(await disabled(), [false, false, false, true, false]);

  await page.evaluate(function () { lab.form.txt.Locked = true; lab.form.chk.Locked = true; lab.form.cbo.Locked = true; });
  assert.deepEqual(await page.evaluate(function () { return [lab.el('txt', 'input').readOnly, lab.el('txt', 'input').disabled, lab.el('chk', 'input').disabled, lab.el('cbo', 'select').disabled]; }), [true, false, true, true]);

  // Tab follows the order the controls are written in, and passes what has no tab stop and what is hidden.
  await page.evaluate(function () { lab.form.txt.Locked = false; lab.form.chk.Visible = false; lab.form.cbo.Locked = false; });
  await page.focus('[data-name=first] input');
  const order = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(function () { return lab.forms.viewOf(lab.form).controlAt(document.activeElement).Name; }));
  }
  assert.deepEqual(order, ['txt', 'cbo', 'last']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: controls added and removed while the program runs are drawn, those of a Control block too', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function (source) { return lab.run(source); }, [
    'Control AddressBox',
    '    TextBox txtStreet',
    '        Label = "Street"',
    '    End TextBox',
    '    Public Function Street() As String',
    '        Street = txtStreet.Text',
    '    End Function',
    'End Control',
    '',
    'Page Home',
    '    Panel pnl',
    '        AddressBox addrHome',
    '        End AddressBox',
    '    End Panel',
    '    Button btnMore',
    '        Caption = "More"',
    '    End Button',
    '    Button btnLess',
    '        Caption = "Less"',
    '    End Button',
    '    Label lblSays',
    '    End Label',
    '    Sub btnMore_Click()',
    '        Dim added',
    '        Set added = pnl.Add("AddressBox", "addrWork")',
    '        pnl.Add "Label", "lblLate"',
    '        Me.lblLate.Caption = "added"',
    '        lblSays.Caption = addrHome.Street()',
    '    End Sub',
    '    Sub btnLess_Click()',
    '        pnl.Remove "addrHome"',
    '    End Sub',
    'End Page'
  ].join('\n'));
  const inside = function () {
    return page.evaluate(function () {
      return Array.from(lab.el('pnl', '.bs-body').children).map(function (e) { return e.dataset.type + ' ' + e.dataset.name + (e.querySelector('label') ? ' (' + e.querySelector('label').textContent + ')' : ''); });
    });
  };
  assert.deepEqual(await inside(), ['AddressBox addrHome (Street)']);
  await page.fill('[data-name=addrHome] input', 'Main St');
  await page.click('[data-name=btnMore]');
  await settle(page);
  assert.deepEqual(await inside(), ['AddressBox addrHome (Street)', 'AddressBox addrWork (Street)', 'Label lblLate']);
  assert.deepEqual(await page.evaluate(function () { return [lab.el('lblLate').textContent, lab.el('lblSays').textContent, lab.el('addrWork').className]; }), ['added', 'Main St', 'bs-composite bs-control']);
  await page.click('[data-name=btnLess]');
  await settle(page);
  assert.deepEqual(await inside(), ['AddressBox addrWork (Street)', 'Label lblLate']);
  assert.deepEqual(await page.evaluate(function () { return lab.happened().filter(function (line) { return /^ERROR/.test(line); }); }), []);
  assert.deepEqual(page.problems, []);
});

scenario('forms: Show draws a form in its place and Close takes it away; with no place it is not drawn', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  const result = await page.evaluate(function () {
    var place = document.getElementById('place');
    var asked = [];
    var forms = BasicScript.forms.create({ place: function (form) { asked.push(form.Name); return form.Name === 'Nowhere' ? null : place; } });
    var one = forms.controls.create('FormPage', 'One', { Title: 'One' });
    var two = forms.controls.create('FormPage', 'Two', { Title: 'Two' });
    var nowhere = forms.controls.create('FormPage', 'Nowhere');
    var steps = [];
    var titles = function () { return Array.from(place.querySelectorAll('.bs-title')).map(function (e) { return e.textContent; }).join('+'); };
    steps.push(titles());
    one.Show();
    one.Show();
    two.Show();
    nowhere.Show();
    steps.push(titles());
    steps.push([forms.viewOf(one).element.parentNode === place, forms.viewOf(nowhere) === undefined, forms.controls.isOpen(nowhere)]);
    one.Close();
    one.Title = 'One again';                                  // a form that is closed still works
    steps.push(titles());
    steps.push(forms.viewOf(one) === undefined);
    one.Show();
    steps.push(titles());

    var bare = BasicScript.forms.create();
    var alone = bare.controls.create('FormPage', 'Alone');
    alone.Show();
    steps.push([bare.controls.isOpen(alone), bare.viewOf(alone) === undefined, place.children.length]);
    var refused = '';
    try { BasicScript.forms.create({ place: place }); } catch (error) { refused = error.code; }
    steps.push(refused);
    return { asked: asked, steps: steps };
  });
  assert.deepEqual(result.asked, ['One', 'Two', 'Nowhere', 'One'], 'the place is asked for when a form opens, not when it is shown again');
  assert.deepEqual(result.steps, ['', 'One+Two', [true, true, true], 'Two', true, 'Two+One again', [true, true, 2], 'E_ARGUMENT']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a form drawn for a designer cannot be used, and says where its controls are', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    var forms = BasicScript.forms.create();
    forms.controls.inDesignTime = true;
    lab.forms = forms;
    forms.controls.on('event', function (e) { lab.log.push(e.control.Name + '.' + e.event); });
    lab.form = forms.controls.create('FormPage', 'Designed', { Title: 'Design', controls: [
      { type: 'Button', name: 'btn', Caption: 'Inert' },
      { type: 'TextBox', name: 'txt' },
      { type: 'Row', name: 'row' }
    ] });
    lab.view = BasicScript.forms.draw(lab.form, document.getElementById('place'), { design: true });
  });
  await page.mouse.click(40, 70);
  await page.keyboard.press('Tab');
  await page.keyboard.type('x');
  const result = await page.evaluate(function () {
    var view = lab.view;
    var rect = view.rectOf(lab.form.btn);
    var onButton = document.elementFromPoint(rect.left + 5, rect.top + 5);
    lab.form.btn.Caption = 'Changed';                         // a designer changes properties, and they are drawn
    return {
      log: lab.log,
      inert: view.element.inert,
      classes: view.element.className,
      inDesignTime: lab.form.btn.InDesignTime,
      text: lab.form.txt.Text,
      rect: [Math.round(rect.left), rect.width > 20, rect.height > 20],
      controlAt: view.controlAt(view.elementOf(lab.form.btn).firstChild).Name,
      underPointer: onButton === view.elementOf(lab.form.btn),
      caption: view.elementOf(lab.form.btn).textContent,
      emptyRow: view.rectOf(lab.form.row).height >= 32
    };
  });
  assert.deepEqual(result, {
    log: [], inert: true, classes: 'bs-form bs-control bs-design', inDesignTime: true, text: '',
    rect: [12, true, true], controlAt: 'btn', underPointer: false, caption: 'Changed', emptyRow: true
  });
  await page.evaluate(function () { lab.view.remove(); });
  assert.equal(await page.evaluate(function () { return document.getElementById('place').children.length; }), 0);
  assert.deepEqual(page.problems, []);
});

scenario('forms: the look is light or dark as the computer is set', async function (context, t) {
  const assert = t.assert;
  const colours = [];
  for (const dark of [false, true]) {
    const page = await openForms(context, t, { dark: dark });
    colours.push(await page.evaluate(function () {
      lab.make({ controls: [{ type: 'TextBox', name: 'txt' }, { type: 'Button', name: 'btn', Caption: 'Go' }] });
      return [getComputedStyle(lab.el('Lab')).backgroundColor, getComputedStyle(lab.el('Lab')).color, getComputedStyle(lab.el('txt', 'input')).backgroundColor];
    }));
    assert.deepEqual(page.problems, []);
    await page.close();
  }
  assert.deepEqual(colours[0], ['rgb(255, 255, 255)', 'rgb(28, 30, 33)', 'rgb(255, 255, 255)']);
  assert.deepEqual(colours[1], ['rgb(30, 32, 37)', 'rgb(230, 232, 235)', 'rgb(42, 45, 52)']);
});

scenario('forms: the page of controls draws every type, follows its properties and runs its form', async function (context, t) {
  const assert = t.assert;
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', function (error) { problems.push('page error: ' + error.message); });
  page.on('console', function (message) { if (message.type() === 'error') problems.push('console error: ' + message.text()); });
  await page.goto(t.base + 'forms/gallery.html');
  await page.waitForSelector('#program-place .bs-form');
  const cards = await page.evaluate(function () {
    return Array.from(document.querySelectorAll('#types .card')).map(function (card) {
      return card.querySelector('h2').textContent + (card.querySelector('.place .bs-form [data-type="' + card.querySelector('h2').textContent + '"], .place .bs-form[data-type="' + card.querySelector('h2').textContent + '"]') ? '' : ' is not drawn');
    });
  });
  assert.deepEqual(cards, ['FormPage', 'Panel', 'Row', 'Column', 'Composite', 'Layout', 'Tabs', 'Tab', 'SplitPane', 'Label', 'TextBox', 'NumberBox', 'DateBox', 'Button', 'CheckBox', 'ComboBox', 'ListBox', 'Tree', 'Alert', 'PropertyGrid', 'Grid', 'Table', 'TableColumn']);

  // A property changed in a card is drawn, a wrong one is said, and what the control raises is listed.
  await page.fill('#type-Button .property:has(span:text-is("Caption")) input', 'Changed');
  await page.selectOption('#type-Button .property:has(span:text-is("Style")) select', 'danger');
  await page.click('#type-Button .bs-button');
  await page.fill('#type-TextBox .bs-input', 'typed');
  await page.fill('#type-NumberBox .property:has(span:text-is("Decimals")) input', '99');
  const seen = await page.evaluate(function () {
    return [
      document.querySelector('#type-Button .bs-button').textContent,
      document.querySelector('#type-Button .bs-button').dataset.style,
      Array.from(document.querySelectorAll('#type-Button .events li')).some(function (item) { return item.textContent === 'sampleButton_Click'; }),
      document.querySelector('#type-TextBox .property:has(span) input:not([type=checkbox])') !== null,
      Array.from(document.querySelectorAll('#type-TextBox .property')).filter(function (row) { return row.querySelector('span').textContent === 'Text'; })[0].querySelector('input').value,
      /Decimals must be a whole number/.test(document.querySelector('#type-NumberBox .said').textContent)
    ];
  });
  assert.deepEqual(seen, ['Changed', 'danger', true, true, 'typed', true]);

  // The form written in BasicScript runs: its Control block, its event procedures, what it prints.
  await page.fill('#program-place [data-name=txtNote] input', 'milk');
  await page.click('#program-place [data-name=btnAdd]');
  await page.waitForFunction(function () { return document.querySelector('#program-place .bs-title').textContent === 'Notes (1)'; });
  await page.selectOption('#program-place [data-name=lstNotes] select', 'milk');
  await page.waitForFunction(function () { return !document.querySelector('#program-place [data-name=btnRemove]').disabled; });
  assert.equal(await page.evaluate(function () { return document.getElementById('output').textContent; }), 'added milk');
  await page.fill('#source', 'Page Broken\n    Whatever w\n    End Whatever\nEnd Page\n');
  await page.click('#run');
  await page.waitForFunction(function () { return /There is no control type "Whatever"/.test(document.getElementById('output').textContent); });
  assert.deepEqual(problems, []);
});

scenario('forms: tabs show one sheet at a time, chosen by caption, key or script, and a tab behind keeps what it holds', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [{ type: 'Tabs', name: 'tabs', controls: [
      { type: 'Tab', name: 'tabA', Caption: 'Alpha', controls: [{ type: 'TextBox', name: 'txtA' }] },
      { type: 'Tab', name: 'tabB', Marked: true, ToolTip: 'the second', controls: [{ type: 'Label', name: 'lblB', Caption: 'one\ntwo\nthree\nfour\nfive' }] },
      { type: 'Tab', name: 'tabC', Caption: 'Gamma', CanClose: true },
      { type: 'Tab', name: 'tabD', Caption: 'Off', Enabled: false },
      { type: 'Tab', name: 'tabE', Caption: 'Gone', Visible: false }
    ] }] });
    /** The captions as they are drawn: text, then what is special about each. */
    lab.captions = function () {
      return Array.from(lab.el('tabs').querySelectorAll('.bs-tab-caption')).map(function (item) {
        var button = item.querySelector('.bs-tab-button');
        var notes = [button.querySelector('span').textContent];
        if (item.classList.contains('bs-front')) notes.push('front');
        if (item.hidden) notes.push('hidden');
        if (button.disabled) notes.push('disabled');
        if (!item.querySelector('.bs-tab-mark').hidden) notes.push('marked');
        if (!item.querySelector('.bs-tab-close').hidden) notes.push('closes');
        return notes.join(' ');
      });
    };
    /** The sheets that are seen. */
    lab.sheets = function () {
      return lab.form.tabs.Controls.filter(function (tab) {
        var style = getComputedStyle(lab.el(tab.Name));
        return style.visibility === 'visible' && style.display !== 'none';
      }).map(function (tab) { return tab.Name; });
    };
    /** What the tabs raised since this was last asked; the events every control has are left out. */
    lab.tabEvents = function () {
      return lab.happened().filter(function (line) { return /Tab/.test(line); });
    };
  });
  const caption = function (name) { return '[data-tab=' + name + '] .bs-tab-button'; };
  const state = function () { return page.evaluate(function () { return [lab.form.tabs.Current, lab.sheets(), lab.tabEvents()]; }); };

  assert.deepEqual(await page.evaluate(function () { return lab.captions(); }), ['Alpha front', 'tabB marked', 'Gamma closes', 'Off disabled', 'Gone hidden']);
  assert.deepEqual(await state(), ['tabA', ['tabA'], []]);
  const looks = await page.evaluate(function () {
    var button = lab.el('tabs', '[data-tab=tabB] .bs-tab-button');
    return [lab.el('tabs', '.bs-tab-list').getAttribute('role'), button.getAttribute('role'), button.getAttribute('aria-selected'), button.title, button.tabIndex,
      lab.el('tabs', '[data-tab=tabA] .bs-tab-button').tabIndex, lab.el('tabA').getAttribute('role')];
  });
  assert.deepEqual(looks, ['tablist', 'tab', 'false', 'the second', -1, 0, 'tabpanel']);

  // A caption brings its tab to the front; the one behind keeps what was typed, and the tabs keep their height.
  const before = await page.evaluate(function () { return lab.el('tabs').getBoundingClientRect().height; });
  await page.fill('[data-name=txtA] input', 'kept');
  await page.click(caption('tabB'));
  assert.deepEqual(await state(), ['tabB', ['tabB'], ['tabs.TabChanged']]);
  assert.equal(await page.evaluate(function () { return lab.el('tabs').getBoundingClientRect().height; }), before, 'as high as the highest sheet, whichever is in front');
  await page.click(caption('tabB'));
  assert.deepEqual(await state(), ['tabB', ['tabB'], []], 'the tab in front is not chosen again');

  // The keys, from the caption that has the focus: disabled and hidden tabs are passed over.
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await state(), ['tabC', ['tabC'], ['tabs.TabChanged']]);
  assert.equal(await page.evaluate(function () { return document.activeElement.parentNode.dataset.tab; }), 'tabC', 'the focus follows');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await state(), ['tabA', ['tabA'], ['tabs.TabChanged']]);
  assert.equal(await page.inputValue('[data-name=txtA] input'), 'kept');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  assert.deepEqual(await state(), ['tabC', ['tabC'], ['tabs.TabChanged', 'tabs.TabChanged', 'tabs.TabChanged', 'tabs.TabChanged']]);

  // Asking to close a tab only says so: the tab stays until a script removes it.
  await page.keyboard.press('Delete');
  await page.click('[data-tab=tabC] .bs-tab-close');
  assert.deepEqual(await state(), ['tabC', ['tabC'], ['tabs.TabClose(tabC)', 'tabs.TabClose(tabC)']]);
  await page.focus(caption('tabA'));
  await page.keyboard.press('Delete');
  assert.deepEqual(await state(), ['tabC', ['tabC'], []], 'a tab that cannot close is not asked to');
  await page.evaluate(function () { lab.el('tabs', '[data-tab=tabD] .bs-tab-button').click(); });
  assert.deepEqual(await state(), ['tabC', ['tabC'], []], 'a tab that is not enabled cannot be chosen');

  // What a script does is seen at once.
  const scripted = await page.evaluate(function () {
    var tabs = lab.form.tabs;
    var seen = [];
    tabs.Current = 'tabB';
    seen.push(lab.sheets().join());
    tabs.Remove('tabB');
    seen.push(tabs.Current + ' ' + lab.sheets().join());
    lab.form.tabC.Caption = 'Renamed';
    lab.form.tabC.CanClose = false;
    lab.form.tabA.Marked = true;
    lab.form.tabE.Visible = true;
    tabs.Add('Tab', 'tabNew', { Caption: 'New' }).Add('Button', 'btnNew', { Caption: 'In the new tab' });
    seen.push(lab.captions());
    tabs.Current = 'tabNew';
    seen.push(lab.sheets().join() + ' ' + (lab.el('btnNew').parentNode === lab.el('tabNew')));
    tabs.Enabled = false;
    seen.push(lab.captions().filter(function (text) { return /disabled/.test(text); }).length);
    return seen;
  });
  assert.deepEqual(scripted, ['tabB', 'tabC tabC', ['Alpha marked', 'Renamed front', 'Off disabled', 'Gone', 'New'], 'tabNew true', 5]);
  assert.deepEqual(await page.evaluate(function () { return lab.tabEvents(); }), [], 'what a script does raises nothing');
  assert.deepEqual(page.problems, []);
});

scenario('forms: a split pane gives its two controls a size, and its divider is moved with the mouse and the keys', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [{ type: 'SplitPane', name: 'spl', Position: 200, Height: 200, controls: [
      { type: 'Alert', name: 'one', Text: 'one' },
      { type: 'Alert', name: 'two', Text: 'two' }
    ] }] });
    /** Width and height of a control, in whole pixels. */
    lab.sizeOf = function (name) {
      var rect = lab.el(name).getBoundingClientRect();
      return [Math.round(rect.width), Math.round(rect.height)];
    };
    lab.splitEvents = function () {
      return lab.happened().filter(function (line) { return /Resized/.test(line); });
    };
  });
  const divider = async function () { return page.locator('.bs-split-divider').boundingBox(); };
  const drag = async function (byX, byY) {
    const box = await divider();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + byX, box.y + box.height / 2 + byY, { steps: 3 });
    await page.mouse.up();
  };
  const read = function () {
    return page.evaluate(function () { return [lab.form.spl.Position, lab.sizeOf('one'), lab.sizeOf('two'), lab.splitEvents()]; });
  };

  const whole = await page.evaluate(function () { return lab.sizeOf('spl')[0]; });
  const bar = Math.round((await divider()).width);
  assert.deepEqual(await read(), [200, [200, 200], [whole - 200 - bar, 200], []]);
  const looks = await page.evaluate(function () {
    var element = lab.el('spl', '.bs-split-divider');
    var rects = [lab.el('one'), element, lab.el('two')].map(function (e) { return e.getBoundingClientRect().left; });
    return [element.getAttribute('role'), element.getAttribute('aria-orientation'), element.tabIndex, rects[0] < rects[1] && rects[1] < rects[2]];
  });
  assert.deepEqual(looks, ['separator', 'vertical', 0, true]);

  // Dragged: Position follows, and Resized is raised once, when the divider is let go.
  await drag(50, 0);
  assert.deepEqual(await read(), [250, [250, 200], [whole - 250 - bar, 200], ['spl.Resized']]);
  await drag(-2000, 0);
  assert.deepEqual((await read()).slice(0, 2), [60, [60, 200]], 'no smaller than MinSize');
  await drag(0, 30);
  assert.deepEqual(await read(), [60, [60, 200], [whole - 60 - bar, 200], []], 'not moved, nothing raised');

  // The arrow keys move it by twenty pixels.
  await page.focus('.bs-split-divider');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await read(), [80, [80, 200], [whole - 80 - bar, 200], ['spl.Resized', 'spl.Resized', 'spl.Resized']]);

  // Who wrote a percentage gets one back.
  await page.evaluate(function () { lab.form.spl.Position = '50%'; });
  await page.keyboard.press('ArrowRight');
  const percent = await page.evaluate(function () { return lab.form.spl.Position; });
  assert.match(String(percent), /^5\d(\.\d)?%$/);
  await page.evaluate(function () { lab.splitEvents(); });

  // The other pane sized, one above the other, a height of its own, one pane alone, and disabled.
  const scripted = await page.evaluate(function () {
    var spl = lab.form.spl;
    var seen = {};
    spl.Sized = 'Second';
    spl.Position = 100;
    seen.second = lab.sizeOf('two')[0];
    spl.Direction = 'Vertical';
    var top = function (name) { return lab.el(name).getBoundingClientRect().top; };
    seen.vertical = [lab.sizeOf('two')[1], top('one') < top('two'), lab.el('spl', '.bs-split-divider').getAttribute('aria-orientation'), lab.sizeOf('one')[0] === lab.sizeOf('spl')[0]];
    spl.Height = '';
    seen.height = lab.sizeOf('spl')[1];
    spl.Direction = 'Horizontal';
    lab.form.two.Visible = false;
    seen.alone = [lab.el('spl', '.bs-split-divider').hidden, lab.sizeOf('one')[0] === lab.sizeOf('spl')[0]];
    lab.form.two.Visible = true;
    spl.Enabled = false;
    seen.disabled = lab.el('spl', '.bs-split-divider').tabIndex;
    return seen;
  });
  assert.deepEqual(scripted, { second: 100, vertical: [100, true, 'horizontal', true], height: 240, alone: [true, true], disabled: -1 });
  await drag(-40, 0);
  assert.deepEqual(await page.evaluate(function () { return [lab.form.spl.Position, lab.splitEvents()]; }), [100, []], 'disabled, the divider does not move');

  // In a cell of a Layout it is as high as the cell.
  const inCell = await page.evaluate(function () {
    lab.el('Lab').remove();
    lab.make({ ShowTitle: false, controls: [{ type: 'Layout', name: 'lay', Rows: '300', controls: [
      { type: 'SplitPane', name: 'spl', controls: [{ type: 'Label', name: 'one', Caption: 'one' }, { type: 'Label', name: 'two', Caption: 'two' }] }
    ] }] });
    return lab.sizeOf('spl')[1];
  });
  assert.equal(inCell, 300);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a tree shows its items in branches, which open and close, and one item is selected', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [
      { type: 'Tree', name: 'tre', ToolTip: 'files', Items: ['pages/about.html', 'pages/blog/first.html', 'pages/index.html', 'images/', 'readme.txt'] },
      { type: 'Button', name: 'btn', Caption: 'after' }
    ] });
    /** The lines as they are drawn: indent, text, and what is special about each. */
    lab.lines = function () {
      return Array.from(lab.el('tre').querySelectorAll('.bs-tree-item')).map(function (line) {
        var notes = [line.getAttribute('aria-level') + ' ' + line.querySelector('.bs-tree-text').textContent];
        if (line.getAttribute('aria-expanded')) notes.push(line.getAttribute('aria-expanded') === 'true' ? 'open' : 'closed');
        if (line.getAttribute('aria-selected') === 'true') notes.push('selected');
        if (line.tabIndex === 0) notes.push('stop');
        if (line === document.activeElement) notes.push('focus');
        return notes.join(' ');
      });
    };
    lab.treeEvents = function () {
      return lab.happened().filter(function (line) { return /Item/.test(line); });
    };
  });
  const line = function (path) { return '[data-name=tre] [data-path="' + path + '"]'; };
  const state = function () { return page.evaluate(function () { return [lab.form.tre.Selected, lab.lines(), lab.treeEvents()]; }); };

  assert.deepEqual(await state(), ['', ['1 pages closed stop', '1 images closed', '1 readme.txt'], []]);
  const looks = await page.evaluate(function () {
    var tree = lab.el('tre');
    var arrow = function (path) { return getComputedStyle(tree.querySelector('[data-path="' + path + '"] .bs-tree-arrow'), '::before').content; };
    return [tree.getAttribute('role'), tree.querySelector('.bs-tree-item').getAttribute('role'), Math.round(tree.getBoundingClientRect().height), arrow('pages') !== 'none', arrow('readme.txt')];
  });
  assert.deepEqual(looks, ['tree', 'treeitem', 200, true, 'none']);

  // A click selects; the arrow opens and closes; a double click opens a branch, and an item for the program.
  await page.click(line('readme.txt'));
  assert.deepEqual(await state(), ['readme.txt', ['1 pages closed', '1 images closed', '1 readme.txt selected stop focus'], ['tre.ItemSelected(readme.txt)']]);
  await page.click(line('readme.txt'));
  assert.deepEqual((await state())[2], [], 'the selected item is not selected again');
  await page.click(line('pages') + ' .bs-tree-arrow');
  assert.deepEqual(await state(), ['pages', ['1 pages open selected stop focus', '2 about.html', '2 blog closed', '2 index.html', '1 images closed', '1 readme.txt'], ['tre.ItemSelected(pages)']]);
  await page.dblclick(line('pages/blog'));
  assert.deepEqual(await state(), ['pages/blog', ['1 pages open', '2 about.html', '2 blog open selected stop focus', '3 first.html', '2 index.html', '1 images closed', '1 readme.txt'], ['tre.ItemSelected(pages/blog)']]);
  await page.dblclick(line('pages/index.html'));
  assert.deepEqual((await state()).slice(0, 3).filter(function (part, index) { return index !== 1; }), ['pages/index.html', ['tre.ItemSelected(pages/index.html)', 'tre.ItemOpened(pages/index.html)']]);
  const indent = await page.evaluate(function () {
    var left = function (path) { return Math.round(lab.el('tre', '[data-path="' + path + '"] .bs-tree-text').getBoundingClientRect().left); };
    return [left('pages/blog') - left('pages'), left('pages/blog/first.html') - left('pages/blog')];
  });
  assert.deepEqual(indent, [16, 16]);

  // The keys, from the line that has the focus.
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.deepEqual((await state()).filter(function (part, index) { return index !== 1; }), ['pages/blog', ['tre.ItemSelected(pages)', 'tre.ItemSelected(pages/about.html)', 'tre.ItemSelected(pages/blog)']]);
  await page.keyboard.press('ArrowRight');
  assert.deepEqual((await state()).filter(function (part, index) { return index !== 1; }), ['pages/blog/first.html', ['tre.ItemSelected(pages/blog/first.html)']], 'right goes into an open branch');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await state(), ['pages/blog', ['1 pages open', '2 about.html', '2 blog closed selected stop focus', '2 index.html', '1 images closed', '1 readme.txt'],
    ['tre.ItemOpened(pages/blog/first.html)', 'tre.ItemSelected(pages/blog)']], 'left goes to the branch around, then closes it');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  assert.deepEqual(await state(), ['images', ['1 pages open', '2 about.html', '2 blog closed', '2 index.html', '1 images closed selected stop focus', '1 readme.txt'],
    ['tre.ItemSelected(readme.txt)', 'tre.ItemSelected(images)']], 'Enter opens and closes a branch');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(function () { return document.activeElement.textContent; }), 'after', 'the tree is one stop of the Tab key');

  // What a script does is seen at once and raises nothing.
  const scripted = await page.evaluate(function () {
    var tree = lab.form.tre;
    var seen = [];
    tree.Collapse('pages');
    tree.Selected = 'pages/blog/first.html';
    seen.push(lab.lines().join('|'));
    tree.Items = ['a/b', 'c'];
    seen.push(lab.lines().join('|'));
    tree.Height = 80;
    seen.push(Math.round(lab.el('tre').getBoundingClientRect().height));
    tree.Enabled = false;
    seen.push(lab.el('tre').getAttribute('aria-disabled') + ' ' + lab.el('tre').querySelectorAll('[tabindex="0"]').length);
    return seen;
  });
  assert.deepEqual(scripted, ['1 pages open|2 about.html|2 blog open|3 first.html selected stop|2 index.html|1 images closed|1 readme.txt', '1 a closed stop|1 c', 80, 'true 0']);
  await page.click(line('c'), { force: true });
  await page.dblclick(line('a'), { force: true });
  assert.deepEqual(await state(), ['', ['1 a closed', '1 c'], []], 'not enabled, it takes no clicks');

  // In a cell of a Layout it is as high as the cell, and what does not fit is scrolled to.
  const inCell = await page.evaluate(function () {
    lab.el('Lab').remove();
    var items = [];
    for (var i = 0; i < 40; i++) items.push('item ' + i);
    lab.make({ ShowTitle: false, controls: [{ type: 'Layout', name: 'lay', Rows: '120', controls: [{ type: 'Tree', name: 'tre', Items: items }] }] });
    var tree = lab.el('tre');
    return [Math.round(tree.getBoundingClientRect().height), tree.scrollHeight > tree.clientHeight];
  });
  assert.deepEqual(inCell, [120, true]);
  assert.deepEqual(page.problems, []);
});

/** What a page with a grid named "grd" needs to be looked at and used. */
async function gridLab(page) {
  await page.evaluate(function () {
    /** The lines on screen, each as the texts of its cells; the current cell in [ ], the others selected in ( ). */
    lab.cells = function () {
      return Array.from(lab.el('grd').querySelectorAll('.bs-grid-body .bs-grid-line')).sort(function (a, b) {
        return Number(a.getAttribute('aria-rowindex')) - Number(b.getAttribute('aria-rowindex'));
      }).map(function (line) {
        return Array.from(line.children).map(function (cell) {
          var shown = cell.querySelector('.bs-grid-text').textContent;
          if (cell.classList.contains('bs-grid-bad')) shown += '!';
          if (cell.classList.contains('bs-grid-current')) return '[' + shown + ']';
          return cell.classList.contains('bs-grid-selected') ? '(' + shown + ')' : shown;
        }).join('|');
      });
    };
    lab.gridEvents = function () {
      return lab.happened().filter(function (line) { return /Cell|Change/.test(line); });
    };
    /** The user copies, cuts or pastes: the event the browser gives the grid, with a clipboard of its own. */
    lab.clip = function (kind, given) {
      var data = new DataTransfer();
      if (given !== undefined) data.setData('text/plain', given);
      lab.el('grd', '.bs-grid').dispatchEvent(new ClipboardEvent(kind, { clipboardData: data, bubbles: true, cancelable: true }));
      return data.getData('text/plain');
    };
    lab.wait = function () {
      return lab.form.grd._content.work.then(function () { return new Promise(function (resolve) { setTimeout(resolve, 30); }); });
    };
  });
}

scenario('forms: a grid shows its cells, and the keys and the mouse go from cell to cell and select a range', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [
      { type: 'Grid', name: 'grd', RowCount: 4, ColumnCount: 3, Headings: 'Item, Qty', Value: 'Nails\t200\t0.1\nScrews\t150\t\n\t\t\n\t\tlast' },
      { type: 'Button', name: 'btn', Caption: 'after' }
    ] });
  });
  await gridLab(page);
  const cell = function (pos, col) { return '[data-name=grd] [data-pos="' + pos + '"][data-col="' + col + '"]'; };
  const state = function () { return page.evaluate(function () { return [lab.cells(), lab.gridEvents()]; }); };
  await page.waitForSelector(cell(3, 2));

  assert.deepEqual(await state(), [['[Nails]|200|0.1', 'Screws|150|', '||', '||last'], []]);
  const looks = await page.evaluate(function () {
    var grid = lab.el('grd', '.bs-grid');
    var heads = Array.from(grid.querySelectorAll('.bs-grid-head .bs-grid-cell')).map(function (head) { return head.textContent; });
    var line = grid.querySelector('.bs-grid-body .bs-grid-line').getBoundingClientRect();
    return [grid.getAttribute('role'), grid.getAttribute('aria-rowcount'), grid.getAttribute('aria-colcount'), grid.tabIndex, heads, line.height,
      Math.round(grid.querySelector('.bs-grid-scroll').clientHeight), grid.getAttribute('aria-activedescendant') === grid.querySelector('.bs-grid-current').id];
  });
  assert.deepEqual(looks, ['grid', '5', '3', 0, ['Item', 'Qty', ''], 28, 140, true], 'four rows and the headings, 28 pixels each');

  // The mouse: a click goes to a cell, Shift and dragging select a range.
  await page.click(cell(1, 1));
  assert.deepEqual(await state(), [['Nails|200|0.1', 'Screws|[150]|', '||', '||last'], ['grd.CurrentCellChanged(2, 2)']]);
  await page.click(cell(2, 2), { modifiers: ['Shift'] });
  assert.deepEqual(await state(), [['Nails|200|0.1', 'Screws|(150)|()', '|()|[]', '||last'], ['grd.CurrentCellChanged(3, 3)']]);
  const from = await page.locator(cell(0, 0)).boundingBox();
  const to = await page.locator(cell(1, 1)).boundingBox();
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, to.y + 10, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual((await state())[0], ['(Nails)|(200)|0.1', '(Screws)|[150]|', '||', '||last']);
  await page.evaluate(function () { lab.gridEvents(); });

  // The keys.
  const keys = async function (list) { for (const key of list) await page.keyboard.press(key); };
  await keys(['ArrowRight', 'ArrowDown', 'ArrowDown']);
  assert.deepEqual(await state(), [['Nails|200|0.1', 'Screws|150|', '||', '||[last]'], ['grd.CurrentCellChanged(2, 3)', 'grd.CurrentCellChanged(3, 3)', 'grd.CurrentCellChanged(4, 3)']]);
  await keys(['ArrowDown', 'ArrowRight', 'Home', 'Control+Home', 'End', 'Control+End', 'Control+ArrowLeft', 'Control+ArrowUp']);
  assert.deepEqual(await state(), [['[Nails]|200|0.1', 'Screws|150|', '||', '||last'],
    ['grd.CurrentCellChanged(4, 1)', 'grd.CurrentCellChanged(1, 1)', 'grd.CurrentCellChanged(1, 3)', 'grd.CurrentCellChanged(4, 3)', 'grd.CurrentCellChanged(4, 1)', 'grd.CurrentCellChanged(1, 1)']], 'no further than the edges');
  await keys(['Shift+ArrowRight', 'Shift+ArrowDown']);
  assert.deepEqual((await state())[0], ['(Nails)|(200)|0.1', '(Screws)|[150]|', '||', '||last']);
  await keys(['Control+a']);
  assert.deepEqual((await state())[0], ['(Nails)|(200)|(0.1)', '(Screws)|(150)|()', '()|()|()', '()|()|[last]']);
  await keys(['Control+Home', 'Enter', 'Enter', 'Shift+Enter', 'Tab', 'Tab', 'Tab', 'Shift+Tab']);
  assert.deepEqual((await state())[0], ['Nails|200|0.1', 'Screws|150|[]', '||', '||last'], 'Enter goes down, Tab goes on to the next line');
  await keys(['Control+End', 'Tab']);
  assert.equal(await page.evaluate(function () { return document.activeElement.textContent; }), 'after', 'past the last cell Tab leaves the grid');

  // What a script does is seen, and raises nothing.
  await page.evaluate(function () { lab.gridEvents(); });
  const scripted = await page.evaluate(async function () {
    var grid = lab.form.grd;
    var seen = [];
    grid.Cells.Set(3, 1, new Date(2026, 0, 5));
    grid.Cells.Set(3, 2, 0.1 + 0.2);
    grid.Cells.Set(3, 3, true);
    grid.SelectCell(3, 2);
    await lab.wait();
    seen.push(lab.cells()[2].replace(/[0-9]+[-/.][0-9]+[-/.][0-9]+/, 'date'));
    grid.Headings = '';
    await lab.wait();
    seen.push(lab.el('grd', '.bs-grid-head').classList.contains('bs-grid-none') + ' ' + Math.round(lab.el('grd', '.bs-grid-scroll').clientHeight));
    grid.RowCount = 2;
    grid.ColumnCount = 2;
    await lab.wait();
    seen.push(lab.cells().join(' / '));
    grid.Locked = true;
    await lab.wait();
    seen.push(lab.el('grd', '.bs-grid').getAttribute('aria-readonly') + ' ' + lab.el('grd', '.bs-grid-body .bs-grid-cell').classList.contains('bs-grid-fixed'));
    grid.Locked = false;
    grid.Enabled = false;
    seen.push(lab.el('grd', '.bs-grid').getAttribute('aria-disabled'));
    return seen;
  });
  assert.deepEqual(scripted, ['date|[0.3]|True', 'true 112', 'Nails|200 / Screws|[150]', 'true true', 'true']);
  await page.click(cell(0, 0), { force: true });
  await keys(['ArrowDown']);
  assert.deepEqual(await state(), [['Nails|200', 'Screws|[150]'], []], 'not enabled, it takes neither clicks nor keys');
  assert.deepEqual(page.problems, []);
});

scenario('forms: a cell of a grid is changed by typing, the clipboard fills ranges, and what was done is taken back', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [{ type: 'Grid', name: 'grd', RowCount: 3, ColumnCount: 3, Headings: 'Item, Qty, Note', on: {
      CellValidating: function (row, column) {
        var grid = lab.form.grd;
        if (column === 2 && grid.Cells.Get(row, 2) < 0) grid.CellErrors.Set(row, 2, 'Not below zero.');
      }
    } }] });
  });
  await gridLab(page);
  const cell = function (pos, col) { return '[data-name=grd] [data-pos="' + pos + '"][data-col="' + col + '"]'; };
  const state = async function () {
    await page.evaluate(function () { return lab.wait(); });
    return page.evaluate(function () { return [lab.cells(), lab.gridEvents()]; });
  };
  await page.waitForSelector(cell(2, 2));

  // Typing replaces what is there; Enter takes it and goes down, Tab takes it and goes on, Escape leaves it.
  await page.click(cell(0, 0));
  await page.evaluate(function () { lab.gridEvents(); });
  await page.keyboard.type('Nails');
  assert.equal(await page.evaluate(function () { return document.activeElement.localName + ' ' + document.activeElement.value; }), 'input Nails');
  await page.keyboard.press('Enter');
  assert.deepEqual(await state(), [['Nails||', '[]||', '||'], ['grd.Change', 'grd.CurrentCellChanged(2, 1)', 'grd.CellValidating(1, 1)', 'grd.CellChanged(1, 1)']]);
  assert.equal(await page.evaluate(function () { return document.activeElement === lab.el('grd', '.bs-grid'); }), true, 'the grid keeps the keyboard');
  await page.keyboard.type('Screws');
  await page.keyboard.press('Tab');
  await page.keyboard.type('150');
  await page.keyboard.press('Tab');
  await page.keyboard.type('gone');
  await page.keyboard.press('Escape');
  assert.deepEqual((await state())[0], ['Nails||', 'Screws|150|[]', '||']);
  assert.equal(await page.evaluate(function () { return typeof lab.form.grd.Cells.Get(2, 2); }), 'number', 'what reads as a number is one');

  // F2 and a double click change what is there.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('F2');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.dblclick(cell(0, 0));
  await page.keyboard.type(' 40mm');
  await page.click(cell(0, 2));
  assert.deepEqual((await state())[0], ['Nails 40mm||[]', 'Screws|1500|', '||'], 'a click elsewhere takes what was typed');

  // A script refuses a cell: it is marked, its error is its tip, and the text under the grid names it once the grid is checked.
  await page.click(cell(2, 1));
  await page.keyboard.type('-5');
  await page.keyboard.press('Enter');
  assert.deepEqual((await state())[0], ['Nails 40mm||', 'Screws|1500|', '|[-5!]|']);
  const marked = await page.evaluate(async function () {
    var bad = lab.el('grd', '.bs-grid-bad');
    var before = lab.el('grd', '.bs-error').hidden;
    var ok = await lab.form.grd.Validate();
    return [bad.title, bad.getAttribute('aria-invalid'), before, ok, lab.el('grd', '.bs-error').textContent, lab.el('grd', '.bs-grid').classList.contains('bs-invalid')];
  });
  assert.deepEqual(marked, ['Not below zero.', 'true', true, false, 'Row 3, Qty: Not below zero.', true]);
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await state();
  assert.deepEqual(await page.evaluate(function () { return [lab.el('grd', '.bs-error').hidden, lab.el('grd', '.bs-grid-bad') === null]; }), [true, true], 'put right, the text goes');

  // The clipboard: a range out, a range in, one value into every selected cell, and a range cut.
  await page.evaluate(function () { lab.form.grd.Value = 'a\t1\tx\nb\t2\ty\n\t\t'; lab.gridEvents(); });
  await page.click(cell(0, 0));
  await page.click(cell(1, 1), { modifiers: ['Shift'] });
  assert.equal(await page.evaluate(function () { return lab.clip('copy'); }), 'a\t1\nb\t2');
  await page.click(cell(1, 1));
  await page.evaluate(function () { lab.gridEvents(); lab.clip('paste', 'p\tq\r\nr\ts\r\n'); });
  assert.deepEqual(await state(), [['a|1|x', 'b|(p)|(q)', '|(r)|[s]'], ['grd.Change', 'grd.CellValidating(2, 2)', 'grd.CellChanged(2, 2)', 'grd.CellValidating(2, 3)', 'grd.CellChanged(2, 3)', 'grd.CellValidating(3, 2)', 'grd.CellChanged(3, 2)', 'grd.CellValidating(3, 3)', 'grd.CellChanged(3, 3)']]);
  await page.click(cell(0, 0));
  await page.click(cell(2, 0), { modifiers: ['Shift'] });
  await page.evaluate(function () { lab.clip('paste', '7'); });
  assert.deepEqual((await state())[0], ['(7)|1|x', '(7)|p|q', '[7]|r|s']);
  await page.click(cell(0, 1));
  await page.click(cell(0, 2), { modifiers: ['Shift'] });
  assert.equal(await page.evaluate(function () { return lab.clip('cut'); }), '1\tx');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Delete');
  assert.deepEqual((await state())[0], ['7||', '7|[]|()', '7|r|s']);

  // Back and forward again, by the keys.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  assert.deepEqual((await state())[0], ['7|[1]|x', '7|p|q', '7|r|s']);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  assert.deepEqual((await state())[0], ['a|1|x', 'b|[2]|y', '||']);
  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+Shift+z');
  assert.deepEqual((await state())[0], ['[7]|1|x', '7|p|q', '7|r|s']);

  // Locked, nothing the user does changes a cell.
  await page.evaluate(function () { lab.form.grd.Locked = true; lab.gridEvents(); });
  await page.keyboard.type('x');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Control+z');
  await page.evaluate(function () { lab.clip('paste', 'no'); });
  assert.deepEqual(await state(), [['[7]|1|x', '7|p|q', '7|r|s'], []]);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a grid scrolls many rows, keeps columns in place, and its columns are made wider', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    lab.make({ ShowTitle: false, controls: [{ type: 'Grid', name: 'grd', RowCount: 10000, ColumnCount: 12, VisibleRows: 8, FrozenColumns: 1, Headings: 'A,B,C,D,E,F,G,H,I,J,K,L' }] });
    lab.form.grd.Cells.Set(1, 1, 'first');
    lab.form.grd.Cells.Set(10000, 12, 'last');
  });
  await gridLab(page);
  await page.waitForSelector('[data-name=grd] [data-pos="0"]');
  const drawn = function () {
    return page.evaluate(function () {
      var grid = lab.el('grd', '.bs-grid');
      var scroller = grid.querySelector('.bs-grid-scroll');
      return { lines: grid.querySelectorAll('.bs-grid-body .bs-grid-line').length, height: scroller.clientHeight, top: scroller.scrollTop, left: scroller.scrollLeft };
    });
  };
  let now = await drawn();
  assert.equal(now.lines < 40, true, 'only the rows on screen are drawn, not ten thousand');
  assert.equal(Math.abs(now.height - 9 * 28) <= 17, true, 'eight rows and the headings, less a scroll bar at most');

  // To the last cell: it is drawn and seen, and the first column is still in its place.
  await page.click('[data-name=grd] [data-pos="0"][data-col="0"]');
  await page.keyboard.press('Control+End');
  now = await drawn();
  assert.equal(now.lines < 40 && now.top > 200000 && now.left > 0, true);
  const seen = await page.evaluate(function () {
    var grid = lab.el('grd', '.bs-grid');
    var box = grid.querySelector('.bs-grid-scroll').getBoundingClientRect();
    var last = grid.querySelector('.bs-grid-current').getBoundingClientRect();
    var frozen = grid.querySelector('[data-pos="9999"][data-col="0"]').getBoundingClientRect();
    var head = grid.querySelector('.bs-grid-head .bs-grid-cell').getBoundingClientRect();
    return [grid.querySelector('.bs-grid-current').textContent, last.bottom <= box.bottom + 1 && last.right <= box.right + 1,
      Math.round(frozen.left - box.left), Math.round(head.left - box.left), Math.round(head.top - box.top), lab.form.grd.CurrentRow, lab.form.grd.CurrentColumn];
  });
  assert.deepEqual(seen, ['last', true, 0, 0, 0, 10000, 12]);
  await page.keyboard.press('PageUp');
  assert.equal(await page.evaluate(function () { return lab.form.grd.CurrentRow; }), 10000 - 7, 'a page is what fits, less one');
  // A column that stays in place is seen wherever the rest is; the next one brings the rest back.
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('ArrowRight');
  now = await drawn();
  assert.deepEqual([now.top, now.left], [0, 0]);

  // The edge of a heading is dragged: the column is as wide as that, and the others keep their place after it.
  const before = await page.locator('[data-name=grd] .bs-grid-head [data-col="1"]').boundingBox();
  await page.mouse.move(before.x + before.width - 2, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width + 58, before.y + 10, { steps: 3 });
  await page.mouse.up();
  const after = await page.locator('[data-name=grd] .bs-grid-head [data-col="1"]').boundingBox();
  const below = await page.locator('[data-name=grd] [data-pos="0"][data-col="1"]').boundingBox();
  assert.equal(Math.abs(after.width - (before.width + 60)) <= 2, true);
  assert.equal(Math.round(below.width), Math.round(after.width), 'the cells under it are as wide');
  assert.equal(await page.evaluate(function () { return lab.form.grd.CurrentColumn; }), 2, 'dragging an edge selects nothing');

  // In a cell of a Layout it is as high as the cell.
  const inCell = await page.evaluate(async function () {
    lab.el('Lab').remove();
    lab.make({ ShowTitle: false, controls: [{ type: 'Layout', name: 'lay', Rows: '300', controls: [{ type: 'Grid', name: 'grd', RowCount: 100 }] }] });
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
    return [Math.round(lab.el('grd').getBoundingClientRect().height), lab.el('grd', '.bs-grid-scroll').scrollHeight > 300];
  });
  assert.deepEqual(inCell, [300, true]);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a table shows records in named columns: kinds, a formula, totals, sorting, and rows added and removed', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    return lab.run([
      'Page Home',
      '    Table grd',
      '        AllowAddRows = True',
      '        AllowDeleteRows = True',
      '        TableColumn colItem',
      '            Caption = "Item"',
      '            Required = True',
      '        End TableColumn',
      '        TableColumn colQty',
      '            Kind = "Number"',
      '            Width = 80',
      '        End TableColumn',
      '        TableColumn colPrice',
      '            Kind = "Money"',
      '        End TableColumn',
      '        TableColumn colSum',
      '            Kind = "Money"',
      '            Formula = "colQty * colPrice"',
      '            Total = "Sum"',
      '        End TableColumn',
      '        TableColumn colSize',
      '            Kind = "Choice"',
      '            Choices = "Small, Large"',
      '        End TableColumn',
      '        TableColumn colDone',
      '            Kind = "Check"',
      '        End TableColumn',
      '        TableColumn colWhen',
      '            Kind = "Date"',
      '        End TableColumn',
      '    End Table',
      '',
      '    Sub Page_Load()',
      '        grd.AddRow "Nails", 200, 0.02, "Small", True',
      '        grd.AddRow "Hammer", 1, 12.5, "Large", False',
      '    End Sub',
      'End Page'
    ].join('\n'));
  });
  await gridLab(page);
  const cell = function (pos, col) { return '[data-name=grd] [data-pos="' + pos + '"][data-col="' + col + '"]'; };
  /** The lines on screen: a tick box as x or o, a marked cell with ! after it; then the headings and the line of totals. */
  const state = async function () {
    await page.evaluate(function () { return lab.wait(); });
    await page.waitForTimeout(80);
    return page.evaluate(function () {
      function texts(line) {
        return Array.from(line.children).map(function (cell) {
          var tick = cell.querySelector('.bs-grid-check');
          var text = cell.querySelector('.bs-grid-text');
          var shown = text ? text.textContent : '';
          if (tick && !cell.classList.contains('bs-grid-unticked')) shown = tick.classList.contains('bs-grid-ticked') ? 'x' : 'o';
          return shown + (cell.classList.contains('bs-grid-bad') ? '!' : '');
        }).join('|');
      }
      var grid = lab.el('grd');
      var lines = Array.from(grid.querySelectorAll('.bs-grid-body .bs-grid-line')).sort(function (a, b) {
        return Number(a.getAttribute('aria-rowindex')) - Number(b.getAttribute('aria-rowindex'));
      });
      return { rows: lines.map(texts), foot: texts(grid.querySelector('.bs-grid-foot')) };
    });
  };
  await page.waitForSelector(cell(2, 6));

  // The columns, their headings and where their cells stand; the formula is worked out and totalled.
  let now = await state();
  assert.deepEqual(now, { rows: ['Nails|200|0.02|4.00|Small|x|', 'Hammer|1|12.50|12.50|Large|o|', '|||||o|'], foot: '|||16.50|||' });
  const looks = await page.evaluate(function () {
    var grid = lab.el('grd');
    var heads = Array.from(grid.querySelectorAll('.bs-grid-head .bs-grid-cell'));
    return [
      heads.map(function (head) { return head.textContent; }),
      heads[1].getAttribute('data-type') + ' ' + heads[1].getAttribute('data-name'),
      Math.round(heads[1].getBoundingClientRect().width),
      grid.querySelector('[data-pos="0"][data-col="1"]').classList.contains('bs-grid-right'),
      grid.querySelector('[data-pos="0"][data-col="5"]').classList.contains('bs-grid-center'),
      grid.querySelector('[data-pos="0"][data-col="3"]').classList.contains('bs-grid-fixed'),
      lab.forms.viewOf(lab.form).controlAt(heads[2]).Name
    ];
  });
  assert.deepEqual(looks, [['Item', 'colQty', 'colPrice', 'colSum', 'colSize', 'colDone', 'colWhen'], 'TableColumn colQty', 80, true, true, true, 'colPrice']);

  // What is typed is read by the column's kind; the sum and the total follow, and what is no number is marked.
  await page.click(cell(0, 1));
  await page.evaluate(function () { lab.happened(); });
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await page.keyboard.type('abc');
  await page.keyboard.press('Enter');
  now = await state();
  assert.deepEqual(now, { rows: ['Nails|10|0.02|0.20|Small|x|', 'Hammer|abc!|12.50|0.00|Large|o|', '|||||o|'], foot: '|||0.20|||' });
  assert.deepEqual(await page.evaluate(function () { return lab.gridEvents().filter(function (line) { return /\.CellChanged/.test(line); }); }),
    ['grd.CellChanged(1, colQty)', 'grd.CellChanged(2, colQty)']);
  assert.equal(await page.evaluate(function () { return lab.el('grd', '.bs-grid-bad').title; }), 'Enter a number.');
  await page.keyboard.press('Control+z');
  now = await state();
  assert.deepEqual([now.rows[1], now.foot], ['Hammer|1|12.50|12.50|Large|o|', '|||12.70|||']);

  // A tick box is ticked with a click and with the space bar; a choice is picked from a list.
  await page.click(cell(1, 5) + ' .bs-grid-check');
  assert.equal((await state()).rows[1], 'Hammer|1|12.50|12.50|Large|x|');
  await page.keyboard.press('Space');
  assert.equal((await state()).rows[1], 'Hammer|1|12.50|12.50|Large|o|');
  await page.click(cell(0, 4));
  await page.keyboard.press('F2');
  assert.deepEqual(await page.evaluate(function () {
    return Array.from(lab.el('grd', '.bs-grid-editor select').options).map(function (option) { return option.textContent; });
  }), ['', 'Small', 'Large']);
  await page.selectOption('[data-name=grd] .bs-grid-editor select', 'Large');
  await page.keyboard.press('Enter');
  assert.equal((await state()).rows[0], 'Nails|10|0.02|0.20|Large|x|');

  // A date is typed, or picked from the browser's calendar, which stands beside the text.
  await page.click(cell(0, 6));
  await page.keyboard.press('F2');
  assert.deepEqual(await page.evaluate(function () {
    var editor = lab.el('grd', '.bs-grid-editor');
    return [editor.querySelector('input.bs-grid-date').type, editor.querySelector('button.bs-grid-calendar') !== null];
  }), ['date', true]);
  await page.keyboard.type('2026-12-27');
  await page.keyboard.press('Enter');
  await page.evaluate(function () { return lab.wait(); });
  assert.deepEqual(await page.evaluate(function () {
    var when = lab.form.grd.Cells.Get(1, 'colWhen');
    return [when instanceof Date, when.getFullYear(), when.getMonth(), when.getDate()];
  }), [true, 2026, 11, 27]);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Delete');

  // A click on a heading sorts by its column: up, down, then not at all. Row numbers stay.
  const item = '[data-name=grd] .bs-grid-head [data-col="0"]';
  await page.click(item + ' .bs-grid-text');
  now = await state();
  assert.deepEqual([now.rows[0].split('|')[0], now.rows[1].split('|')[0], await page.getAttribute(item, 'aria-sort')], ['Hammer', 'Nails', 'ascending']);
  assert.equal(await page.evaluate(function () { return lab.form.grd.Cells.Get(1, 'colItem'); }), 'Nails');
  await page.click(item + ' .bs-grid-text');
  now = await state();
  assert.deepEqual([now.rows[0].split('|')[0], now.rows[1].split('|')[0], await page.getAttribute(item, 'aria-sort')], ['Nails', 'Hammer', 'descending']);
  await page.click(item + ' .bs-grid-text');
  assert.equal(await page.getAttribute(item, 'aria-sort'), null);

  // What is typed in the empty row becomes a record; Ctrl+Delete removes the selected rows, and both are taken back.
  await page.click(cell(2, 0));
  await page.keyboard.type('Glue');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4.5');
  await page.keyboard.press('Enter');
  now = await state();
  assert.deepEqual([now.rows.length, now.rows[2], now.rows[3], now.foot, await page.evaluate(function () { return lab.form.grd.RowCount; })],
    [4, 'Glue|3|4.50|13.50||o|', '|||||o|', '|||26.20|||', 3]);
  await page.click(cell(0, 0));
  await page.keyboard.press('Control+Delete');
  now = await state();
  assert.deepEqual([now.rows.length, now.rows[0].split('|')[0], now.foot], [3, 'Hammer', '|||26.00|||']);
  await page.keyboard.press('Control+z');
  now = await state();
  assert.deepEqual([now.rows.length, now.rows[0].split('|')[0], now.foot], [4, 'Nails', '|||26.20|||']);

  // A cell that is required and emptied is marked, and Validate names it under the table.
  await page.click(cell(0, 0));
  await page.keyboard.press('Delete');
  now = await state();
  assert.equal(now.rows[0].split('|')[0], '!');
  assert.deepEqual(await page.evaluate(async function () {
    var ok = await lab.form.grd.Validate();
    return [ok, lab.el('grd', '.bs-error').textContent];
  }), [false, 'Row 1, Item: This is required.']);
  await page.keyboard.press('Control+z');

  // A column that is not visible has no heading and no cells; a caption is its heading. A table with no columns says so.
  const heads = await page.evaluate(async function () {
    lab.form.grd.Find('colPrice').Visible = false;
    lab.form.grd.Find('colQty').Caption = 'Qty';
    await new Promise(function (resolve) { setTimeout(resolve, 60); });
    var shown = Array.from(lab.el('grd').querySelectorAll('.bs-grid-head .bs-grid-cell')).map(function (head) { return head.textContent; });
    var total = await lab.form.grd.TotalOf('colSum');
    lab.form.Add('Table', 'tblEmpty');
    await new Promise(function (resolve) { setTimeout(resolve, 60); });
    return [shown, total, lab.el('tblEmpty', '.bs-grid-head').textContent];
  });
  assert.deepEqual(heads, [['Item', 'Qty', 'colSum', 'colSize', 'colDone', 'colWhen'], 26.2, 'No columns']);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a property grid shows the properties of a control and of an object of the script, each with its editor', async function (context, t) {
  const assert = t.assert;
  const page = await openForms(context, t);
  await page.evaluate(function () {
    return lab.run([
      'Class Customer',
      '    Public Name As String',
      '    Public Active As Boolean',
      '    Public Tags() As String',
      '    Private mCredit As Double',
      '    Public Property Get Credit() As Double',
      '        Credit = mCredit',
      '    End Property',
      '    Public Property Let Credit(amount As Double)',
      '        If amount < 0 Then Err.Raise 5, , "Credit cannot be less than nothing."',
      '        mCredit = amount',
      '    End Property',
      '    Public Property Get Shown() As String',
      '        Shown = Name & " (" & mCredit & ")"',
      '    End Property',
      'End Class',
      '',
      'Page Home',
      '    Public Who As Customer',
      '    TextBox txtName',
      '        Label = "Name"',
      '    End TextBox',
      '    Button btnGo',
      '        Caption = "Go"',
      '    End Button',
      '    PropertyGrid prg',
      '    End PropertyGrid',
      '',
      '    Sub Page_Load()',
      '        Set prg.Target = txtName',
      '    End Sub',
      '    Sub ShowButton()',
      '        Set prg.Target = btnGo',
      '    End Sub',
      '    Sub ShowCustomer()',
      '        Set Who = New Customer',
      '        Who.Name = "Ada"',
      '        Set prg.Target = Who',
      '    End Sub',
      '    Sub Rename()',
      '        Who.Name = "Grace"',
      '        prg.Refresh',
      '    End Sub',
      '    Sub prg_PropertyChanged(name As String, value)',
      '        If IsArray(value) Then value = Join(value, ",")',
      '        Debug.Print name & " is now " & value',
      '    End Sub',
      '    Sub prg_PropertyReset(name As String)',
      '        Debug.Print name & " is back"',
      '    End Sub',
      '    Sub prg_PropertyOpened(name As String)',
      '        Debug.Print name & " was opened"',
      '    End Sub',
      'End Page'
    ].join('\n'));
  });
  const line = function (name, inner) { return '[data-name=prg] [data-property="' + name + '"]' + (inner ? ' ' + inner : ''); };
  const prints = async function () {
    await page.waitForTimeout(80);
    return page.evaluate(function () { return lab.happened().filter(function (entry) { return /^print /.test(entry); }).map(function (entry) { return entry.slice(6); }); });
  };
  const call = function (name) {
    return page.evaluate(function (sub) { return lab.runtime.invoke(lab.form, sub, []); }, name);
  };
  await page.waitForSelector(line('Label'));

  // A control: its properties under the headings of their groups, each with the editor that fits it.
  const drawn = await page.evaluate(function () {
    var grid = lab.el('prg');
    function editor(name) {
      var input = grid.querySelector('[data-property="' + name + '"] .bs-property-value').firstElementChild;
      return input.tagName.toLowerCase() + (input.type && input.tagName === 'INPUT' ? ' ' + input.type : '');
    }
    return [
      Array.from(grid.querySelectorAll('.bs-properties-group')).map(function (g) { return g.textContent; }).sort(),
      editor('Label'), editor('Password'), grid.querySelector('[data-property="Label"] input').value,
      grid.querySelector('[data-property="Label"]').classList.contains('bs-property-set'),
      grid.querySelector('[data-property="Label"] .bs-property-reset').hidden,
      grid.querySelector('[data-property="Placeholder"] .bs-property-reset').hidden,
      !!grid.querySelector('[data-property="Name"]'), !!grid.querySelector('[data-property="Target"]')
    ];
  });
  assert.deepEqual(drawn, [['Appearance', 'Behaviour', 'Content', 'Input', 'Place'], 'input text', 'input checkbox', 'Name', true, false, true, false, false]);

  // Enter takes what was typed, Escape leaves it; the chosen property is told at the bottom.
  await page.fill(line('Label', 'input'), 'Full name');
  await page.keyboard.press('Enter');
  assert.deepEqual(await prints(), ['Label is now Full name']);
  assert.equal(await page.evaluate(function () { return lab.form.Find('txtName').Label; }), 'Full name');
  assert.match(await page.evaluate(function () { return lab.el('prg', '.bs-properties-about').textContent; }), /^Label String/);
  await page.fill(line('Placeholder', 'input'), 'not this');
  await page.keyboard.press('Escape');
  assert.deepEqual([await page.inputValue(line('Placeholder', 'input')), await page.evaluate(function () { return lab.form.Find('txtName').Placeholder; }), await prints()], ['', '', []]);

  // A tick box; a value the control refuses is said under its line; the button sets a property back.
  await page.click(line('Password', 'input'));
  assert.equal(await page.evaluate(function () { return lab.form.Find('txtName').Password; }), true);
  await page.fill(line('Width', 'input'), 'wide');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  assert.match(await page.evaluate(function () { return lab.el('prg', '[data-property="Width"] .bs-property-error').textContent; }), /Width/);
  await page.click(line('Label', '.bs-property-reset'));
  assert.deepEqual(await prints(), ['Password is now True', 'Label is back']);
  assert.deepEqual(await page.evaluate(function () {
    return [lab.form.Find('txtName').Label, lab.el('prg', '[data-property="Label"]').classList.contains('bs-property-set'), lab.el('prg', '[data-property="Label"] input').value];
  }), ['', false, '']);

  // The list follows a control that a script changes.
  await page.evaluate(function () { lab.form.Find('txtName').Label = 'By script'; });
  assert.equal(await page.inputValue(line('Label', 'input')), 'By script');

  // Another control: a property with choices gets a list.
  await call('ShowButton');
  await page.waitForSelector(line('Style', 'select'));
  await page.selectOption(line('Style', 'select'), 'danger');
  assert.deepEqual(await prints(), ['Style is now danger']);
  assert.equal(await page.evaluate(function () { return lab.form.Find('btnGo').Style; }), 'danger');

  // An object of the script: its public variables and its properties, by their types.
  await call('ShowCustomer');
  await page.waitForSelector(line('Shown', '.bs-property-text'));
  const customer = await page.evaluate(function () {
    var grid = lab.el('prg');
    return Array.from(grid.querySelectorAll('.bs-property')).map(function (node) {
      var input = node.querySelector('.bs-property-value').firstElementChild;
      var shown = input.type === 'checkbox' ? String(input.checked) : (input.tagName === 'BUTTON' ? input.textContent : input.value);
      return node.getAttribute('data-property') + ' ' + input.tagName.toLowerCase() + ' ' + shown;
    });
  });
  assert.deepEqual(customer, ['Name input Ada', 'Active input false', 'Tags textarea ', 'Credit input 0', 'Shown button Ada (0)']);
  await page.click(line('Active', 'input'));
  await page.fill(line('Tags', 'textarea'), 'a\nb');
  await page.keyboard.press('Control+Enter');
  await page.fill(line('Credit', 'input'), '12.5');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  assert.deepEqual(await page.evaluate(async function () {
    var who = lab.runtime.peek(lab.form, 'Who');
    return [lab.runtime.peek(who, 'Active'), lab.runtime.peek(who, 'Tags'), await lab.runtime.get(who, 'Credit'), lab.el('prg', '[data-property="Shown"] button').textContent];
  }), [true, ['a', 'b'], 12.5, 'Ada (12.5)']);
  assert.deepEqual(await prints(), ['Active is now True', 'Tags is now a,b', 'Credit is now 12.5']);

  // What the script's own Property Let refuses is said; what is no number is said before the script is asked.
  await page.fill(line('Credit', 'input'), '-1');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  assert.match(await page.evaluate(function () { return lab.el('prg', '[data-property="Credit"] .bs-property-error').textContent; }), /Credit cannot be less than nothing/);
  await page.fill(line('Credit', 'input'), 'much');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(function () { return lab.el('prg', '[data-property="Credit"] .bs-property-error').textContent; }), 'Enter a number.');
  await page.keyboard.press('Escape');

  // A value that cannot be changed here is clicked; Refresh reads again what the script changed.
  await page.click(line('Shown', 'button'));
  assert.deepEqual(await prints(), ['Shown was opened']);
  await call('Rename');
  await page.waitForTimeout(80);
  assert.deepEqual([await page.inputValue(line('Name', 'input')), await page.evaluate(function () { return lab.el('prg', '[data-property="Shown"] button').textContent; })], ['Grace', 'Grace (12.5)']);

  // A grid that is not enabled takes nothing.
  await page.evaluate(function () { lab.form.Find('prg').Enabled = false; });
  assert.deepEqual(await page.evaluate(function () {
    return Array.from(lab.el('prg').querySelectorAll('.bs-property-value > :first-child')).every(function (input) { return input.disabled; });
  }), true);
  assert.deepEqual(page.problems, []);
});

scenario('forms: a property grid lists the Automatable Subs of an object under Methods, and a click calls one', async function (context, t) {
  const assert = t.assert;
  for (const dark of [false, true]) {
    const page = await openForms(context, t, { dark: dark });
    await page.evaluate(function () {
      return lab.run([
        'Class Account',
        '    Public Balance As Double',
        '    Private mCount As Long',
        '    Public Property Get Count() As Long',
        '        Count = mCount',
        '    End Property',
        '    Automatable Sub AddInterest()',
        '        Balance = Balance * 2',
        '    End Sub',
        '    Private Automatable Sub Recount()',
        '        mCount = mCount + 1',
        '    End Sub',
        '    Automatable Sub Fail()',
        '        Err.Raise 5, , "Nothing to do."',
        '    End Sub',
        '    Sub Audit()',
        '    End Sub',
        'End Class',
        '',
        'Page Home',
        '    Public Who As Account',
        '    TextBox txtName',
        '        Label = "Name"',
        '    End TextBox',
        '    PropertyGrid prg',
        '    End PropertyGrid',
        '',
        '    Sub Page_Load()',
        '        Set Who = New Account',
        '        Who.Balance = 10',
        '        Set prg.Target = Who',
        '    End Sub',
        '    Sub ShowBox()',
        '        Set prg.Target = txtName',
        '    End Sub',
        '    Sub prg_MethodCalled(name As String)',
        '        Debug.Print name & " was called"',
        '    End Sub',
        'End Page'
      ].join('\n'));
    });
    const method = function (name, inner) { return '[data-name=prg] [data-method="' + name + '"]' + (inner ? ' ' + inner : ''); };
    const prints = async function () {
      await page.waitForTimeout(80);
      return page.evaluate(function () { return lab.happened().filter(function (entry) { return /^print /.test(entry); }).map(function (entry) { return entry.slice(6); }); });
    };
    await page.waitForSelector(method('AddInterest'));

    // Under the properties, the heading and one line for each Automatable Sub, a private one too, each with its button.
    const drawn = await page.evaluate(function () {
      var grid = lab.el('prg');
      var list = Array.from(grid.querySelector('.bs-properties-list').children);
      return [
        list.map(function (node) { return node.getAttribute('data-property') || node.getAttribute('data-method') || '#' + node.textContent; }),
        Array.from(grid.querySelectorAll('.bs-method .bs-method-call')).map(function (button) { return button.textContent + ' ' + button.getAttribute('aria-label'); })
      ];
    });
    assert.deepEqual(drawn, [
      ['Balance', 'Count', '#Methods', 'AddInterest', 'Recount', 'Fail'],
      ['... Call AddInterest', '... Call Recount', '... Call Fail']
    ]);
    // The button is seen, at the end of its line, in light and in dark.
    const look = await page.evaluate(function () {
      var button = lab.el('prg', '[data-method="AddInterest"] .bs-method-call').getBoundingClientRect();
      var line = lab.el('prg', '[data-method="AddInterest"]').getBoundingClientRect();
      var style = getComputedStyle(lab.el('prg', '[data-method="AddInterest"] .bs-method-call'));
      return [button.width > 10 && button.height > 10, line.right - button.right < 12, style.color !== style.backgroundColor];
    });
    assert.deepEqual(look, [true, true, true], dark ? 'dark' : 'light');

    // A click calls the Sub, and what it changed is seen in the list.
    await page.click(method('AddInterest', 'button'));
    await page.waitForFunction(function () { return lab.el('prg', '[data-property="Balance"] input').value === '20'; });
    await page.click(method('Recount', 'button'));
    await page.waitForFunction(function () { return lab.el('prg', '[data-property="Count"] button').textContent === '1'; });
    assert.deepEqual(await prints(), ['AddInterest was called', 'Recount was called']);
    assert.match(await page.evaluate(function () { return lab.el('prg', '.bs-properties-about').textContent; }), /^Recount/);

    // One that ends in an error says so under its line, and is not told as called.
    await page.click(method('Fail', 'button'));
    await page.waitForFunction(function () { return /Nothing to do/.test(lab.el('prg', '[data-method="Fail"] .bs-property-error').textContent); });
    assert.deepEqual(await prints(), []);

    // A grid that is not enabled calls nothing.
    await page.evaluate(function () { lab.form.Find('prg').Enabled = false; });
    assert.equal(await page.evaluate(function () {
      return Array.from(lab.el('prg').querySelectorAll('.bs-method-call')).every(function (button) { return button.disabled; });
    }), true);
    await page.evaluate(function () { lab.form.Find('prg').Enabled = true; });

    // A control of the palette has no methods to offer, and no heading.
    await page.evaluate(function () { return lab.runtime.invoke(lab.form, 'ShowBox', []); });
    await page.waitForSelector('[data-name=prg] [data-property="Label"]');
    assert.equal(await page.evaluate(function () { return lab.el('prg').querySelectorAll('.bs-method').length; }), 0);
    assert.deepEqual(page.problems, []);
    await page.close();
  }
});
