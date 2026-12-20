Sub Work()
    Dim i As Long, total As Long
    On Error GoTo H
    For i = -2 To 2
        total = total + 12 \ i
        Debug.Print "i=" & i & " total=" & total
    Next
    Debug.Print "final " & total
    Exit Sub
H:
    Debug.Print "skip i=" & i
    Resume Next
End Sub
Work
