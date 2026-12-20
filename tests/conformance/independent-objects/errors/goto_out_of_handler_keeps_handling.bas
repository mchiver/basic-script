Sub Work()
    On Error GoTo H
    Err.Raise 5
Back:
    Debug.Print "back in body, err " & Err.Number
    Err.Raise 6
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    GoTo Back
End Sub
Work
