Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "resumed, err " & Err.Number
    Err.Raise 6
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    On Error GoTo 0
    Resume Next
End Sub
Debug.Print "start"
Work
