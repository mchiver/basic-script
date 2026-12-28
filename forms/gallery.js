/*
 * The page of controls (forms/gallery.html): every control type of the default palette, drawn,
 * with its properties to change and its events listed as they are raised; and below them a
 * form written in BasicScript that can be changed and run. The page is opened straight from
 * the folder, with no server. It is for looking at the controls, and is no part of a program.
 */
(function () {
  'use strict';

  var F = BasicScript.forms;

  /** What is shown of each type: the properties of the sample, and for a container what it holds. */
  var SAMPLES = {
    FormPage: { Title: 'A form', controls: [{ type: 'Label', name: 'lblOn', Caption: 'A form holds controls, and has a title.' }] },
    Panel: { Caption: 'A panel', controls: [{ type: 'Label', name: 'lblIn', Caption: 'Inside the panel.' }, { type: 'Button', name: 'btnIn', Caption: 'A button' }] },
    Row: { controls: [
      { type: 'Column', name: 'colLeft', Width: 4, controls: [{ type: 'Alert', name: 'altLeft', Text: 'Width = 4', Style: 'secondary' }] },
      { type: 'Column', name: 'colRight', controls: [{ type: 'Alert', name: 'altRight', Text: 'the rest', Style: 'secondary' }] }
    ] },
    Column: { Width: 6, controls: [{ type: 'Alert', name: 'altIn', Text: 'A column of a row', Style: 'secondary' }] },
    Composite: { controls: [{ type: 'TextBox', name: 'txtIn', Label: 'Its own text box' }, { type: 'Button', name: 'btnIn', Caption: 'Its own button', Style: 'outline-primary' }] },
    Layout: { Columns: '120, *, *', controls: [
      { type: 'Alert', name: 'altA', Text: 'A1', Style: 'secondary' },
      { type: 'Alert', name: 'altWide', Text: 'B1:C1', Cell: 'B1:C1', Style: 'secondary' },
      { type: 'Alert', name: 'altNext', Text: 'next free', Style: 'secondary' },
      { type: 'Button', name: 'btnExact', Caption: 'X = 70%, Y = 60', X: '70%', Y: 60 }
    ] },
    Tabs: { controls: [
      { type: 'Tab', name: 'tabFirst', Caption: 'First', controls: [{ type: 'Label', name: 'lblFirst', Caption: 'The sheet of the first tab.' }] },
      { type: 'Tab', name: 'tabSecond', Caption: 'Second', Marked: true, controls: [{ type: 'TextBox', name: 'txtSecond', Label: 'What is typed here stays while the tab is behind' }] },
      { type: 'Tab', name: 'tabThird', Caption: 'Closes', CanClose: true, controls: [{ type: 'Label', name: 'lblThird', Caption: 'Its close button raises TabClose.' }] }
    ] },
    Tab: { Caption: 'A tab', controls: [{ type: 'Label', name: 'lblIn', Caption: 'One sheet of a Tabs control.' }] },
    SplitPane: { Position: '35%', Height: 140, controls: [
      { type: 'Alert', name: 'altFirst', Text: 'Position = 35%', Style: 'secondary' },
      { type: 'Alert', name: 'altSecond', Text: 'the rest; drag the divider', Style: 'secondary' }
    ] },
    Label: { Caption: 'Some text' },
    TextBox: { Label: 'Name', Placeholder: 'Type here' },
    NumberBox: { Label: 'Amount', Value: 1234.5, NumberFormat: '#,##0.00' },
    DateBox: { Label: 'When' },
    Button: { Caption: 'Press' },
    CheckBox: { Caption: 'Tick me' },
    ComboBox: { Label: 'Colour', List: ['red', 'green', 'blue'] },
    ListBox: { List: ['one', 'two', 'three'] },
    Tree: { Items: ['pages/about.html', 'pages/index.html', 'pages/blog/first.html', 'images/', 'readme.txt'], Selected: 'pages/index.html', Height: 150 },
    Alert: { Text: 'Something to know.' },
    PropertyGrid: { Height: 280 },
    Grid: { RowCount: 30, ColumnCount: 4, VisibleRows: 6, Headings: 'Item, Qty, Price, When', Value: 'Nails\t200\t0.05\t2026-12-27\nScrews\t150\t0.08\t2026-12-28\nGlue\t3\t4.5\t' },
    Table: { AllowAddRows: true, AllowDeleteRows: true, VisibleRows: 6, controls: [
      { type: 'TableColumn', name: 'colItem', Caption: 'Item', Required: true },
      { type: 'TableColumn', name: 'colQty', Caption: 'Qty', Kind: 'Number', Min: 0, Width: 80 },
      { type: 'TableColumn', name: 'colPrice', Caption: 'Price', Kind: 'Money', Width: 100 },
      { type: 'TableColumn', name: 'colSum', Caption: 'Sum', Kind: 'Money', Formula: 'colQty * colPrice', Total: 'Sum', Width: 100 },
      { type: 'TableColumn', name: 'colWhen', Caption: 'When', Kind: 'Date' },
      { type: 'TableColumn', name: 'colSize', Caption: 'Size', Kind: 'Choice', Choices: 'Small, Medium, Large' },
      { type: 'TableColumn', name: 'colDone', Caption: 'Done', Kind: 'Check', Width: 70 }
    ], Value: 'colItem\tcolQty\tcolPrice\tcolWhen\tcolSize\tcolDone\nNails\t200\t0.02\t2026-12-27\tSmall\tTrue\nHammer\t1\t12.5\t2026-12-28\tLarge\tFalse\nGlue\t3\t4.5\t\tMedium\t' },
    TableColumn: { Caption: 'A column', Kind: 'Number', Total: 'Sum' }
  };

  /** What stands beside a sample on its card. The property grid shows and changes the properties of the control beside it. */
  var BESIDE = {
    PropertyGrid: { type: 'TextBox', name: 'txtTarget', Label: 'Name', Placeholder: 'My properties are in the list' }
  };

  var PROGRAM = [
    'Option Explicit',
    '',
    'Class Counter',
    '    Public Count As Long',
    '    Public Amount As Long',
    '',
    '    Automatable Sub Increase()',
    '        Count = Count + Amount',
    '    End Sub',
    '',
    '    Automatable Sub Clear()',
    '        Count = 0',
    '    End Sub',
    'End Class',
    '',
    'Control NoteBox',
    '    TextBox txtNote',
    '        Label = "Note"',
    '        Placeholder = "Write a note"',
    '    End TextBox',
    '',
    '    Public Function Take() As String',
    '        Take = txtNote.Text',
    '        txtNote.Text = ""',
    '        txtNote.SetFocus',
    '    End Function',
    'End Control',
    '',
    'Page Notes',
    '    Title = "Notes"',
    '    NoteBox boxNew',
    '    End NoteBox',
    '    Button btnAdd',
    '        Caption = "Add"',
    '    End Button',
    '    ListBox lstNotes',
    '    End ListBox',
    '    Button btnRemove',
    '        Caption = "Remove"',
    '        Style = "outline-danger"',
    '        Enabled = False',
    '    End Button',
    '    PropertyGrid prgCounter',
    '    End PropertyGrid',
    '',
    '    Sub Page_Load()',
    '        \' An object of a class, with its values and the Subs it declares Automatable.',
    '        Dim counter As Counter',
    '        Set counter = New Counter',
    '        counter.Amount = 5',
    '        Set prgCounter.Target = counter',
    '    End Sub',
    '',
    '    Sub prgCounter_MethodCalled(name As String)',
    '        Debug.Print "called " & name',
    '    End Sub',
    '',
    '    Sub btnAdd_Click()',
    '        Dim note As String',
    '        note = boxNew.Take()',
    '        If note = "" Then Exit Sub',
    '        lstNotes.AddItem note',
    '        Title = "Notes (" & lstNotes.ListCount & ")"',
    '        Debug.Print "added " & note',
    '    End Sub',
    '',
    '    Sub lstNotes_Click()',
    '        btnRemove.Enabled = lstNotes.ListIndex >= 0',
    '    End Sub',
    '',
    '    Sub btnRemove_Click()',
    '        lstNotes.RemoveItem lstNotes.ListIndex',
    '        btnRemove.Enabled = False',
    '        Title = "Notes (" & lstNotes.ListCount & ")"',
    '    End Sub',
    'End Page',
    ''
  ].join('\n');

  function make(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  /* ---- One card for each control type ---------------------------------------- */

  var forms = F.create();
  // The formulas of a table are worked out by a Runtime, so the samples have one.
  forms.runtime({});
  var cards = [];          // { form, control, refresh, said }

  /** A property's value as its editor shows it. */
  function shown(control, property) {
    var value = control[property.name];
    if (value === undefined || value === null) return '';
    if (value instanceof Date) return F.isoDate(value);
    if (Array.isArray(value)) return value.join(', ');
    return value;
  }

  /** The editor of one property: a tick, a choice, or a box to type in. */
  function editorOf(control, property, complain) {
    var isTick = property.type === 'Boolean';
    var editor = make(property.choices ? 'select' : 'input');
    if (isTick) editor.type = 'checkbox';
    (property.choices || []).forEach(function (choice) { editor.appendChild(make('option', '', choice)); });

    function read() {
      if (isTick) return editor.checked;
      if (property.type !== 'Array') return editor.value;
      return editor.value.trim() === '' ? [] : editor.value.split(',').map(function (item) { return item.trim(); });
    }

    editor.addEventListener(isTick || property.choices ? 'change' : 'input', function () {
      try {
        control[property.name] = read();
        complain('');
      } catch (error) {
        complain(error.message);
      }
    });
    editor.refresh = function () {
      if (document.activeElement === editor) return;
      if (isTick) editor.checked = !!control[property.name];
      else editor.value = shown(control, property);
    };
    return editor;
  }

  function card(type) {
    var about = forms.controls.describe(type.name);
    var isForm = forms.controls.interfaces.isA(type.name, 'Page');
    var name = 'sample' + type.name;
    var sample = Object.assign({ type: type.name, name: name }, SAMPLES[type.name]);
    var form;
    if (isForm) form = forms.controls.create(type.name, name, SAMPLES[type.name]);
    else if (about.placedIn && about.placedIn.length) form = forms.controls.create('FormPage', 'holder' + type.name, { ShowTitle: false, controls: [{ type: about.placedIn[0], name: 'holder', controls: [sample] }] });
    else form = forms.controls.create('FormPage', 'holder' + type.name, { ShowTitle: false, controls: BESIDE[type.name] ? [BESIDE[type.name], sample] : [sample] });
    var control = isForm ? form : form.Find(name);
    if (BESIDE[type.name]) control.Target = form.Find(BESIDE[type.name].name);

    var element = make('section', 'card');
    element.id = 'type-' + type.name;
    element.appendChild(make('h2', '', type.name));
    element.appendChild(make('p', 'about', about.description));
    var place = element.appendChild(make('div', 'place'));
    var said = element.appendChild(make('p', 'said'));
    var table = element.appendChild(make('div', 'properties'));
    var events = element.appendChild(make('ol', 'events'));
    events.title = 'The events raised, the latest first';

    function complain(message) {
      said.textContent = message;
    }

    var editors = [];
    about.properties.forEach(function (property) {
      if (property.readOnly || property.type === 'Object' || property.name === 'Tag') return;
      if (property.group === 'Place' && !(SAMPLES[type.name] && property.name in SAMPLES[type.name])) return;
      var row = table.appendChild(make('label', 'property'));
      row.appendChild(make('span', '', property.name));
      row.title = property.description || '';
      editors.push(row.appendChild(editorOf(control, property, complain)));
    });

    F.draw(form, place);
    var entry = {
      form: form,
      holds: function (other) {
        for (var current = other; current; current = current.Container) if (current === form) return true;
        return false;
      },
      refresh: function () { editors.forEach(function (editor) { editor.refresh(); }); },
      raised: function (line) {
        events.insertBefore(make('li', '', line), events.firstChild);
        while (events.children.length > 6) events.removeChild(events.lastChild);
      },
      complain: complain
    };
    entry.refresh();
    cards.push(entry);
    return element;
  }

  function cardOf(control) {
    return cards.find(function (entry) { return entry.holds(control); });
  }

  forms.controls.on('change', function (control) {
    var entry = cardOf(control);
    if (entry) entry.refresh();
  });
  forms.controls.on('event', function (e) {
    var entry = cardOf(e.control);
    if (entry) entry.raised(e.control.Name + '_' + e.event + (e.args.length ? '(' + e.args.join(', ') + ')' : ''));
  });
  forms.controls.on('error', function (error) {
    console.error(error);
  });

  var list = document.getElementById('types');
  forms.controls.types().forEach(function (type) { list.appendChild(card(type)); });

  /* ---- A form written in BasicScript -------------------------------------------- */

  var source = document.getElementById('source');
  var place = document.getElementById('program-place');
  var output = document.getElementById('output');
  var running = null;      // the forms runtime of the program that is shown

  function say(line, isError) {
    var item = output.appendChild(make('div', isError ? 'error' : '', line));
    item.scrollIntoView({ block: 'nearest' });
  }

  /** Compiles the text, makes its first Page block and shows it in the place below the text. */
  async function run() {
    place.textContent = '';
    output.textContent = '';
    running = F.create({ place: function () { return place; } });
    running.controls.on('error', function (error, context) { say((error.message || String(error)) + (context ? '  (' + context + ')' : ''), true); });
    try {
      var runtime = running.runtime({ maxSteps: 1000000, host: { print: function (line) { say(line, false); } } });
      runtime.load(BasicScript.compile(source.value, { name: 'Notes.bas' }));
      await runtime.run();
      var page = runtime.designerClasses().find(function (item) { return item.kind === 'Page'; });
      if (!page) {
        say('The text has no Page block.', true);
        return;
      }
      runtime.hostObjectOf(await runtime.create(page.name, [])).Show();
    } catch (error) {
      var errors = error.errors || [error];
      errors.forEach(function (e) { say((e.line ? 'Line ' + e.line + ': ' : '') + e.message, true); });
    }
  }

  source.value = PROGRAM;
  document.getElementById('run').addEventListener('click', run);
  run();
})();
