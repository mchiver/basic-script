Sub Helper()
    Err.Raise 6
End Sub
Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "work handling " & Err.Number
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
