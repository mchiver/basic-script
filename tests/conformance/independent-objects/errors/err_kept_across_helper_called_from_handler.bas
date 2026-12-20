Sub LogIt(ByVal s As String)
    Debug.Print "log: " & s & " " & Err.Number
    If s <> "" Then Exit Sub
    Debug.Print "not reached"
End Sub
Function Label1() As String
    Label1 = "failed"
End Function
Sub Work()
    On Error GoTo H
    Err.Raise 9
    Exit Sub
H:
    LogIt Label1()
    Debug.Print "still " & Err.Number
End Sub
Work
Debug.Print "after " & Err.Number
