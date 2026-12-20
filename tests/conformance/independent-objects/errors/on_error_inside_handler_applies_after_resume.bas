Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "resumed"
    Err.Raise 6
    Debug.Print "continued, err " & Err.Number
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    On Error Resume Next
    Resume Next
End Sub
Work
