Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
        Debug.Print "not reached"
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Dim WithEvents c As Bell
Sub a_Ring()
    Debug.Print "a runs"
End Sub
Sub b_Ring()
    Debug.Print "b fails"
    Err.Raise 700
End Sub
Sub c_Ring()
    Debug.Print "c must not run"
End Sub
Dim bell As New Bell
Set a = bell
Set b = bell
Set c = bell
bell.Press
