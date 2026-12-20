Sub Work()
    Dim z As Long
    On Error GoTo H
    If 1 \ z = 1 Then
        Debug.Print "then part"
    Else
        Debug.Print "else part"
    End If
    Debug.Print "after"
    Exit Sub
H:
    Debug.Print "handler"
    Resume Next
End Sub
Work
