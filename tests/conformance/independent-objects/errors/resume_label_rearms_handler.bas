Sub Work()
    Dim n As Long
    On Error GoTo Failed
Again:
    n = n + 1
    If n <= 3 Then Err.Raise 100 + n
    Debug.Print "passed with n=" & n
    Exit Sub
Failed:
    Debug.Print "failed " & Err.Number
    Resume Again
End Sub
Work
