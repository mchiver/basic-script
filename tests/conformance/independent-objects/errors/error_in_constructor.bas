Class Account
    Public Balance As Long
    Public Sub New(ByVal opening As Long)
        If opening < 0 Then Err.Raise 5, "Account", "Negative opening"
        Balance = opening
    End Sub
End Class
Dim a As Account
On Error Resume Next
Set a = New Account(-1)
Debug.Print (a Is Nothing) & " " & Err.Number & " " & Err.Source & " " & Err.Description
Err.Clear
Set a = New Account(10)
Debug.Print (a Is Nothing) & " " & Err.Number & " " & a.Balance
Set a = New Account(-2)
Debug.Print a.Balance & " " & Err.Number
