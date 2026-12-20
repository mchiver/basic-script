Class Account
    Private mBalance As Currency
    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property
    Public Property Let Balance(ByVal value As Currency)
        If value < 0 Then Err.Raise 5, "Account", "Balance cannot be negative"
        mBalance = value
    End Property
End Class

Dim a As New Account
a.Balance = 10
On Error Resume Next
a.Balance = -5
Debug.Print a.Balance; Err.Number; " "; Err.Description
On Error GoTo 0
a.Balance = a.Balance * 2
Debug.Print a.Balance
