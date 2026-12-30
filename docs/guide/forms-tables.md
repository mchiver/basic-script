# Tables and grids

Two controls hold many values in rows and columns. A `Grid` is a sheet of cells, as in a spreadsheet. A `Table` is a list of records, with a named column for each field. A person works in both as in a spreadsheet: arrows, typing, copy and paste, undo.

![The sample forms/invoice: a table whose last column is worked out, with totals at the bottom](../images/form-invoice.png)

## A table

A table's columns are written inside it, each a `TableColumn`.

```vb forms
Option Explicit

Page Invoice
    Title = "Invoice"

    Table tblLines
        AllowAddRows = True
        AllowDeleteRows = True

        TableColumn colItem
            Caption = "Item"
            Required = True
        End TableColumn
        TableColumn colQty
            Caption = "Quantity"
            Kind = "Number"
            Min = 0
        End TableColumn
        TableColumn colPrice
            Caption = "Price"
            Kind = "Money"
        End TableColumn
        TableColumn colSum
            Caption = "Sum"
            Kind = "Money"
            Formula = "colQty * colPrice"
            Total = "Sum"
        End TableColumn
    End Table

    Button btnCheck
        Caption = "Check"
    End Button
    Label lblSaid
        Caption = ""
    End Label

    Sub Page_Load()
        tblLines.AddRow "Nails", 200, 0.02
        tblLines.AddRow "Hammer", 1, 12.5
    End Sub

    Sub btnCheck_Click()
        If Not tblLines.Validate() Then Exit Sub
        lblSaid.Caption = tblLines.RowCount & " lines, " & Format(tblLines.TotalOf("colSum"), "0.00") & " in all"
    End Sub
End Page
```

What a column says:

- **`Kind`**: what its cells hold. `"Text"`, `"Number"`, `"Money"`, `"Date"`, `"Check"` (a tick box) or `"Choice"` (one of `Choices`).
- **`Required`, `Min`, `Max`**: checks. What fails one is marked.
- **`Formula`**: a BASIC expression over the other columns of the row, by their names. A column with a formula is worked out and cannot be typed in. A formula may call functions of the program.
- **`Total`**: what the line at the bottom shows for the column: `"Sum"`, `"Average"`, `"Count"`, `"Min"` or `"Max"`.
- **`Locked`**: a person can read the column and not change it.

`AllowAddRows` shows an empty row at the end that becomes a record when a person types in it, and `AllowDeleteRows` lets Ctrl+Delete remove the selected rows.

## Working with a table in code

| To do this | Write |
| --- | --- |
| Add a record | `tblLines.AddRow "Nails", 200, 0.02`: the values for the columns in order, without those that have a formula. |
| Remove one, or all | `tblLines.RemoveRow 2`, `tblLines.Clear` |
| Read and assign a cell | `tblLines.Cells(1, "colQty")`, by the column's name or its number. Rows count from 1. |
| How many records | `tblLines.RowCount` |
| A column's total | `tblLines.TotalOf("colSum")` |
| The current cell | `tblLines.CurrentRow`, `tblLines.CurrentColumn`, `tblLines.SelectCell 1, 2` |
| Sort | `tblLines.SortBy "colItem"`, and `tblLines.SortBy ""` for the order of the row numbers. |

Sorting changes what is shown; row numbers stay. A person sorts with a click on a heading.

## A grid

A `Grid` has rows and columns by number, and `Headings`.

```vb forms
Option Explicit

Page Costs
    Title = "Costs"

    Grid grdCosts
        RowCount = 4
        ColumnCount = 4
        Headings = "Cost, January, February, March"
        FrozenColumns = 1
    End Grid

    Label lblTotal
        Caption = ""
    End Label

    Private Sub Work()
        Dim row As Long, column As Long, total As Double, value As Variant
        For row = 1 To grdCosts.RowCount
            For column = 2 To grdCosts.ColumnCount
                value = grdCosts.Cells(row, column)
                If IsNumeric(value) And Not IsEmpty(value) Then total = total + value
            Next
        Next
        lblTotal.Caption = "Total: " & Format(total, "0.00")
    End Sub

    Sub Page_Load()
        grdCosts.Cells(1, 1) = "Rent"
        grdCosts.Cells(1, 2) = 900
        grdCosts.Cells(1, 3) = 900
        grdCosts.Cells(2, 1) = "Power"
        grdCosts.Cells(2, 2) = 85.5
        Work
    End Sub

    ' A check of the script's own: asked for each cell a person changed.
    Sub grdCosts_CellValidating(row As Long, column As Long)
        Dim value As Variant
        value = grdCosts.Cells(row, column)
        If column = 1 Or IsEmpty(value) Then Exit Sub
        If Not IsNumeric(value) Then
            grdCosts.CellErrors(row, column) = "An amount is a number."
        ElseIf value < 0 Then
            grdCosts.CellErrors(row, column) = "Not below zero."
        End If
    End Sub

    Sub grdCosts_CellChanged(row As Long, column As Long)
        Work
    End Sub
End Page
```

- **`Cells(row, column)`** reads and assigns a cell. A cell holds text, a number, a date, True or False, or nothing. What a person types that reads as a number or a date is one.
- **`CellValidating(row, column)`** is raised for each cell a person changed. A script refuses the cell by saying what is wrong: `CellErrors(row, column) = "..."`. The cell is then marked.
- **`CellChanged(row, column)`** is raised after it. What a script assigns raises neither.
- **`Value`** is the whole content as text, a line for each row with tabs between the cells, as a spreadsheet copies it.
- **`Undo`** and **`Redo`** take back and do again what a person did, as Ctrl+Z and Ctrl+Y do.

## Which to use

Use a `Table` when every row is a record of the same kind: lines of an invoice, people, tasks. The columns then carry the kinds, the checks, the formulas and the totals. Use a `Grid` when the cells are free: a sheet a person fills as they like.

## Where to go from here

- [Several forms](forms-several.md): dialogs, and controls of your own.
- [`forms/invoice`](../../samples/forms/invoice), [`forms/sheet`](../../samples/forms/sheet) and [`forms/address-book`](../../samples/forms/address-book) are built on tables and grids.
