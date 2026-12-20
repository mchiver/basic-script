Class Account
    Public Owner As String
    Public Balance As Currency
    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner
        Balance = opening
    End Sub
End Class
Dim a As Account, b As Account
Set a = New Account("Ann")
Set b = New Account("Bob", 12.5)
Debug.Print a.Owner & " " & a.Balance
Debug.Print b.Owner & " " & b.Balance
