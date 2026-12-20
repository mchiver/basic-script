Sub Helper()
    Debug.Print "helper"
    Resume Next
    Debug.Print "not reached"
End Sub
Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "not reached"
    Exit Sub
H:
    Helper
    Debug.Print "not reached either"
End Sub
Sub Top()
    On Error GoTo H
    Work
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "top got " & Err.Number & " from line " & Err.Line
End Sub
Top
