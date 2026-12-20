' Accounts, a ledger listening to them, and transfers that roll back on error.
Option Explicit

Class Account
    Private mBalance As Currency
    Public Owner As String
    Public Event Changed(ByVal account As Account, ByVal amount As Currency)

    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner
        mBalance = opening
    End Sub
    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property
    Public Sub Deposit(ByVal amount As Currency)
        If amount <= 0 Then Err.Raise vbObjectError + 1, "Account", "Deposit must be positive"
        mBalance = mBalance + amount
        RaiseEvent Changed(Me, amount)
    End Sub
    Public Overridable Sub Withdraw(ByVal amount As Currency)
        If amount > mBalance Then Err.Raise vbObjectError + 2, "Account", Owner & " has only " & Format(mBalance, "0.00")
        mBalance = mBalance - amount
        RaiseEvent Changed(Me, -amount)
    End Sub
End Class

Class Overdraft
    Inherits Account
    Private limit As Currency
    Public Sub New(ByVal owner As String, ByVal limit As Currency)
        MyBase.New owner
        Me.limit = limit
    End Sub
    Public Overrides Sub Withdraw(ByVal amount As Currency)
        If amount > Balance + limit Then Err.Raise vbObjectError + 2, "Overdraft", Owner & " would exceed the limit"
        ' Put the missing money in first, then take it all out through the base class.
        If amount > Balance Then
            limit = limit - (amount - Balance)
            Deposit amount - Balance
        End If
        MyBase.Withdraw amount
    End Sub
End Class

Class Ledger
    Private WithEvents watched As Account
    Private lines As New Collection
    Public Sub Watch(ByVal a As Account)
        Set watched = a
    End Sub
    Private Sub watched_Changed(ByVal account As Account, ByVal amount As Currency)
        lines.Add account.Owner & " " & Format(amount, "+0.00;-0.00")
    End Sub
    Public Sub Print1()
        Dim l
        For Each l In lines
            Debug.Print "  ledger: " & l
        Next
    End Sub
End Class

Function Transfer(ByVal source As Account, ByVal target As Account, ByVal amount As Currency) As Boolean
    On Error GoTo Failed
    source.Withdraw amount
    target.Deposit amount
    Transfer = True
    Exit Function
Failed:
    Debug.Print "transfer failed (" & Err.Source & "): " & Err.Description
End Function

Dim ann As New Account("Ann", 100), bob As Account, books As New Ledger
Set bob = New Overdraft("Bob", 50)
books.Watch bob
Debug.Print Transfer(ann, bob, 30); ann.Balance; bob.Balance
Debug.Print Transfer(ann, bob, 500); ann.Balance; bob.Balance
Debug.Print Transfer(bob, ann, 60); ann.Balance; bob.Balance
Debug.Print Transfer(bob, ann, 60); ann.Balance; bob.Balance
Debug.Print Transfer(ann, bob, 0); ann.Balance; bob.Balance
books.Print1
