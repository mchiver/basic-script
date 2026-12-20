Sub Work()
    Dim i As Long, z As Long
    For i = 1 To 3
        On Error GoTo Skip
        Debug.Print "try " & i
        If i = 2 Then z = 1 \ z
        Debug.Print "ok " & i
        GoTo Continue1
Skip:
        Debug.Print "skip " & i & " err " & Err.Number
        Resume Continue1
Continue1:
    Next
    Debug.Print "end " & Err.Number
End Sub
Work
