Sub Work()
    On Error GoTo Failed
    Debug.Print "working"
Failed:
    Debug.Print "fell into the handler"
    Resume Next
End Sub
Work
