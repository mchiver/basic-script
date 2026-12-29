' Sheet.bas: a small spreadsheet for a household's costs. The grid does the typing,
' the selecting, copy and paste and undo; the script checks the cells and adds them up.
Option Explicit

Page Sheet
    Title = "Costs"

    Label lblWhere
        Caption = "Type into the cells. Select with Shift, copy and paste as in a spreadsheet."
    End Label

    ' A Grid has cells by row and column, both counted from 1.
    Grid grdCosts
        Headings = "Item, January, February, March"
        RowCount = 6
        ColumnCount = 4
        FrozenColumns = 1               ' the items stay in place when the rest scrolls sideways
    End Grid

    Alert altTotals
        Text = ""
        Style = "info"
    End Alert

    Row rowButtons
        Column colUndo
            Button btnUndo
                Caption = "Undo"
                Style = "secondary"
            End Button
        End Column
        Column colRedo
            Button btnRedo
                Caption = "Redo"
                Style = "secondary"
            End Button
        End Column
        Column colCheck
            Button btnCheck
                Caption = "Check"
            End Button
        End Column
        Column colText
            Button btnText
                Caption = "Print as text"
                Style = "secondary"
            End Button
        End Column
    End Row

    Sub Page_Load()
        Dim row As Long, month As Long, line, fields
        row = 1
        For Each line In Array("Rent;700;700;700", "Food;310;285;330", "Heating;120;140;90")
            fields = Split(line, ";")
            ' Cells(row, column) reads and assigns one cell. What a script assigns raises no event.
            grdCosts.Cells(row, 1) = fields(0)
            For month = 1 To 3
                grdCosts.Cells(row, month + 1) = CLng(fields(month))
            Next
            row = row + 1
        Next
        Total
    End Sub

    ' Raised for each cell a person changed, before CellChanged. A script refuses a cell
    ' by saying what is wrong with it: the cell is marked, with the text as its tip.
    Sub grdCosts_CellValidating(row As Long, column As Long)
        Dim value
        value = grdCosts.Cells(row, column)
        If column = 1 Or IsEmpty(value) Then Exit Sub
        If Not IsNumeric(value) Then
            grdCosts.CellErrors(row, column) = "An amount is a number."
        ElseIf value < 0 Then
            grdCosts.CellErrors(row, column) = "Not below zero."
        End If
    End Sub

    ' Raised after a person changed a cell, also by pasting, Delete, Undo and Redo.
    Sub grdCosts_CellChanged(row As Long, column As Long)
        Total
    End Sub

    Sub grdCosts_CurrentCellChanged(row As Long, column As Long)
        ' Chr(64 + 1) is "A": the name a spreadsheet gives the cell.
        lblWhere.Caption = Chr(64 + column) & row & ": " & grdCosts.Cells(row, column)
    End Sub

    ' Undo and Redo do what Ctrl+Z and Ctrl+Y do: they take back what a person did, not what the script did.
    Sub btnUndo_Click()
        grdCosts.Undo
    End Sub

    Sub btnRedo_Click()
        grdCosts.Redo
    End Sub

    ' Validate asks about every cell, goes to the first that is wrong, and names it under the grid.
    Sub btnCheck_Click()
        If grdCosts.Validate() Then lblWhere.Caption = "Every amount is in order."
    End Sub

    ' Value is the whole content as text, a line for each row with tabs between the cells.
    Sub btnText_Click()
        Debug.Print Replace(grdCosts.Value, vbTab, " | ")
    End Sub

    Private Sub Total()
        Dim row As Long, month As Long, sum As Double, value, text As String
        For month = 1 To 3
            sum = 0
            For row = 1 To grdCosts.RowCount
                value = grdCosts.Cells(row, month + 1)
                If IsNumeric(value) And Not IsEmpty(value) Then sum = sum + value
            Next
            text = text & Choose(month, "January ", ", February ", ", March ") & Format(sum, "#,##0.00")
        Next
        altTotals.Text = text
    End Sub
End Page

Sub Main()
    Dim form As New Sheet
    form.Show
End Sub
