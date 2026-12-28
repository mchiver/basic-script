' Automatable marks a Sub of a class that takes no parameters as one meant to be
' called from outside the script. It stands beside the access word, before it or
' after it, or alone. To code it changes nothing: the access word decides.
Class Account
    Public Balance As Currency

    Automatable Sub AddInterest()
        Balance = Balance * 2
    End Sub

    Public Automatable Overridable Sub Clear()
        Balance = 0
        Recount
    End Sub

    Private Automatable Sub Recount()
        Debug.Print "recounted"
    End Sub

    Automatable Protected Sub Settle()
        Balance = Balance + 1
    End Sub

    AUTOMATABLE Sub Shout() : Debug.Print "any case" : End Sub
End Class

Class Savings
    Inherits Account

    Overrides Sub Clear()
        Balance = 1
        Settle
    End Sub
End Class

Dim a As Account
Set a = New Account
a.Balance = 10
a.AddInterest
Debug.Print a.Balance
Call a.Clear()
Debug.Print a.Balance
a.Shout

Dim late As Object
Set late = New Savings
late.Balance = 4
late.AddInterest
Debug.Print late.Balance
late.Clear
Debug.Print late.Balance

' Private and Protected still hold for code.
On Error Resume Next
late.Recount
Debug.Print Err.Number
Err.Clear
late.Settle
Debug.Print Err.Number
