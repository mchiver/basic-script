Dim attempts As Long
Sub Flaky()
    attempts = attempts + 1
    Debug.Print "attempt " & attempts
    If attempts < 3 Then Err.Raise 2000 + attempts
    Debug.Print "succeeded"
End Sub
Sub Work()
    On Error GoTo Retry
    Flaky
    Debug.Print "work done"
    Exit Sub
Retry:
    Debug.Print "retrying after " & Err.Number
    Resume
End Sub
Work
