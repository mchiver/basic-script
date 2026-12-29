' Account.bas: a class. An account keeps its balance to itself, says what happens to it
' with events, and refuses what it must not do with an error of its own.
Option Explicit

Public Const ErrNoFunds = vbObjectError + 1      ' the number of this program's own error

Class Account
    Public Owner As String                       ' a field anyone may read and set
    Private mBalance As Currency                 ' a field only the class sees

    ' What the account tells whoever listens.
    Public Event Changed(ByVal amount As Currency)
    Public Event Low(ByVal balance As Currency)

    Private Const Warning = 20                   ' below this the account says it is low

    ' New runs when an object is made: Set a = New Account("Ann", 50)
    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner
        mBalance = opening
    End Sub

    ' A property that can be read and not set: there is no Property Let.
    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property

    Public Sub PayIn(ByVal amount As Currency)
        If amount <= 0 Then Err.Raise 5, "Account", "An amount paid in must be more than nothing"
        Move amount
    End Sub

    Public Sub PayOut(ByVal amount As Currency)
        If amount > mBalance Then
            Err.Raise ErrNoFunds, "Account", Owner & " has " & Format(mBalance, "0.00") & " and cannot pay out " & Format(amount, "0.00")
        End If
        Move -amount
    End Sub

    ' Both ways of changing the balance go through here, so the events are raised in one place.
    Private Sub Move(ByVal amount As Currency)
        mBalance = mBalance + amount
        RaiseEvent Changed(amount)
        If mBalance < Warning Then RaiseEvent Low(mBalance)
    End Sub
End Class
