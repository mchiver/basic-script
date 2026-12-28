# Controls 4: The table

Step 4 of "The remaining controls". When it is done, the palette has two more types, `Table` and `TableColumn`: records in named columns, with kinds of value, checks, formulas written in BASIC, totals and sorting, with the names, properties, methods and events WebStarter has for them. A `Table` stands on the `Grid` of step 3 and is drawn by the same code.

## What you will see

```basic
Page Orders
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

    Sub Page_Load()
        tblOrders.AddRow "Nails", 200, 0.02
        tblOrders.AddRow "Hammer", 1, 12.5
        Debug.Print tblOrders.TotalOf("colSum")
    End Sub
End Page
```

**What a script has**

- A `Table` has everything a `Grid` has. Its columns are the `TableColumn`s written inside it, so `ColumnCount` and `Headings` are read only, and a column is named by its name or its number: `Cells(1, "colQty")`.
- `AddRow values...` adds a record and `RemoveRow row` removes one. `RowCount` starts at 0.
- `SortBy column, descending` shows the records in the order of a column; `SortBy ""` in the order of their row numbers. Sorting changes what is shown, not the row numbers.
- `TotalOf(column)` gives the total of a column.
- `AllowAddRows`: an empty row at the end becomes a record when the user types in it. `AllowDeleteRows`: Ctrl+Delete removes the selected rows.
- `Value` has the names of the columns as its first line, and leaves out the columns that have a formula.

**What a column has**

- `Caption`, the heading; the column's name if it is empty.
- `Kind`: Text, Number, Money, Date, Check or Choice, and `Choices` for the last. What the user types that is not of the kind is marked as wrong and kept as typed; what a script assigns that cannot be of the kind is an error in the script.
- `Required`, `Min` and `Max`: checks, said under the table as a grid says its errors. `Locked`: the user reads but does not change.
- `Formula`: a BASIC expression over the other columns of the row, such as `colQty * colPrice`. It may call the program's own functions. A column with a formula is not typed in.
- `Total`: Sum, Average, Count, Min or Max, shown in a line at the bottom.
- `NumberFormat`, in the patterns of the function `Format`; `Width` in pixels; `Align`.
- `Visible`, as every control has: a column that is not visible is not shown and still holds its values.

**What the user does**

- Everything they do in a grid.
- Clicks a heading to sort by it, again for the other way round, and a third time for no order.
- Ticks a Check cell with a click or the space bar; picks a Choice from a list; picks a Date from the browser's calendar or types it.

**In the Studio**

- `Table` and `TableColumn` are in the toolbox group Tables. A `TableColumn` is placed only in a `Table`, and a `Table` holds nothing else.
- The drawn form shows the table with its headings. A click on a heading selects that column, and its properties are in the property list.
- Completion, tips and the marking of mistakes know both types.

## How it is built

- **What a table holds** is the rest of WebStarter's `Content`, which step 3 left out and kept places for: kinds, checks, formulas, totals, sorting, adding and removing records. It goes into `forms/grid.js` and is tested under Node.
- **Formulas** are worked out by the program's own `Runtime`, as the parent plan says. A formula is compiled once into a small function of the program and run for many rows in one call. It uses only what every host can use: `load`, `link` and `call`. The engine is not changed.
- **Drawing** is added to the grid's: the line of totals, the mark of the sorted column, check boxes, the list of choices and the calendar, alignment and widths.
- **The designer** learns that a heading stands for a column, as it learned in step 1 that a caption stands for a tab.
- **`docs/forms.md`** gains both types, and **`forms/gallery.html`** shows a table.

It is built in two parts, with a note to you between them: first what a table holds, with formulas and totals worked out for a script; then the drawing and the Studio. There is one build log, at the end.

## What stays as it is

- A `Grid` behaves as it does now.
- A formula reaches nothing a script of the program could not reach.
- No dependency. The engine is not changed.

## Not in this step

- Tables bound to data, filtering, grouping, and columns the user moves or hides.
- Typing records in the designer. A table is filled by a script or by the user of the program.
- `PropertyGrid`, the last step.

## Decided by the agent

- **A formula that cannot be used**, because it is not BASIC or because formulas need each other in a circle, is an error when the form is made, and it names the column. WebStarter stops the application at its start; BasicScript has no such moment.
- **A formula that fails for one row** marks that cell and does not stop the others, as in WebStarter.
- **Money** is shown with two decimals and a separator of thousands, as WebStarter shows it; `NumberFormat` changes that.
- **In the designer** a new table has no columns and shows a line that says so. Columns are added from the toolbox onto the table.
- No new dependency. Nothing is published in this step; whether the version steps is asked when it is accepted.

## How it is checked

- Root `npm test`: each kind read from typing and from a script; the checks; formulas, with one that uses another, one that calls a function of the program, one that fails for a row and a circle; totals; sorting; adding and removing records, by script and by the user, with undo; `Value` there and back. All under Node with no screen.
- `npm run test:browser`: a table drawn; a heading clicked to sort; a check box ticked; a choice picked; a date typed; a record added in the empty row and removed with Ctrl+Delete; the line of totals following a change; light and dark.
- `editor` `npm test`: a table and its columns from the toolbox, a column selected by its heading, its properties set, and a program with a table run with F5.
- By hand: `forms/gallery.html`, and a form with a table in the Studio.
- The whole suites once at the end.
