# Forms

A form is a `Page` block in a script file: a class whose text also says which controls it holds (`docs/specs/basic-spec-designer.md`). The engine knows how to read such a block. What a control is, and which controls there are, comes from the **forms runtime**: a part of this package that lies beside the engine and is loaded only by a program that wants forms.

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

In a browser, load the five files of `forms/` with script tags after the engine's nine, in this order: `model.js`, `palette.js`, `grid.js`, `view.js`, `forms.js`. The forms runtime is then `BasicScript.forms`. A host under Node that serves the files finds their names and folder in `forms.FILES` and `forms.FOLDER` of what `require('@mchiver/basic-script/forms')` gives, and the name of the stylesheet in `forms.STYLESHEET`.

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

Twenty-two controls and the form. Their names, properties, methods and events are those of WebStarter's controls.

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
| `Tabs` | A container of tabs only: sheets one behind the other, with a row of captions to choose from. | `Current` (the name of the tab in front); events `TabChanged`, `TabClose(tab)` |
| `Tab` | A container, placed in `Tabs` only: one sheet. | `Caption`, `Marked`, `CanClose` |
| `SplitPane` | A container of two controls, with a divider between them that the user can move. | `Direction`, `Sized`, `Position`, `MinSize`; event `Resized` |
| `Label` | Text. | `Caption`, `Style` |
| `TextBox` | An input. A box the user types into. | `Text`, `Label`, `Placeholder`, `Multiline`, `Rows`, `Password`; event `Enter` |
| `NumberBox` | An input. A box for a number. | `Label`, `Placeholder`, `Min`, `Max`, `Decimals`, `Increment`, `NumberFormat` |
| `DateBox` | An input. A box for a date. | `Label`, `Min`, `Max` |
| `Button` | A command button. | `Caption`, `Style` |
| `CheckBox` | An input. A box the user ticks. | `Caption` |
| `ComboBox` | An input. A drop-down list to choose one item from. | `Label`, `List`, `ListIndex`, `ListCount`, `Text`, `AddItem`, `RemoveItem`, `Clear` |
| `ListBox` | An input. A list to choose one item from. | `List`, `ListIndex`, `ListCount`, `Text`, `AddItem`, `RemoveItem`, `Clear` |
| `Tree` | Items in branches that open and close. | `Items`, `Selected`, `Expand`, `Collapse`, `IsBranch`; events `ItemSelected(path)`, `ItemOpened(path)` |
| `Alert` | A message in a coloured box. | `Text`, `Style` |
| `PropertyGrid` | Names and values in a list, each with the editor that fits it. | `Target`, `Properties`; events `PropertyChanged(name, value)`, `PropertyReset(name)`, `PropertyOpened(name)`, `MethodCalled(name)` |
| `Grid` | An input. Cells by row and column number, as in a spreadsheet. | `Cells(row, column)`, `CellErrors(row, column)`, `Value`, `RowCount`, `ColumnCount`, `Headings`, `CurrentRow`, `CurrentColumn`, `VisibleRows`, `FrozenColumns`, `Clear`, `SelectCell`, `Undo`, `Redo`; events `CellChanged`, `CellValidating`, `CurrentCellChanged`, each with `(row, column)` |
| `Table` | A `Grid` of records in named columns. Holds `TableColumn`s only. | all of `Grid`, with `ColumnCount` and `Headings` read only; `AllowAddRows`, `AllowDeleteRows`, `AddRow`, `RemoveRow`, `SortBy`, `TotalOf` |
| `TableColumn` | A column of a `Table`, written inside it. | `Caption`, `Kind`, `Choices`, `NumberFormat`, `Align`, `Locked`, `Required`, `Min`, `Max`, `Formula`, `Total` |

The types are types of the language: `Dim box As TextBox`, `TypeOf box Is Input`, `TypeOf form Is Page`.

**Where a control sits.** In a Panel, a Row, a Column, a Composite or a form, controls follow each other in the order they are written. In a `Layout`, `Columns` and `Rows` give the sizes (`"200, *, 2*"`: pixels, shares of what is left; also `auto` and `33%`), and a control says its cell (`Cell = "B2"`, or a range, `"A1:A3"`) or its exact place (`X`, `Y`, `Width`, `Height`). A control that says neither takes the next free cell. Columns are lettered `A` to `Z`; rows are added as they are needed.


**Tabs.** The first visible tab is in front until another is chosen. A click on a caption, or the arrows, Home and End with the focus on one, bring a tab to the front and raise `TabChanged`; a script sets `Current`, which raises nothing. A tab that is not `Visible` has no caption, and one that is not `Enabled` cannot be chosen. `Marked` shows a dot after the caption. `CanClose` shows a close button; it, and Delete on the caption, raise `TabClose` with the tab's name, and the tab stays until a script removes it (`tabsMain.Remove tab`). A tab behind the others keeps what the user did in it. A tab with no `Caption` shows its name.

**Split panes.** `Position` is the size of one of the two panes, a number of pixels or a percentage such as `"30%"`; `Sized` says which, `"First"` or `"Second"`, and the other pane takes the rest. `Direction` is `"Horizontal"` (side by side) or `"Vertical"` (one above the other). The user drags the divider or moves it with the arrow keys, no further than `MinSize` leaves each pane; `Position` then has the new size, in the unit it was written in, and `Resized` is raised. To put several controls in a pane, a container goes there. With one control, or one of the two not visible, there is no divider.

**Trees.** `Items` is a list of paths, `Array("pages/about.html", "pages/index.html", "images/", "readme.txt")`. The parts of a path are the branches, so these make a branch `pages` with two items in it; a path that ends in `/` is a branch even with nothing in it. The items are shown in the order they are given, and a new tree shows its branches closed. `Selected` is the path of the selected item, or `""`; setting it opens the branches that lead to it. `Expand(path)` opens a branch and those that lead to it, `Collapse(path)` closes one, and `IsBranch(path)` says whether an item can hold others. A path the tree does not have is refused. A click selects an item and raises `ItemSelected`; a branch opens and closes by its arrow, by a double click, and by the right and left arrow keys; a double click or Enter on an item that is not a branch raises `ItemOpened`. Up, down, Home and End go to another item. What a script does raises nothing. When `Items` is set anew, the branches that were open and the item that was selected stay so if they are still there.

**Grids.** A grid has `RowCount` rows and `ColumnCount` columns, ten and five to begin with, and `Headings`, the texts above the columns, separated by commas; with no headings there is no line of them. Rows and columns are counted from 1.

- `Cells(row, column)` reads and assigns what is in a cell: `grdSheet.Cells(1, 2) = 200`. A cell holds text, a number, a date or True or False, or nothing (`IsEmpty`). What the user types that reads as a number, a date or True or False is one; anything else is text.
- `Value` is the whole content as text: a line for each row, tabs between the cells, as a spreadsheet copies it. Text that looks like a number stands in quotes, so that it comes back as text. Assigning it sets the number of rows, and makes more columns if the text has more. `Clear` empties the cells.
- `CurrentRow`, `CurrentColumn` and `SelectCell row, column` are the current cell.
- The user goes from cell to cell with the arrows, Tab, Enter, Home, End, Page Up and Page Down, with Ctrl to the ends; Shift, or dragging, selects a range, and Ctrl+A all. Typing replaces what is in a cell, F2 or a double click changes it; Enter or Tab takes the change, Escape leaves it. Delete empties the selected cells. Copy, cut and paste work on ranges, to and from a spreadsheet; one value pasted fills every selected cell. Ctrl+Z and Ctrl+Y take back and do again what the user did, up to 200 steps, as `Undo` and `Redo` do. The edge of a heading is dragged to make its column wider or narrower, for as long as the form is shown.
- When the user changes cells, `Change` is raised at once, and then for each cell `CellValidating(row, column)` and `CellChanged(row, column)`. In `CellValidating` a script refuses a cell by saying what is wrong with it: `grdSheet.CellErrors(row, column) = "Not below zero."`. The cell is then marked, with the text as its tip. `Validate` asks about every cell and, if one is wrong, goes to it and names it in `Error`, under the grid. What a script assigns raises none of these.
- `Locked` lets the user look and copy, and change nothing. `Required` wants something in at least one cell.
- `VisibleRows` is how many rows are shown at most before the grid scrolls; `FrozenColumns` how many columns stay in place when the rest is scrolled sideways. Only the rows on screen are drawn, so a grid may have very many: up to a million rows, and a thousand columns.
- The clipboard is the user's: the grid takes part when the user copies, cuts or pastes, and a script has no way to read or write it.

**Tables.** A table is a grid whose columns are the `TableColumn`s written inside it, so a column has a name, and `Cells(1, "colQty")` names it as well as `Cells(1, 2)` does. A table starts with no records.

```basic
Table tblOrders
    AllowAddRows = True
    TableColumn colItem
        Caption = "Item"
        Required = True
    End TableColumn
    TableColumn colQty
        Kind = "Number"
        Min = 0
    End TableColumn
    TableColumn colPrice
        Kind = "Money"
    End TableColumn
    TableColumn colSum
        Kind = "Money"
        Formula = "colQty * colPrice"
        Total = "Sum"
    End TableColumn
End Table
```

- `AddRow "Nails", 200, 0.02` adds a record; the values are for the columns in order, without those that have a formula. `RemoveRow row` removes one, `Clear` all, and `RowCount` can be set.
- `Kind` says what the cells of a column hold: `"Text"`, `"Number"`, `"Money"`, `"Date"`, `"Check"` (True or False, shown as a tick box) or `"Choice"` (one of `Choices`, a list of texts or one text with commas). What the user types that is not of the kind is marked and kept as typed, and its cell counts as empty. What a script assigns that cannot be of the kind is an error in the script.
- `Required`, `Min` and `Max` are checks of a column; what fails one is marked, and `Validate` names the first such cell under the table. `Locked` lets the user read a column and not change it.
- `Formula` is a BASIC expression over the other columns of the row, written with their names: `"colQty * colPrice"`. It may call the functions of the program. A column with a formula is not typed in and not assigned to. A row whose formula fails shows `#Error`, with what went wrong as its tip, and counts as empty; the other rows are worked out. A formula that cannot be used at all, because it is not BASIC or because formulas need each other in a circle, is reported once, when the table is first worked out, and names the column. Formulas are worked out after what is running has finished, so reading a cell that has one waits for it.
- `Total` is what the line at the bottom shows for a column: `"Sum"`, `"Average"`, `"Count"`, `"Min"` or `"Max"`. `TotalOf(column)` gives it to a script, the sum where `Total` is empty.
- `SortBy column, descending` shows the records in the order of a column, and `SortBy ""` in the order of their row numbers. The user clicks a heading for the same: up, down, then no order. Sorting changes what is shown; row numbers stay.
- `AllowAddRows` shows an empty row at the end, which becomes a record when the user types in it or pastes past the end. `AllowDeleteRows` lets Ctrl+Delete remove the selected rows. Both are taken back with Ctrl+Z.
- The user ticks a Check cell with a click or the space bar, picks a Choice from a list, and types a Date or picks it from the browser's calendar.
- `Caption` is the heading, the column's name if empty. `NumberFormat` shows numbers and dates in the patterns of the function `Format`; money has two decimals without one. `Align` is `"Left"`, `"Center"` or `"Right"`; without it numbers are on the right. `Width` is a number of pixels; without it the columns share what is left. A column that is not `Visible` is not shown and keeps its values.
- `Value` has the names of the columns as its first line and leaves out the columns with a formula. Assigning it puts each field in the column its first line names.
- A formula is worked out by the `Runtime` the forms runtime made. Controls made with no `Runtime` cannot work one out, and say so.

**Property grids.** `Set prgBox.Target = txtName` shows the properties of an object in a list, and what the user changes there the object has at once. The target is one of three things:

- **A control.** The properties its type declares, under the headings of their groups, with their choices and descriptions. One that is not at its usual value is written bold and has a button that sets it back.
- **An object of a class of the script.** Its public variables, and its properties that take no arguments, with the types they are declared with. A property with only `Property Get` is shown and not changed. Members that are objects, and properties that take arguments, are left out.
- **An object the program hands the script.** What it holds that is text, a number, a date, True or False, or a list of those.

```basic
Class Customer
    Public Name As String
    Public Active As Boolean
End Class

Page Home
    PropertyGrid prgBox
    End PropertyGrid

    Sub ShowCustomer(who As Customer)
        Set prgBox.Target = who
    End Sub

    Sub prgBox_PropertyChanged(name As String, value)
        Debug.Print name; " is now "; value
    End Sub
End Page
```

- True or False gets a tick box, a property with choices a list, a list or a long text a box of several lines (Ctrl+Enter takes it), and the rest a box of one line. Enter takes what was typed and Escape leaves it. A value the object refuses is said under its line, and `PropertyChanged` is raised only when the object took the value.
- A control says when it changes, so its list follows by itself. Any other object does not: the list shows it as it was when `Target` was set or the user last changed something, and `prgBox.Refresh` reads it again.
- A property of a script's object is read and assigned by running its `Property Get` and `Property Let`, so those values come a moment after the rest.
- With `Target` Nothing the list shows what `Properties` holds, for a program that keeps the values elsewhere: a list of objects, each with a `Name` and, as far as wanted, `Value`, `Type`, `Group`, `Choices`, `Editor` (`"multiline"` or `"list"`), `Description`, `IsSet`, `IsMixed`, `Text` and `IsFixed` (the text is shown and cannot be changed; a click raises `PropertyOpened`), `Error` and `CanReset`. The grid then changes nothing itself: it raises `PropertyChanged` and `PropertyReset`, and waits for a new list. A script gives objects of a class of its own with public variables of these names; `Type` is a reserved word, so there the type is that of the value.

**Methods in a property grid.** Under the properties the list has a heading **Methods**, with one line for each method of the target that is meant to be called from outside: its name, and a button `...` that calls it. So a person can set the values of an object, call its methods, and see its properties change.

```basic
Class Account
    Public Balance As Currency

    Automatable Sub AddInterest()
        Balance = Balance * 1.02
    End Sub

    Private Automatable Sub Recount()       ' in the list, and out of reach of other code
    End Sub

    Sub Audit()                             ' public, and not in the list
    End Sub
End Class
```

- **An object of a class of the script** lists its `Sub`s declared `Automatable`, whatever their access, those of its base classes first. The word is in `docs/reference/language.md`.
- **A control** lists the methods its type marks: a control type says `automatable: true` on a method that takes no parameters and gives nothing back, one of its own or one every control has. No control of the palette marks one.
- **An object the program hands the script** lists none, and neither does a list given in `Properties`.
- While a method runs its button cannot be clicked again. When it has finished the list reads the properties again, and `MethodCalled(name)` is raised. One that ends in an error says so under its line, and `MethodCalled` is not raised.
- A `Sub` of a `Page` or `Control` block is not listed: a form as `Target` is a control, and shows what its type declares.

**How high they are.** In a cell of a `Layout`, `Tabs`, a `SplitPane`, a `Tree` and a `PropertyGrid` fill the cell. A `PropertyGrid` is otherwise as high as its lines need, or as its `Height` says, and then its list scrolls. Where the others follow each other, `Tabs` is as high as its highest sheet needs, a `SplitPane` as high as its `Height` says, or 240 pixels, and a `Tree` as high as its `Height` says, or 200 pixels; items that do not fit are scrolled to. A `Grid` and a `Table` fill a cell of a `Layout` too; elsewhere they are as high as their rows, up to `VisibleRows` of them.


## For a host

- `forms.controls.create(typeName, name, properties)` makes a control or a form without a script. `forms.controls.show(form)`, `close(form)` and `isOpen(form)` are what `Show` and `Close` call.
- `forms.controls.on(what, handler)` tells of what happens: `show` and `close` (a form), `change` (a control, the property), `event` (`{ control, event, args }`), `focus` and `scroll` (a control), and `error` (an error, where it happened). Errors of event procedures go to `error`; with nobody listening they go to the console. Whoever draws forms listens here.
- `runtime.hostObjectOf(instance)` gives the control behind a form made by a script, and `forms.adopted(control)` the script object of a control that comes from a `Control` block.
- `runtime.forms` is the forms runtime of a `Runtime` that one made. A `Runtime` made with `new BasicScript.Runtime` has none.
- `forms.hold(true)` has every form that is drawn take no clicks and no keys, and `forms.hold(false)` lets them again: for while a debugger holds the program.
- **With the Studio.** A host whose `Runtime` was made by `forms.runtime(options)` needs to say nothing more: the link (`adapter.js`, or `attach` in a web page) tells the Studio that the host has forms, and holds them while the Studio holds a run. The Studio then lets its user lay the forms out, and shows the runs their event procedures start. The host draws its forms itself, in the places it gives. Connected to a host that has no forms, the Studio marks a `Page` block as the mistake that host would find in it.
- `forms.controls.define(definition, owner)` adds a control type. This is the forms runtime's own door, used for the palette. A type added through it is drawn as the type it is based on, unless a drawer is defined for it (see Forms on screen).
