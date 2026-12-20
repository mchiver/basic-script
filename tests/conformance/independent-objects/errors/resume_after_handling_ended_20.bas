Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "resumed"
    On Error GoTo 0
    Resume Next
    Exit Sub
H:
    Debug.Print "handler"
    Resume Next
End Sub
Work
