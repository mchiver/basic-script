Class Account
    Private mBalance As Currency
    Public Owner As String
    Public Event Changed(ByVal amount As Currency)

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
        RaiseEvent Changed(amount)
    End Sub

    Public Overridable Function Describe() As String
        Describe = Owner & ": " & Balance
    End Function
End Class

Dim a As Account
Set a = New Account("Ann", 10)
a.Deposit 5
Debug.Print a.Describe()        ' Ann: 15

Dim WithEvents watched As Account
Sub watched_Changed(ByVal amount As Currency)
    Debug.Print "changed by " & amount & ", now " & watched.Balance
End Sub
Set watched = a
a.Deposit 2.5
On Error Resume Next
a.Deposit 0
Debug.Print Err.Number & " " & Err.Source & ": " & Err.Description
Dim b As New Account("Bob")
Debug.Print b.Describe()
