Function Partial1() As String
    On Error GoTo H
    Partial1 = "before"
    Err.Raise 5
    Partial1 = "after"
    Exit Function
H:
    Partial1 = Partial1 & "+handled"
End Function
Function Resumed() As String
    On Error GoTo H
    Resumed = "a"
    Err.Raise 5
    Resumed = Resumed & "c"
    Exit Function
H:
    Resumed = Resumed & "b"
    Resume Next
End Function
Function Unhandled() As String
    Unhandled = "set before failing"
    Err.Raise 5
End Function
Debug.Print Partial1()
Debug.Print Resumed()
On Error Resume Next
Dim s As String
s = "unchanged"
s = Unhandled()
Debug.Print s
