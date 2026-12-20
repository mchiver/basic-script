Sub Work()
    Dim i As Long, z As Long
    On Error GoTo H
    For i = 1 To 2
        If i = 1 Then
            z = 1 \ z
            Debug.Print "continues inside if"
        End If
        Select Case i
            Case 2
                z = 1 \ z
                Debug.Print "continues inside case"
        End Select
        Debug.Print "end of pass " & i
    Next
    Exit Sub
H:
    Debug.Print "handler, i=" & i
    Resume Next
End Sub
Work
