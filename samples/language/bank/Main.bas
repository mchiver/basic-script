' Main.bas: uses the class of Account.bas. The two files are one program:
' this one sees Account and ErrNoFunds without saying where they are.
Option Explicit

' WithEvents: the procedures named ann_Changed and ann_Low below are called
' when the object in this variable raises those events.
Dim WithEvents ann As Account

Sub ann_Changed(ByVal amount As Currency)
    If amount > 0 Then
        Debug.Print "  paid in  " & Format(amount, "0.00")
    Else
        Debug.Print "  paid out " & Format(-amount, "0.00")
    End If
End Sub

Sub ann_Low(ByVal balance As Currency)
    Debug.Print "  warning: only " & Format(balance, "0.00") & " left"
End Sub

Sub Main()
    Set ann = New Account("Ann", 50)             ' from here on the two procedures listen
    Debug.Print ann.Owner & " opens with " & Format(ann.Balance, "0.00")

    ann.PayIn 25
    ann.PayOut 60

    ' An error the account raises is caught here, by its number.
    On Error GoTo Refused
    ann.PayOut 100
    Debug.Print "This line is not reached"
    Exit Sub

Refused:
    If Err.Number = ErrNoFunds Then
        Debug.Print "Refused: " & Err.Description
        Debug.Print ann.Owner & " still has " & Format(ann.Balance, "0.00")
    Else
        Err.Raise Err.Number, Err.Source, Err.Description       ' not ours: pass it on
    End If
End Sub
