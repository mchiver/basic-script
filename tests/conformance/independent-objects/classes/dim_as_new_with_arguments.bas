Class Account
    Public Owner As String
    Public Balance As Long
    Public Sub New(ByVal owner As String, Optional ByVal opening As Long = 0)
        Debug.Print "opening for " & owner
        Me.Owner = owner
        Balance = opening
    End Sub
End Class
Debug.Print "start"
Dim a As New Account("Ann")
Dim b As New Account("Bob", 20)
Debug.Print a.Owner & " " & a.Balance
Debug.Print b.Owner & " " & b.Balance
