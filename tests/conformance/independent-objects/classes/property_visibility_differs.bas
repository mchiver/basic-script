Class Account
    Private mBalance As Long
    Public Property Get Balance() As Long
        Balance = mBalance
    End Property
    Private Property Let Balance(ByVal value As Long)
        mBalance = value
    End Property
    Public Sub Deposit(ByVal n As Long)
        Me.Balance = Me.Balance + n
    End Sub
End Class
Dim a As Account
Set a = New Account
a.Deposit 10
a.Deposit 5
Debug.Print a.Balance
