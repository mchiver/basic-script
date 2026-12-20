Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "resumed, err " & Err.Number
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    On Error GoTo H
    Debug.Print "after on error " & Err.Number
    Resume Next
End Sub
Work
