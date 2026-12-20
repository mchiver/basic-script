Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
    End Sub
End Class
Dim WithEvents a As Bell
Dim WithEvents b As Bell
Dim WithEvents c As Bell
Sub a_Ring()
    Debug.Print "a heard"
End Sub
Sub b_Ring()
    Debug.Print "b heard"
End Sub
Sub c_Ring()
    Debug.Print "c heard"
End Sub
Dim bell As Bell
Set bell = New Bell
Set b = bell
Set c = bell
Set a = bell
bell.Press
Debug.Print "--"
Set c = Nothing
bell.Press
Debug.Print "--"
Set b = Nothing
Set b = bell
bell.Press
