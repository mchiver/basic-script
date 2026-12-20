Sub Work()
    On Error GoTo H
    Err.Raise 5
    Exit Sub
H:
    Debug.Print "handling " & Err.Number
    Err.Raise 9
    Debug.Print "not reached"
End Sub
Work
Debug.Print "not reached"
