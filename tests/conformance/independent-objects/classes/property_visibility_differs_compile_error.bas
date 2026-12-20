Class Account
    Private mBalance As Long
    Public Property Get Balance() As Long
        Balance = mBalance
    End Property
    Private Property Let Balance(ByVal value As Long)
        mBalance = value
    End Property
End Class
Dim a As Account
Set a = New Account
Debug.Print "never printed"
a.Balance = 100
