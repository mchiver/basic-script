Sub Work()
    Dim z As Long
    On Error GoTo Skip
    Debug.Print "a"
    Debug.Print 1 \ z
    Debug.Print "b"
    Debug.Print 2 \ z
    Debug.Print "c"
    Exit Sub
Skip:
    Debug.Print "skipping after " & Err.Number
    Resume Next
End Sub
Work
Debug.Print "end"
