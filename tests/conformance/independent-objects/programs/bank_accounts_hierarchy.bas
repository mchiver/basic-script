Class Account
    Public Owner As String
    Protected mBalance As Currency
    Public Event Overdrawn(ByVal attempted As Currency)
    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner
        mBalance = opening
    End Sub
    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property
    Public Sub Deposit(ByVal amount As Currency)
        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"
        mBalance = mBalance + amount
    End Sub
    Public Overridable Sub Withdraw(ByVal amount As Currency)
        If amount > Limit() Then
            RaiseEvent Overdrawn(amount)
            Err.Raise vbObjectError + 7, TypeName(Me), "Insufficient funds"
        End If
        mBalance = mBalance - amount
    End Sub
    Protected Overridable Function Limit() As Currency
        Limit = mBalance
    End Function
    Public Overridable Function Describe() As String
        Describe = Owner & ": " & Balance
    End Function
End Class
Class CreditAccount
    Inherits Account
    Private credit As Currency
    Public Sub New(ByVal owner As String, ByVal credit As Currency)
        MyBase.New owner
        Me.credit = credit
    End Sub
    Protected Overrides Function Limit() As Currency
        Limit = mBalance + credit
    End Function
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & " (credit " & credit & ")"
    End Function
End Class

Dim WithEvents watched As Account
Sub watched_Overdrawn(ByVal attempted As Currency)
    Debug.Print "  overdraw attempt of " & attempted & " on " & watched.Owner
End Sub

Sub TryWithdraw(ByVal a As Account, ByVal amount As Currency)
    On Error GoTo Failed
    a.Withdraw amount
    Debug.Print a.Owner & " withdrew " & amount
    Exit Sub
Failed:
    Debug.Print a.Owner & " could not withdraw " & amount & ": " & Err.Description & " [" & Err.Source & "]"
End Sub

Dim accounts As New Collection, a As Account, x
accounts.Add New Account("Ann", 10), "ann"
accounts.Add New CreditAccount("Bob", 100), "bob"
accounts("ann").Deposit 5
Set watched = accounts("bob")
TryWithdraw accounts("ann"), 20
TryWithdraw accounts("ann"), 15
TryWithdraw accounts("bob"), 60
TryWithdraw accounts("bob"), 60
For Each x In accounts
    Set a = x
    Debug.Print a.Describe()
Next
On Error Resume Next
accounts("ann").Deposit 0
Debug.Print Err.Number & " " & Err.Description
