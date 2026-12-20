Interface IPriced
    Function Total() As Currency
    Property Get Label() As String
End Interface

Class Product
    Implements IPriced
    Private mLabel As String
    Private mUnit As Currency
    Public Qty As Long
    Public Sub New(ByVal label As String, ByVal unit As Currency, ByVal qty As Long)
        mLabel = label
        mUnit = unit
        Me.Qty = qty
    End Sub
    Public Function Total() As Currency
        Total = mUnit * Qty
    End Function
    Public Property Get Label() As String
        Label = mLabel
    End Property
End Class

Class Service
    Implements IPriced
    Private mHours As Double
    Public Sub New(ByVal hours As Double)
        mHours = hours
    End Sub
    Public Function Total() As Currency
        Total = mHours * 40
    End Function
    Public Property Get Label() As String
        Label = "service (" & mHours & "h)"
    End Property
End Class

Class Invoice
    Private entries As New Dictionary
    Public Sub AddLine(ByVal code As String, ByVal entry As IPriced)
        If entries.Exists(code) Then Err.Raise 457, "Invoice", "duplicate line " & code
        Set entries(code) = entry
    End Sub
    Public Function Total() As Currency
        Dim k
        For Each k In entries
            Total = Total + entries(k).Total()
        Next
    End Function
    Public Sub PrintAll()
        Dim k, p As IPriced
        For Each k In entries
            Set p = entries(k)
            Debug.Print k & ": " & p.Label & " = " & p.Total()
        Next
    End Sub
End Class

Dim inv As New Invoice, junk
inv.AddLine "P1", New Product("widget", 2.5, 4)
inv.AddLine "S1", New Service(1.5)
inv.AddLine "P2", New Product("gadget", 19.99, 1)
On Error Resume Next
inv.AddLine "P1", New Product("dup", 1, 1)
If Err.Number <> 0 Then Debug.Print "error " & Err.Number & ": " & Err.Description
Set junk = New Collection
inv.AddLine "X", junk
Debug.Print "error " & Err.Number
On Error GoTo 0
inv.PrintAll
Debug.Print "total " & inv.Total()
