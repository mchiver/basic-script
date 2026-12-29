' Report.bas: prints an invoice in aligned columns. Format does the numbers,
' the dates and the widths.
Option Explicit

Const Shop = "The Corner Cafe"
Const TaxRate = 0.07

' An Enum is a set of named numbers. A member with no value is one more than the one before.
Enum Kind
    Drink = 1
    Food
    Other
End Enum

' Where Visual Basic would use a Type, BasicScript uses a class with public fields.
Class Line
    Public Item As String
    Public Kind As Kind
    Public Quantity As Long
    Public Price As Currency

    Public Sub New(ByVal item As String, ByVal kind As Kind, ByVal quantity As Long, ByVal price As Currency)
        Me.Item = item
        Me.Kind = kind
        Me.Quantity = quantity
        Me.Price = price
    End Sub

    Public Function Amount() As Currency
        Amount = Quantity * Price
    End Function
End Class

Function KindName(ByVal kind As Kind) As String
    Select Case kind
        Case Drink: KindName = "drink"
        Case Food:  KindName = "food"
        Case Else:  KindName = "other"
    End Select
End Function

' Text in a column: "!" fills from the left, so the text stands at the left edge.
Function Left12(ByVal text As String) As String
    Left12 = Format(text, "!@@@@@@@@@@@@")
End Function

' A number in a column of ten, at the right edge, with two decimals and thousands separated.
Function Money(ByVal amount As Currency) As String
    Money = Format(Format(amount, "#,##0.00"), "@@@@@@@@@@")
End Function

Sub Main()
    Dim lines As New Collection, item, line As Line
    Dim total As Currency, drinks As Currency, tax As Currency

    lines.Add New Line("Tea", Drink, 3, 2.5)
    lines.Add New Line("Coffee", Drink, 120, 3)
    lines.Add New Line("Cake", Food, 2, 4.25)
    lines.Add New Line("Napkins", Other, 1000, 0.02)

    Debug.Print Shop
    Debug.Print "Invoice " & Format(42, "00000") & " of " & Format(#2027-02-15#, "d mmmm yyyy")
    Debug.Print String(46, "-")
    Debug.Print Left12("Item") & Format("Kind", "!@@@@@@@") & Format("Qty", "@@@@@@") & Format("Price", "@@@@@@@@@@") & Format("Amount", "@@@@@@@@@@")
    Debug.Print String(46, "-")

    For Each item In lines
        Set line = item
        Debug.Print Left12(line.Item) & Format(KindName(line.Kind), "!@@@@@@@") & Format(Format(line.Quantity, "#,##0"), "@@@@@@") & Money(line.Price) & Money(line.Amount())
        total = total + line.Amount()
        If line.Kind = Drink Then drinks = drinks + line.Amount()
    Next

    tax = total * TaxRate
    Debug.Print String(46, "-")
    Debug.Print Left12("Net") & Space(24) & Money(total)
    Debug.Print Left12("Tax " & Format(TaxRate, "0%")) & Space(24) & Money(tax)
    Debug.Print Left12("To pay") & Space(24) & Money(total + tax)
    Debug.Print
    Debug.Print "Drinks are " & Format(drinks / total, "0.0%") & " of the net amount."
    Debug.Print "As a balance it is " & Format(-(total + tax), "#,##0.00;(#,##0.00)") & "."
End Sub
