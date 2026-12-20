Class Bell
    Public Event Ring()
    Public Sub Press()
        On Error GoTo H
        RaiseEvent Ring
        Debug.Print "after raise"
        Exit Sub
H:
        Debug.Print "raiser caught " & Err.Number
        Resume Next
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Sub a_Ring()
    Debug.Print "a fails"
    Err.Raise 9
End Sub
Sub b_Ring()
    Debug.Print "b must not run"
End Sub
Dim bell As New Bell
Set a = bell
Set b = bell
bell.Press
bell.Press
