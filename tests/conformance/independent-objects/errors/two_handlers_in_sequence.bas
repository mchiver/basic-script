Sub Work()
    On Error GoTo First1
    Err.Raise 5
Back1:
    On Error GoTo Second1
    Err.Raise 6
Back2:
    Debug.Print "end"
    Exit Sub
First1:
    Debug.Print "first " & Err.Number
    Resume Back1
Second1:
    Debug.Print "second " & Err.Number
    Resume Back2
End Sub
Work
