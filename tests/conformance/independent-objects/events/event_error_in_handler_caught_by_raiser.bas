Class Bell
    Public Event Ring()
    Public Sub Press()
        On Error Resume Next
        RaiseEvent Ring
        Debug.Print "raiser sees " & Err.Number
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Sub a_Ring()
    Debug.Print "a runs"
    Err.Raise 700
    Debug.Print "not reached"
End Sub
Sub b_Ring()
    Debug.Print "b must not run"
End Sub
Dim bell As New Bell
Set a = bell
Set b = bell
bell.Press
Debug.Print "end"
