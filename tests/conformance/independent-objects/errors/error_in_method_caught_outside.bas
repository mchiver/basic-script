Class Account
    Private mBalance As Long
    Public Sub Deposit(ByVal amount As Long)
        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"
        mBalance = mBalance + amount
    End Sub
    Public Sub Withdraw(ByVal amount As Long)
        If amount > mBalance Then Err.Raise vbObjectError + 1, "Account", "Insufficient funds"
        mBalance = mBalance - amount
    End Sub
    Public Property Get Balance() As Long
        Balance = mBalance
    End Property
End Class
Sub Try1(ByVal a As Account, ByVal what As String, ByVal amount As Long)
    On Error GoTo Failed
    If what = "d" Then a.Deposit amount Else a.Withdraw amount
    Debug.Print what & " " & amount & " ok, balance " & a.Balance
    Exit Sub
Failed:
    Debug.Print what & " " & amount & " failed: " & Err.Source & " - " & Err.Description & " (" & (Err.Number - vbObjectError) & ")"
End Sub
Dim acct As New Account
Try1 acct, "d", 50
Try1 acct, "w", 80
Try1 acct, "w", 20
Debug.Print acct.Balance
