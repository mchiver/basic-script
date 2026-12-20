Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
        Debug.Print "pressed, err " & Err.Number
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Sub a_Ring()
    On Error Resume Next
    Err.Raise 700
    Debug.Print "a continues"
End Sub
Sub b_Ring()
    Debug.Print "b runs, err " & Err.Number
End Sub
Dim bell As New Bell
Set a = bell
Set b = bell
bell.Press
