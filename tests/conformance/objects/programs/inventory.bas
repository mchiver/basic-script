' Stock in a Dictionary of objects, orders with an Enum for their state, and GoTo for a retry loop.
Option Explicit

Enum OrderState
    Pending
    Shipped
    Rejected
End Enum

Class Item
    Public Name As String
    Public Stock As Long
    Public Sub New(ByVal name As String, ByVal stock As Long)
        Me.Name = name
        Me.Stock = stock
    End Sub
End Class

Class Order
    Public ItemName As String
    Public Quantity As Long
    Public State As OrderState
    Public Sub New(ByVal itemName As String, ByVal quantity As Long)
        Me.ItemName = itemName
        Me.Quantity = quantity
    End Sub
    Public Function StateName() As String
        Select Case State
            Case Pending: StateName = "pending"
            Case Shipped: StateName = "shipped"
            Case Else: StateName = "rejected"
        End Select
    End Function
End Class

Class Warehouse
    Private items As New Dictionary
    Public Sub New()
        items.CompareMode = vbTextCompare
    End Sub
    Public Sub Stock1(ByVal name As String, ByVal quantity As Long)
        If items.Exists(name) Then
            items(name).Stock = items(name).Stock + quantity
        Else
            Set items(name) = New Item(name, quantity)
        End If
    End Sub
    Public Sub Ship(ByVal o As Order)
        Dim it As Item
        If Not items.Exists(o.ItemName) Then Err.Raise vbObjectError + 10, "Warehouse", "No such item: " & o.ItemName
        Set it = items(o.ItemName)
        If it.Stock < o.Quantity Then Err.Raise vbObjectError + 11, "Warehouse", "Only " & it.Stock & " of " & it.Name
        it.Stock = it.Stock - o.Quantity
        o.State = Shipped
    End Sub
    Public Function Report() As String
        Dim k
        For Each k In items
            Report = Report & items(k).Name & ":" & items(k).Stock & " "
        Next
    End Function
End Class

Dim w As New Warehouse, orders As New Collection, o As Order, attempts As Long
w.Stock1 "bolt", 10
w.Stock1 "nut", 4
orders.Add New Order("BOLT", 6)
orders.Add New Order("nut", 9)
orders.Add New Order("washer", 1)

For Each o In orders
    attempts = 0
Retry:
    attempts = attempts + 1
    On Error GoTo Failed
    w.Ship o
    On Error GoTo 0
    GoTo NextOrder
Failed:
    Debug.Print "  attempt " & attempts & ": " & Err.Description
    If Err.Number = vbObjectError + 11 And attempts = 1 Then
        w.Stock1 o.ItemName, 10
        Resume Retry
    End If
    o.State = Rejected
    Resume NextOrder
NextOrder:
    Debug.Print o.ItemName & " x" & o.Quantity & ": " & o.StateName() & " after " & attempts & " attempt(s)"
Next
Debug.Print w.Report()
