Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
        Debug.Print "raiser sees " & Err.Number
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Sub a_Ring()
    On Error GoTo Oops
    Debug.Print "a runs"
    Err.Raise 700
    Debug.Print "not reached"
    Exit Sub
Oops:
    Debug.Print "a handled " & Err.Number
End Sub
Sub b_Ring()
    Debug.Print "b runs"
End Sub
Dim bell As New Bell
Set a = bell
Set b = bell
bell.Press
