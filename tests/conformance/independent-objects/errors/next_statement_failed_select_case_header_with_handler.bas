Sub Work()
    Dim z As Long
    On Error GoTo H
    Select Case 10 \ z
        Case 1
            Debug.Print "first case runs"
        Case Else
            Debug.Print "case else"
    End Select
    Debug.Print "after"
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    Resume Next
End Sub
Work
