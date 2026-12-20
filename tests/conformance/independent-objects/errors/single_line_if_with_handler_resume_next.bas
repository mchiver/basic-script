Sub Work()
    Dim z As Long
    On Error GoTo H
    If 1 \ z = 1 Then Debug.Print "then part" : Debug.Print "all of it" Else Debug.Print "else part"
    Debug.Print "after"
    If z = 0 Then z = 1 \ z : Debug.Print "rest of the line"
    Debug.Print "end"
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    Resume Next
End Sub
Work
