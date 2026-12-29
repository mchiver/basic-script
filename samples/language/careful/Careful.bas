' Careful.bas: reads a list of orders that is partly wrong, and deals with each
' mistake in one of the three ways the language has.
Option Explicit

Const ErrNoSuchItem = vbObjectError + 1         ' this program's own errors
Const ErrTooMany = vbObjectError + 2

Dim prices As New Dictionary
Dim attempts As Long

prices("tea") = 2.5
prices("coffee") = 3
prices("cake") = 4.25

' What an order costs. It raises an error for what it cannot price.
Function Cost(ByVal item As String, ByVal quantity) As Currency
    Dim count As Long
    count = CLng(quantity)                      ' error 13 if this is no number
    If Not prices.Exists(item) Then Err.Raise ErrNoSuchItem, "Cost", "We do not sell " & item
    If count > 10 Then Err.Raise ErrTooMany, "Cost", count & " of " & item & " is more than we have"
    Cost = prices(item) * count
End Function

' The first way: On Error GoTo. The error jumps to a label, where it is looked at.
Sub Order(ByVal item As String, ByVal quantity)
    On Error GoTo Failed
    Debug.Print quantity & " " & item & ": " & Format(Cost(item, quantity), "0.00")
    Exit Sub                                    ' without this the handler below would run too

Failed:
    Select Case Err.Number
        Case ErrNoSuchItem, ErrTooMany
            Debug.Print "Refused (" & Err.Source & "): " & Err.Description
        Case 13
            Debug.Print "Not understood: """ & quantity & """ is no quantity"
        Case Else
            ' Not one this procedure knows: it goes on to whoever called.
            Err.Raise Err.Number, Err.Source, Err.Description
    End Select
End Sub

' The second way: On Error Resume Next. Nothing jumps; the program asks afterwards.
Function Total(orders) As Currency
    Dim i As Long, price As Currency, skipped As Long
    On Error Resume Next
    For i = 0 To UBound(orders) Step 2
        Err.Clear
        price = Cost(orders(i), orders(i + 1))
        If Err.Number = 0 Then
            Total = Total + price
        Else
            skipped = skipped + 1
        End If
    Next
    On Error GoTo 0                             ' from here on an error stops the program again
    Debug.Print "Total of what could be priced: " & Format(Total, "0.00") & " (" & skipped & " skipped)"
End Function

' Something that fails twice before it works, as a busy server would.
Function Stock(ByVal item As String) As Long
    attempts = attempts + 1
    If attempts < 3 Then Err.Raise vbObjectError + 3, "Stock", "The storeroom is busy"
    Stock = 12
End Function

' The third way: Resume. The handler puts something right and the statement is tried again.
Sub Recount()
    Dim count As Long
    On Error GoTo Busy
    count = Stock("tea")
    Debug.Print "Tea in stock: " & count & ", after " & attempts & " attempts"
    Exit Sub

Busy:
    Debug.Print "  " & Err.Description & ", trying again"
    Resume                                      ' back to the statement that failed
End Sub

Sub Main()
    Dim orders
    orders = Array("tea", 2, "cake", "three", "soup", 1, "coffee", 40, "coffee", 4)

    Dim i As Long
    For i = 0 To UBound(orders) Step 2
        Order orders(i), orders(i + 1)
    Next

    Total orders
    Recount
End Sub
