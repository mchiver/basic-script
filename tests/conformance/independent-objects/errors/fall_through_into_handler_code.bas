Sub Work()
    On Error GoTo H
    Debug.Print "body"
H:
    Debug.Print "handler code, err " & Err.Number
End Sub
Work
Debug.Print "end"
