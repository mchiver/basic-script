Class Bell
    Public Event Ring()
    Public Sub Press()
        Debug.Print "press"
        RaiseEvent Ring
        Debug.Print "not reached"
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring()
    Debug.Print "handler fails"
    Err.Raise 9
End Sub
Sub Work()
    On Error GoTo H
    b.Press
    Debug.Print "work continues"
    Exit Sub
H:
    Debug.Print "work caught " & Err.Number
    Resume Next
End Sub
Set b = New Bell
Work
