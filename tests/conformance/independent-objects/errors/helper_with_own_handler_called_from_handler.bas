Sub Helper()
    On Error GoTo H
    Err.Raise 6
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "helper handled " & Err.Number
End Sub
Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "work resumed"
    Exit Sub
H:
    Debug.Print "work handling " & Err.Number
    Helper
    Debug.Print "after helper " & Err.Number
    Resume Next
End Sub
Work
