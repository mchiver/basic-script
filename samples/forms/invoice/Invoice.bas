' Invoice.bas: the lines of an invoice in a table. One column is worked out from
' the others by a formula, and the table adds it up.
Option Explicit

Const TaxRate = 0.07

' A formula may call the functions of the program. This one gives a discount on large quantities.
Function Discounted(ByVal quantity As Double, ByVal price As Double) As Double
    If quantity >= 100 Then
        Discounted = quantity * price * 0.9
    Else
        Discounted = quantity * price
    End If
End Function

Page Invoice
    Title = "Invoice"

    ' A Table is a grid of records. Each TableColumn has a name, and says what its cells hold.
    Table tblLines
        AllowAddRows = True                 ' an empty row at the end, to type a new line into
        AllowDeleteRows = True              ' Ctrl+Delete removes the selected rows

        TableColumn colItem
            Caption = "Item"
            Required = True
        End TableColumn
        TableColumn colKind
            Caption = "Kind"
            Kind = "Choice"
            Choices = "drink, food, other"
        End TableColumn
        TableColumn colQty
            Caption = "Quantity"
            Kind = "Number"
            Min = 0
            Total = "Sum"
        End TableColumn
        TableColumn colPrice
            Caption = "Price"
            Kind = "Money"
            Min = 0
        End TableColumn
        TableColumn colAmount
            Caption = "Amount"
            Kind = "Money"
            Formula = "Discounted(colQty, colPrice)"      ' over the other columns of the row
            Total = "Sum"                                   ' the line at the bottom adds it up
        End TableColumn
    End Table

    Row rowBelow
        Column colButtons
            Width = 4
            Button btnSort
                Caption = "Largest first"
            End Button
        End Column
        Column colTotal
            Width = 8
            Alert altToPay
                Text = ""
                Style = "info"
            End Alert
        End Column
    End Row

    Sub Page_Load()
        ' The values are for the columns in order, without the one that has a formula.
        tblLines.AddRow "Tea", "drink", 3, 2.5
        tblLines.AddRow "Coffee", "drink", 120, 3
        tblLines.AddRow "Cake", "food", 2, 4.25
        Summarise
    End Sub

    ' Raised for each cell a person changes.
    Sub tblLines_CellChanged(row As Long, column As Long)
        Summarise
    End Sub

    Sub btnSort_Click()
        tblLines.SortBy "colAmount", True
    End Sub

    ' TotalOf gives a script what the line at the bottom shows.
    Private Sub Summarise()
        Dim net As Currency
        net = tblLines.TotalOf("colAmount")
        altToPay.Text = "Net " & Format(net, "#,##0.00") & ", tax " & Format(net * TaxRate, "#,##0.00") & ", to pay " & Format(net * (1 + TaxRate), "#,##0.00")
        Debug.Print altToPay.Text
    End Sub
End Page

Sub Main()
    Dim form As New Invoice
    form.Show
End Sub
