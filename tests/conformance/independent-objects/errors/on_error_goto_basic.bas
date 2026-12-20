Sub Work()
    On Error GoTo Failed
    Dim z As Long
    Debug.Print "before"
    Debug.Print 10 \ z
    Debug.Print "not reached"
    Exit Sub
Failed:
    Debug.Print "handler " & Err.Number
End Sub
Work
Debug.Print "after"
