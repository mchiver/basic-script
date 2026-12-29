' Report.bas: reports on the day's sales, which the till hands it as "Today".
Option Explicit

' Called by the till with the shop's details.
Sub Report(shop)
    Dim sale, perItem As New Dictionary, item, total As Currency

    ' An array of the host is walked like any other, and an object's members are read by name.
    For Each sale In Today.Sales
        perItem(sale.Item) = perItem(sale.Item) + sale.Quantity * sale.Price
        total = total + sale.Quantity * sale.Price
    Next

    Debug.Print shop.Shop & ", " & Today.Date
    For Each item In perItem
        Debug.Print "  " & item & ": " & Format(perItem(item), "0.00")
    Next
    Debug.Print "  total: " & Format(total, "0.00") & " " & shop.Currency
End Sub

' Tries to change a sale. With a frozen copy this is error 440, which a script can catch.
Sub Tamper()
    On Error GoTo Refused
    Today.Sales(0).Quantity = 300
    Debug.Print "The first sale now says " & Today.Sales(0).Quantity
    Exit Sub

Refused:
    Debug.Print "Could not change a sale: error " & Err.Number
End Sub
