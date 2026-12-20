Class Pt
    Public X As Long
End Class
Sub Work()
    Dim p As New Pt
    On Error GoTo H
    With p
        .X = 1
        .X = 5 \ 0
        .X = .X + 1
        Debug.Print "in with " & .X
    End With
    Debug.Print "after with " & p.X
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    Resume Next
End Sub
Work
