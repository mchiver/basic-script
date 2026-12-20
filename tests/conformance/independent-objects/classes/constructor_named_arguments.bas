Class Account
    Public Owner As String
    Public Balance As Long
    Public Sub New(ByVal owner As String, Optional ByVal opening As Long = 1)
        Me.Owner = owner
        Balance = opening
    End Sub
End Class
Dim a As Account, b As Account
Set a = New Account(opening:=7, owner:="Cy")
Set b = New Account(owner:="Di")
Debug.Print a.Owner & " " & a.Balance
Debug.Print b.Owner & " " & b.Balance
