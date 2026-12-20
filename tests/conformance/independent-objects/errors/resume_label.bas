Sub Work()
    Dim z As Long
    On Error GoTo Failed
    Debug.Print "a"
    Debug.Print 1 \ z
    Debug.Print "not reached"
Recover:
    Debug.Print "recovered, err is " & Err.Number
    Exit Sub
Failed:
    Debug.Print "failed " & Err.Number
    Resume Recover
End Sub
Work
