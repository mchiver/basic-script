# Forms

A form is a `Page` block in a script file: a class whose text also says which controls it holds (`docs/basic-spec-designer.md`). The engine knows how to read such a block. What a control is, and which controls there are, comes from the **forms runtime**: a part of this package that lies beside the engine and is loaded only by a program that wants forms.

The forms runtime also draws a form, with plain HTML, in a place of a page that it is given. Where it is given none, as under Node, a form still exists and works as far as its code goes: its controls are there, their properties can be read and set, their events can be raised, and its event procedures run.

To see every control, open `forms/gallery.html` in a browser, straight from the folder.


## Turning forms on

Under Node:

```js
const BasicScript = require('@mchiver/basic-script');
const forms = require('@mchiver/basic-script/forms').create();
const runtime = forms.runtime({ maxSteps: 1000000 });

runtime.load(BasicScript.compile(text, { name: 'Home.bas' }));
await runtime.run();
```

- `forms.runtime(options)` makes the `BasicScript.Runtime` of the program. The options are those of a `Runtime`, and everything the program gives still counts: its `globals` and `hostClasses` as they are, and its `resolveHostClass` and `resolveType` are asked for every name that is not a control.
- One forms runtime serves one `Runtime`.
- `forms.controls` is the list of control types and the place where forms are made, shown and closed.
- `forms.known()` describes the controls as plain data, in the form the Studio's language service takes.

In a browser, load the four files of `forms/` with script tags after the engine's nine, in this order: `model.js`, `palette.js`, `view.js`, `forms.js`. The forms runtime is then `BasicScript.forms`. A host under Node that serves the files finds their names and folder in `forms.FILES` and `forms.FOLDER` of what `require('@mchiver/basic-script/forms')` gives, and the name of the stylesheet in `forms.STYLESHEET`.

A program with a `Page` or `Control` block that is run by a `Runtime` with no forms runtime is refused when it is linked: `A Page block needs a base class, and this host names none for Page blocks; add Inherits`.


## Forms on screen

Whoever runs the program gives the forms runtime one thing: a place for each form, an element of a page.

```html
<link rel="stylesheet" href="forms/forms.css">
<div id="forms"></div>
```

```js
const forms = BasicScript.forms.create({
  place: function (form) { return document.getElementById('forms'); }
});
const runtime = forms.runtime({ maxSteps: 1000000 });
```

- `Show` draws the form in its place, and `Close` takes it away. The place is asked for when a form opens. Where the function gives nothing, the form is not drawn.
- `shown: function (form, isModal)` and `closed: function (form)`, given beside `place`, are called after each `Show` and when a form has closed: for a program that gives each form a window, or wants to know when the last form is gone.
- `form.Show vbModal` shows the form in front of the others, which cannot be used until it is closed; the statement after it runs then.
- A property a script sets is seen at once. What a person does goes to the control: typing sets its value and raises `Change`, and a click, a double click, a key, getting and losing the focus raise their events. Leaving an input that was changed checks it, and what is wrong is shown beside it.
- The look is `forms/forms.css`, which the page links: plain, and light or dark as the computer is set; an element around the form that has `data-theme="light"` or `"dark"` decides instead. Every rule of it is under the class of a form's element, `bs-form`, so the page and the form do not restyle each other. Its colours are variables that a page may set on `.bs-form`.
- `forms.viewOf(form)` gives the view of a form that is on screen: `view.element`, `view.elementOf(control)`, `view.controlAt(node)`, `view.rectOf(control)`.
- `BasicScript.forms.draw(form, place)` draws any form in any place and gives its view; `view.remove()` takes it away. With `{ design: true }` the form is drawn for a designer: nothing on it can be used and no event is raised.
- How a control type is drawn is said with `BasicScript.forms.drawers.define(typeName, function (control, view) { ... })`; the head of `forms/view.js` says what the function gives. A type that says nothing is drawn as the type it is based on.

The Studio lays a form out with the mouse (`editor/README.md`): it draws the block's controls this way, for a designer, and writes what is done into the text. A control type may say how the names of new controls of it begin, with `prefix` in its `designer` part.

The forms runtime makes no windows: a program that wants each form in a window of its own makes them, and gives their pages as the places. The Studio does that when it runs a program (`editor/README.md`).


## A form

```basic
Option Explicit

Page Home
    Title = "Notes"
    Panel pnlEditor
        Caption = "Editor"
        TextBox txtNote
            Label = "Note"
            Rows = 4
        End TextBox
        Button btnSave
            Caption = "Save"
        End Button
    End Panel

    Private saves As Long

    Sub btnSave_Click()
        saves = saves + 1
        Title = "Saved " & saves & " times: " & txtNote.Text
    End Sub

    Sub Page_Load()
        txtNote.SetFocus
    End Sub
End Page
```

- A `Page` block stands on `FormPage`. A form is made with `New`, by a script (`Set form = New Home`) or by the host (`await runtime.create('Home', [])`).
- Every control of a form is a member of the form: `btnSave`, `txtNote`. Names are unique on a form, whatever holds the control.
- `controlName_Event` is the procedure for an event of a control, `Page_Event` for one of the form itself.
- `Show` opens the form and raises `Load`; `Close` raises `Unload`. `Show` on a form that is open raises nothing. Event procedures are joined to the form once it is made, so `Page_Load` could not hear a `Show` written in the form's own `Sub New`: that `Show` is refused with a runtime error. Make the form, then show it from outside: `Set frm = New Home`, `frm.Show`.
- A script can add and remove controls while it runs: `Add("Label", "lblNote")`, `Remove "lblNote"`. A control added this way is reached through the form (`Me.lblNote`, `form.lblNote`), since its name is not in the text.
- What a control refuses is a runtime error of the statement, number 440, with a message that names the control and the property: `btnSave.Style must be one of primary, secondary, ...`. A member that does not exist is error 438.

A `Control` block stands on `Composite` and becomes a control type that forms can hold. What is inside it belongs to it, not to the form, so two of them on one form do not clash:

```basic
Control AddressBox
    TextBox txtStreet
        Label = "Street"
    End TextBox

    Public Function Street() As String
        Street = txtStreet.Text
    End Function
End Control

Page Customer
    AddressBox addrHome
    End AddressBox
    AddressBox addrWork
    End AddressBox
End Page
```


## The palette

Fourteen controls and the form. Their names, properties, methods and events are those of WebStarter's controls.

**Every control** has:

| | |
| --- | --- |
| Properties | `Name`, `Type`, `Parent` (the form, or the Composite it is in), `Container` (what holds it), all read-only; `Visible`, `Enabled`, `ToolTip`, `Tag`, `TabStop`; `Cell`, `X`, `Y`, `Width`, `Height` (where it sits, read by a Layout); `InDesignTime`, read-only |
| Methods | `SetFocus`, `Refresh`, `ScrollIntoView` |
| Events | `Click`, `DblClick`, `GotFocus`, `LostFocus`, `KeyDown(key, modifiers)` |

**Every container** also has `Controls` (read-only), `Add(type, name, [properties])`, `Remove(name)`, `Find(name)` and `Validate()`, which checks every input inside it and goes to the first that is wrong.

**Every input** also has `Value`, `Locked`, `Required`, `Error`, `Modified` (read-only), `Reset`, `Validate()`, and the events `Change` and `Validating`.

| Type | What it is | Its own members |
| --- | --- | --- |
| `FormPage` | A form: a container. The type a `Page` block stands on. | `Title`, `ShowTitle`, `Show`, `Close`; events `Load`, `Unload` |
| `Panel` | A container. Groups controls, optionally in a bordered box with a caption. | `Caption`, `Border` |
| `Row` | A container. Lays its controls out side by side. | |
| `Column` | A container, placed in a `Row` only. `Width` is in twelfths of the row; 0 shares the space evenly. | |
| `Composite` | A container whose controls are its own members. The type a `Control` block stands on. | |
| `Layout` | A container of columns and rows. Its controls fill cells (`Cell`), or have an exact place (`X`, `Y`, `Width`, `Height`). | `Columns`, `Rows`, `Stack` |
| `Label` | Text. | `Caption`, `Style` |
| `TextBox` | An input. A box the user types into. | `Text`, `Label`, `Placeholder`, `Multiline`, `Rows`, `Password`; event `Enter` |
| `NumberBox` | An input. A box for a number. | `Label`, `Placeholder`, `Min`, `Max`, `Decimals`, `Increment`, `NumberFormat` |
| `DateBox` | An input. A box for a date. | `Label`, `Min`, `Max` |
| `Button` | A command button. | `Caption`, `Style` |
| `CheckBox` | An input. A box the user ticks. | `Caption` |
| `ComboBox` | An input. A drop-down list to choose one item from. | `Label`, `List`, `ListIndex`, `ListCount`, `Text`, `AddItem`, `RemoveItem`, `Clear` |
| `ListBox` | An input. A list to choose one item from. | `List`, `ListIndex`, `ListCount`, `Text`, `AddItem`, `RemoveItem`, `Clear` |
| `Alert` | A message in a coloured box. | `Text`, `Style` |

The types are types of the language: `Dim box As TextBox`, `TypeOf box Is Input`, `TypeOf form Is Page`.

**Where a control sits.** In a Panel, a Row, a Column, a Composite or a form, controls follow each other in the order they are written. In a `Layout`, `Columns` and `Rows` give the sizes (`"200, *, 2*"`: pixels, shares of what is left; also `auto` and `33%`), and a control says its cell (`Cell = "B2"`, or a range, `"A1:A3"`) or its exact place (`X`, `Y`, `Width`, `Height`). A control that says neither takes the next free cell. Columns are lettered `A` to `Z`; rows are added as they are needed.


## For a host

- `forms.controls.create(typeName, name, properties)` makes a control or a form without a script. `forms.controls.show(form)`, `close(form)` and `isOpen(form)` are what `Show` and `Close` call.
- `forms.controls.on(what, handler)` tells of what happens: `show` and `close` (a form), `change` (a control, the property), `event` (`{ control, event, args }`), `focus` and `scroll` (a control), and `error` (an error, where it happened). Errors of event procedures go to `error`; with nobody listening they go to the console. Whoever draws forms listens here.
- `runtime.hostObjectOf(instance)` gives the control behind a form made by a script, and `forms.adopted(control)` the script object of a control that comes from a `Control` block.
- `runtime.forms` is the forms runtime of a `Runtime` that one made. A `Runtime` made with `new BasicScript.Runtime` has none.
- `forms.hold(true)` has every form that is drawn take no clicks and no keys, and `forms.hold(false)` lets them again: for while a debugger holds the program.
- **With the Studio.** A host whose `Runtime` was made by `forms.runtime(options)` needs to say nothing more: the link (`adapter.js`, or `attach` in a web page) tells the Studio that the host has forms, and holds them while the Studio holds a run. The Studio then lets its user lay the forms out, and shows the runs their event procedures start. The host draws its forms itself, in the places it gives. Connected to a host that has no forms, the Studio marks a `Page` block as the mistake that host would find in it.
- `forms.controls.define(definition, owner)` adds a control type. This is the forms runtime's own door, used for the palette. A type added through it is drawn as the type it is based on, unless a drawer is defined for it (see Forms on screen).
