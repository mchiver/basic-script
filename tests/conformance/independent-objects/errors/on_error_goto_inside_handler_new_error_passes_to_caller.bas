Sub Work()
    On Error GoTo H
    Err.Raise 5
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    On Error GoTo Other
    Err.Raise 6
    Debug.Print "not reached"
    Exit Sub
Other:
    Debug.Print "other must not run"
End Sub
Sub Caller()
    On Error GoTo H
    Work
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "caller got " & Err.Number
End Sub
Caller
