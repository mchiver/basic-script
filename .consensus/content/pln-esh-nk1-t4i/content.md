# Controls 3: The grid

Step 3 of "The remaining controls". When it is done, the palette has one more control, `Grid`: cells by row and column number, as in a spreadsheet, with the name, properties, methods and events WebStarter has for it. It is drawn by BasicScript, runs wherever forms run, and is laid out in the Studio's designer.

This is the largest step of the plan. `Table` and `TableColumn`, which stand on the grid, are the next step.

## What you will see

```basic
Page Home
    Grid grdSheet
        RowCount = 20
        ColumnCount = 4
        Headings = "Item, Qty, Price, Sum"
    End Grid

    Sub Page_Load()
        grdSheet.Cells(1, 1) = "Nails"
        grdSheet.Cells(1, 2) = 200
    End Sub

    Sub grdSheet_CellChanged(row As Long, column As Variant)
        Debug.Print row; column; grdSheet.Cells(row, column)
    End Sub

    Sub grdSheet_CellValidating(row As Long, column As Variant)
        If column = 2 And grdSheet.Cells(row, 2) < 0 Then grdSheet.CellErrors(row, 2) = "Not below zero."
    End Sub
End Page
```

**What a script has**

- `Cells(row, column)` reads and assigns what is in a cell, counted from 1. A cell holds text, a number, a date or True or False; what the user types that reads as a number or a date is one.
- `RowCount` and `ColumnCount`; `Headings`, the texts above the columns, separated by commas. With no headings there is no line of them.
- `Value` is the whole content as text, a line for each row with tabs between the cells, as a spreadsheet copies it. `Clear` empties the grid.
- `CurrentRow`, `CurrentColumn` and `SelectCell(row, column)`: the current cell.
- `CellErrors(row, column)` reads and assigns what is wrong with a cell. A cell with an error is marked, and the text under the grid names the first.
- `Undo` and `Redo` take back and do again what the user did.
- `VisibleRows`: how many rows are shown at most before the grid scrolls. `FrozenColumns`: how many columns stay in place when the rest is scrolled sideways.
- Events: `CellChanged(row, column)` when the user changed a cell; `CellValidating(row, column)` while it is checked, where a script may refuse it; `CurrentCellChanged(row, column)` when the user went to another cell.
- A `Grid` is an input, as a `TextBox` is: it has `Required`, `Locked`, `Validate`, `Error` and `Change`.

**What the user does**

- Goes from cell to cell with the arrows, Tab, Enter, Home, End, Page Up and Page Down; with Ctrl to the ends. Shift, or dragging with the mouse, selects a range; Ctrl+A selects all.
- Types to replace a cell, or F2 or a double click to change it; Enter takes the change, Escape leaves it. Delete empties the selected cells.
- Copies, cuts and pastes ranges, to and from a spreadsheet too. Ctrl+Z and Ctrl+Y take back and do again, up to 200 steps.
- Drags the edge of a heading to make a column wider or narrower.

**In the Studio**

- `Grid` is in the toolbox, in a group of its own, Tables. A new one is named `grd1`.
- The drawn form shows it with its rows, columns and headings. The numbers and the headings are set in the property list.
- Completion, tips and the marking of mistakes know it, `Cells(row, column)` included.

## How it is built

WebStarter's `plugins/page.grid.js` has two halves, and they come over differently.

- **What a grid holds** (its cells, the current cell and the selection, typing, the clipboard's text, undo, the errors) knows nothing of the screen. It comes over nearly as it is, into a file of its own, `forms/grid.js`, and is tested under Node. Only what a `Grid` uses comes in this step; kinds of column, formulas, totals, sorting and adding rows are the table's and come with it.
- **How it is drawn** is written new in `forms/view.js` and `forms/forms.css`, with plain HTML. As in WebStarter it draws only the rows on screen, so a grid of many thousand rows stays quick.
- **`Cells(row, column)`** is the first thing built, because it is new to the forms runtime: something a control hands out that a script both reads and assigns with places in parentheses. The engine can do this already for what a host gives it; the forms runtime learns to use it.
- **`docs/forms.md`** gains the grid, and **`forms/gallery.html`** shows it.

It is built in two parts, with a note to you between them: first what a grid holds, with a script reading and assigning cells; then how it is drawn and the Studio. There is one build log, at the end.

## What stays as it is

- The clipboard is the user's. The grid takes part when the user copies, cuts or pastes, as a text box does; a script gets no way to read or write the clipboard.
- No dependency.

## Not in this step

- `Table` and `TableColumn`: kinds of value, checks by column, formulas, totals, sorting, adding and removing rows. The next step.
- Cells that span others, colours and fonts by cell, and inserting or moving rows and columns by the user. WebStarter's grid has none of them.
- Typing cells in the designer. A grid is filled by a script or by the user of the program.

## Decided by the agent

- **Size.** In a cell of a `Layout` the grid fills the cell. Where controls follow each other it is as high as its rows need, up to `VisibleRows`, and scrolls past that, as in WebStarter.
- The file `forms/grid.js` is loaded with the other files of the forms runtime; whoever loads them by script tags adds one line. `docs/forms.md` says so.
- A column's width that the user dragged lasts while the form is shown; it is not a property of a `Grid`.
- No new dependency. Nothing is published in this step; whether the version steps is asked when it is accepted.

## How it is checked

- Root `npm test`: cells read and assigned by a script; the counts and what they refuse; `Value` there and back; the selection; typing, pasting and emptying; undo and redo; errors and `Validate`; the events in their order. All under Node with no screen.
- `npm run test:browser`: the grid drawn; the keys; a cell changed by typing, by F2 and by a double click; a range selected, copied and pasted; undo; an error shown; a column made wider; frozen columns; ten thousand rows scrolled; light and dark.
- `editor` `npm test`: a grid from the toolbox, its properties set, and a program with a grid run with F5.
- By hand: `forms/gallery.html`, and a form with a grid in the Studio.
- The whole suites once at the end.
